// Casilla de mail propia de cada tienda (función "Casilla de mail propia" del plan): camisetas@vezzadev.com, creada en Hostinger por un flujo de n8n
// (n8n/casillas-pedido.js y el flujo "VEZZA Shop · Casillas"). La plataforma no habla con Hostinger: le avisa a n8n qué hacer y n8n le contesta
// en POST /webhooks/casillas/:id (ver rutas/webhooks.js).
//
// Cómo se cuida:
//  - Cada acción (crear, cambiar la clave, suspender, reactivar) lleva un token al azar. Viaja una sola vez, en el aviso a n8n, y n8n lo devuelve
//    al contestar. En la base queda solo su SHA-256: quien no recibió el pedido no puede resolverlo.
//  - La contraseña la genera la plataforma y viaja a n8n en el aviso. En la base solo queda cifrada (src/secretos.js) y mientras hace falta:
//    la clave inicial se muestra UNA vez en el panel; la provisoria de "olvidé mi clave" se manda por mail al email del titular, y no queda guardada.
//  - Una acción que n8n no contesta en MINUTOS_DE_ESPERA se da por fallida: no deja la casilla trabada.
//  - Nunca se rompe un alta por esto: si n8n no está configurado o no contesta, la tienda queda sin casilla y se puede pedir después desde Cuenta.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { cifrar, descifrar } from './secretos.js';

export const DOMINIO_POR_DEFECTO = 'vezzadev.com';
export const MINUTOS_DE_ESPERA = 15;
// La clave inicial se muestra una vez; si nadie la ve en este tiempo se borra (para eso está "olvidé mi clave").
export const DIAS_CLAVE_VISIBLE = 7;
export const URL_WEBMAIL = 'https://mail.hostinger.com';

export const ESTADOS = {
  pendiente: { titulo: 'Creándose', ayuda: 'Estamos creando tu casilla. Suele tardar menos de un minuto.' },
  activa: { titulo: 'Activa', ayuda: 'Ya podés entrar a tu casilla con tu dirección y tu contraseña.' },
  suspendida: { titulo: 'Suspendida', ayuda: 'El acceso a tu casilla está suspendido. Tus mails siguen guardados y vuelven cuando se reactive tu tienda.' },
  error: { titulo: 'Con problemas', ayuda: 'No pudimos crear tu casilla.' },
};
export const ACCIONES = ['crear', 'clave', 'suspender', 'reactivar'];

const comoTexto = (fecha) => fecha.toISOString().slice(0, 19).replace('T', ' ');
const antesDe = (ahora, milisegundos) => comoTexto(new Date(ahora.getTime() - milisegundos));
const unaLinea = (valor, max) => String(valor ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- El nombre de la casilla ----------

// Nombres que nunca se le dan a una tienda: los que usa la plataforma o los que todo servidor de mail espera tener (postmaster, abuse...).
const RESERVADOS = new Set([
  'info', 'admin', 'administrador', 'administrator', 'postmaster', 'abuse', 'webmaster', 'hostmaster', 'root', 'noreply', 'no-reply', 'mailer-daemon',
  'soporte', 'support', 'ayuda', 'help', 'ventas', 'contacto', 'hola', 'hello', 'mail', 'correo', 'tiendas', 'tienda', 'vezza', 'vezzashop', 'vezzadev',
  'www', 'ftp', 'api', 'app', 'panel', 'dev', 'billing', 'pagos', 'security', 'seguridad', 'nobody', 'test', 'prueba',
]);
// Lo que Hostinger acepta antes de la @: minúsculas, números, guiones y puntos entre medio, hasta 50.
const NOMBRE_VALIDO = /^(?=[a-z0-9])(?=.*[a-z0-9]$)[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/;
export const esNombreDeCasilla = (nombre) => typeof nombre === 'string' && nombre.length <= 50 && NOMBRE_VALIDO.test(nombre);
export const esReservado = (nombre) => RESERVADOS.has(String(nombre).toLowerCase());

// El nombre de la casilla de una tienda: su link sin guiones ("tienda-de-futbol" -> "tiendadefutbol"). Si ese nombre está reservado, se le agrega
// "tienda" al final ("info" -> "infotienda"). null si no sirve. Dos links que solo difieren en los guiones ("mi-tienda" y "mitienda") dan la misma
// dirección: la segunda se rechaza al pedirla (la dirección es única).
export function nombreDeCasilla(slug) {
  const base = String(slug ?? '').toLowerCase().replace(/-/g, '');
  const nombre = esReservado(base) ? `${base}tienda` : base;
  return esNombreDeCasilla(nombre) && !esReservado(nombre) ? nombre : null;
}

// ---------- Claves y tokens ----------

// Una contraseña segura al azar. Hostinger pide de 8 a 50 caracteres con mayúscula, minúscula, número y símbolo: se arma con las cuatro clases y se
// mezcla. Sin letras que se confunden (0 O 1 l I), porque el cliente la va a escribir a mano en el webmail.
const MINUSCULAS = 'abcdefghijkmnopqrstuvwxyz';
const MAYUSCULAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const NUMEROS = '23456789';
const SIMBOLOS = '!#$%*+-=?@_';
export function generarClave(largo = 18) {
  const elegir = (conjunto) => conjunto[randomInt(conjunto.length)];
  const todos = MINUSCULAS + MAYUSCULAS + NUMEROS + SIMBOLOS;
  const caracteres = [elegir(MINUSCULAS), elegir(MAYUSCULAS), elegir(NUMEROS), elegir(SIMBOLOS)];
  while (caracteres.length < largo) caracteres.push(elegir(todos));
  for (let i = caracteres.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}

export const crearToken = () => randomBytes(32).toString('base64url');
export const hashDeToken = (token) => createHash('sha256').update(String(token)).digest('hex');
function tokenValido(token, hashGuardado) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200 || !hashGuardado) return false;
  const a = Buffer.from(hashDeToken(token));
  const b = Buffer.from(String(hashGuardado));
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- Lectura ----------

const SELECCION = `usuario, dominio, estado, accion, error, clave_visible AS "claveVisible", buzon_id AS "buzonId", creada_en AS "creadaEn", actualizada_en AS "actualizadaEn"`;
const conDatos = (fila) =>
  fila ? { ...fila, claveVisible: Boolean(fila.claveVisible), direccion: `${fila.usuario}@${fila.dominio}`, enCurso: fila.accion !== '' } : null;

// La casilla de la tienda o null. No lleva la contraseña: esa solo sale por tomarClaveVisible.
export async function leerCasilla(db, tiendaId) {
  return conDatos(await db.prepare(`SELECT ${SELECCION} FROM casillas WHERE tienda_id = ?`).get(tiendaId));
}

// Si n8n no contestó a tiempo, la acción se da por fallida (y se vuelve a poder pedir). Va antes de mostrar la casilla.
export async function vencerPendiente(db, tiendaId, ahora = new Date()) {
  const limite = antesDe(ahora, MINUTOS_DE_ESPERA * 60_000);
  const motivo = 'No recibimos respuesta a tiempo. Probá de nuevo.';
  const momento = comoTexto(ahora);
  // Una casilla que nunca llegó a crearse queda con error; a una que ya existe le falló solo la acción.
  await db
    .prepare("UPDATE casillas SET estado = 'error', accion = '', token_hash = '', clave_cifrada = '', clave_visible = 0, error = ?, actualizada_en = ? WHERE tienda_id = ? AND accion = 'crear' AND actualizada_en < ?")
    .run('No pudimos crear tu casilla a tiempo. Probá de nuevo.', momento, tiendaId, limite);
  await db
    .prepare("UPDATE casillas SET accion = '', token_hash = '', clave_cifrada = '', error = ?, actualizada_en = ? WHERE tienda_id = ? AND accion <> '' AND actualizada_en < ?")
    .run(motivo, momento, tiendaId, limite);
}

// La contraseña inicial, para mostrarla UNA vez: la devuelve y la borra. null si no hay nada que mostrar (ya se vio, o venció).
export async function tomarClaveVisible(db, tiendaId, secreto, ahora = new Date()) {
  const fila = await db.prepare('SELECT clave_cifrada AS "clave", clave_visible AS "visible", actualizada_en AS "actualizadaEn" FROM casillas WHERE tienda_id = ?').get(tiendaId);
  if (!fila || !fila.visible || !fila.clave) return null;
  // Se borra en el mismo paso en que se lee: si dos pantallas la piden a la vez, solo una la recibe.
  const { changes } = await db.prepare("UPDATE casillas SET clave_cifrada = '', clave_visible = 0 WHERE tienda_id = ? AND clave_visible = 1").run(tiendaId);
  if (!changes) return null;
  if (fila.actualizadaEn < antesDe(ahora, DIAS_CLAVE_VISIBLE * 24 * 3_600_000)) return null;
  return descifrar(fila.clave, secreto);
}

// ---------- Pedir una acción ----------

// Deja anotado lo que se le va a pedir a n8n y devuelve el cuerpo del aviso (o { error } si no corresponde). `urlBase` es la dirección pública
// del panel (n8n contesta ahí). `clave` es la contraseña que n8n va a poner: la genera la plataforma.
//  { evento: 'casilla_pedida', accion, casilla: { id, token, respuesta }, usuario, dominio, direccion, clave, buzonId }
async function iniciar(db, { tienda, accion, dominio, urlBase, secreto, clave, ahora = new Date() }) {
  const existente = await db.prepare('SELECT estado, accion FROM casillas WHERE tienda_id = ?').get(tienda.id);
  if (existente?.accion) return { error: 'Ya hay algo en camino. Esperá un momento.' };
  const token = crearToken();
  const momento = comoTexto(ahora);
  let fila = existente;
  if (accion === 'crear') {
    if (existente && existente.estado !== 'error') return { error: 'Tu tienda ya tiene una casilla.' };
    const usuario = nombreDeCasilla(tienda.slug);
    if (!usuario) return { error: 'No pudimos armar un nombre de casilla con el link de tu tienda. Contactanos.' };
    try {
      await db
        .prepare(
          `INSERT INTO casillas (tienda_id, usuario, dominio, estado, accion, token_hash, clave_cifrada, clave_visible, error, creada_en, actualizada_en)
           VALUES (?, ?, ?, 'pendiente', 'crear', ?, ?, 0, '', ?, ?)
           ON CONFLICT (tienda_id) DO UPDATE SET usuario = excluded.usuario, dominio = excluded.dominio, estado = 'pendiente', accion = 'crear', token_hash = excluded.token_hash,
             clave_cifrada = excluded.clave_cifrada, clave_visible = 0, error = '', actualizada_en = excluded.actualizada_en`,
        )
        .run(tienda.id, usuario, dominio, hashDeToken(token), cifrar(clave, secreto), momento, momento);
    } catch (error) {
      // La dirección ya es de otra tienda (índice único): pasa si dos tiendas comparten nombre en dominios distintos o por una carrera.
      if (String(error.message).includes('casillas_direccion_unica') || error.code === '23505') return { error: 'Esa dirección ya está en uso. Contactanos.' };
      throw error;
    }
    fila = { usuario, dominio, buzonId: '' };
  } else {
    if (!existente || !['activa', 'suspendida'].includes(existente.estado)) return { error: 'Tu tienda todavía no tiene una casilla activa.' };
    if (accion === 'clave' && existente.estado !== 'activa') return { error: 'La casilla está suspendida.' };
    if (accion === 'suspender' && existente.estado !== 'activa') return { error: 'La casilla ya estaba suspendida.' };
    if (accion === 'reactivar' && existente.estado !== 'suspendida') return { error: 'La casilla no estaba suspendida.' };
    // Una clave que ningún humano conoce (suspender) no se guarda: solo se cifra la que alguien va a recibir.
    const guardar = accion === 'suspender' ? '' : cifrar(clave, secreto);
    const { changes } = await db
      .prepare("UPDATE casillas SET accion = ?, token_hash = ?, clave_cifrada = ?, clave_visible = 0, error = '', actualizada_en = ? WHERE tienda_id = ? AND accion = ''")
      .run(accion, hashDeToken(token), guardar, momento, tienda.id);
    if (!changes) return { error: 'Ya hay algo en camino. Esperá un momento.' };
    fila = await db.prepare('SELECT usuario, dominio, buzon_id AS "buzonId" FROM casillas WHERE tienda_id = ?').get(tienda.id);
  }
  return {
    cuerpo: {
      accion,
      casilla: { id: tienda.id, token, respuesta: `${urlBase}/webhooks/casillas/${tienda.id}` },
      usuario: fila.usuario,
      dominio: fila.dominio,
      direccion: `${fila.usuario}@${fila.dominio}`,
      clave,
      buzonId: fila.buzonId ?? '',
    },
  };
}

// Anula lo anotado cuando n8n no llegó a recibir el pedido: la acción nunca empezó, así que no deja nada trabado ni hace esperar.
async function descartar(db, tiendaId, accion, motivo, ahora = new Date()) {
  const momento = comoTexto(ahora);
  if (accion === 'crear') {
    await db.prepare("UPDATE casillas SET estado = 'error', accion = '', token_hash = '', clave_cifrada = '', error = ?, actualizada_en = ? WHERE tienda_id = ? AND accion = 'crear'").run(motivo, momento, tiendaId);
  } else {
    await db.prepare("UPDATE casillas SET accion = '', token_hash = '', clave_cifrada = '', error = ?, actualizada_en = ? WHERE tienda_id = ? AND accion = ?").run(motivo, momento, tiendaId, accion);
  }
}

// Pide una acción a n8n de punta a punta: la anota, le avisa y, si n8n no la recibe, la descarta.
// `avisarCasillas(evento, cuerpo)` es el notificador (devuelve false si no pudo avisar). Devuelve { ok: true } o { error }.
export async function pedirAccion(db, opciones) {
  const { tienda, accion, avisarCasillas, clave = generarClave() } = opciones;
  if (!ACCIONES.includes(accion)) return { error: 'Acción desconocida.' };
  const dominio = opciones.dominio || DOMINIO_POR_DEFECTO;
  const { cuerpo, error } = await iniciar(db, { ...opciones, dominio, clave });
  if (error) return { error };
  const avisado = await avisarCasillas('casilla_pedida', cuerpo);
  if (!avisado) {
    // `ultimoFallo` (del notificador) dice por qué: el secreto, la dirección, que el flujo esté apagado, la red.
    const motivo = avisarCasillas.ultimoFallo ? ` (${avisarCasillas.ultimoFallo})` : '';
    const mensaje = `No pudimos avisarle al servicio de casillas${motivo}. Probá de nuevo en un rato.`;
    await descartar(db, tienda.id, accion, mensaje);
    return { error: mensaje };
  }
  return { ok: true };
}

// ---------- Lo que contesta n8n ----------

// cuerpo: { token, ok, buzonId?, error? }. `avisar(evento, datos)` es el notificador de mails (para mandar la clave provisoria).
// Devuelve { status, ... } para responderle a n8n: 200 listo, 400 mal armado, 401 token que no corresponde, 409 no había nada en camino.
export async function entregarResultado(db, tiendaId, cuerpo, { secreto, avisar = async () => false, urlBase = '', ahora = new Date() } = {}) {
  const fila = await db.prepare('SELECT estado, accion, token_hash AS "tokenHash", clave_cifrada AS "claveCifrada", usuario, dominio, buzon_id AS "buzonId" FROM casillas WHERE tienda_id = ?').get(tiendaId);
  // Con una tienda sin casilla responde igual que con un token malo: no se puede averiguar qué tiendas tienen una.
  if (!fila || !tokenValido(cuerpo?.token, fila.tokenHash)) return { status: 401, error: 'Token inválido' };
  if (typeof cuerpo.ok !== 'boolean') return { status: 400, error: 'ok tiene que ser true o false' };
  if (!fila.accion) return { status: 409, error: 'No había nada en camino' };
  const momento = comoTexto(ahora);
  const motivoDeError = unaLinea(cuerpo.error, 300);

  if (!cuerpo.ok) {
    const motivo = motivoDeError || (fila.accion === 'crear' ? 'No pudimos crear tu casilla. Probá de nuevo.' : 'No pudimos completar el cambio. Probá de nuevo.');
    if (fila.accion === 'crear') {
      await db.prepare("UPDATE casillas SET estado = 'error', accion = '', token_hash = '', clave_cifrada = '', error = ?, actualizada_en = ? WHERE tienda_id = ?").run(motivo, momento, tiendaId);
    } else {
      await db.prepare("UPDATE casillas SET accion = '', token_hash = '', clave_cifrada = '', error = ?, actualizada_en = ? WHERE tienda_id = ?").run(motivo, momento, tiendaId);
    }
    return { status: 200, ok: true };
  }

  const buzonId = unaLinea(cuerpo.buzonId, 100);
  if (fila.accion === 'crear') {
    // La clave inicial se queda cifrada para mostrarla una vez en el panel.
    await db
      .prepare("UPDATE casillas SET estado = 'activa', accion = '', token_hash = '', clave_visible = 1, buzon_id = ?, error = '', actualizada_en = ? WHERE tienda_id = ?")
      .run(buzonId || fila.buzonId, momento, tiendaId);
  } else if (fila.accion === 'suspender') {
    await db.prepare("UPDATE casillas SET estado = 'suspendida', accion = '', token_hash = '', clave_cifrada = '', error = '', actualizada_en = ? WHERE tienda_id = ?").run(momento, tiendaId);
  } else {
    // clave / reactivar: la clave provisoria ya está puesta en Hostinger. Se la mandamos al titular por mail; si el mail no sale, se muestra una vez en el panel.
    const clave = descifrar(fila.claveCifrada, secreto);
    const titular = await db.prepare('SELECT u.email, t.nombre AS "tiendaNombre" FROM usuarios u JOIN tiendas t ON t.id = u.tienda_id WHERE u.tienda_id = ? ORDER BY u.id LIMIT 1').get(tiendaId);
    let enviada = false;
    if (clave && titular?.email) {
      enviada = await avisar('casilla_clave_provisoria', {
        email: titular.email,
        tienda: { nombre: titular.tiendaNombre },
        casilla: { direccion: `${fila.usuario}@${fila.dominio}` },
        clave,
        urlWebmail: URL_WEBMAIL,
        urlPanel: urlBase ? `${urlBase}/admin/cuenta#casilla` : '',
        reactivada: fila.accion === 'reactivar',
      });
    }
    // Si el mail salió, la clave se borra; si no, queda cifrada para mostrarla una vez.
    await db
      .prepare("UPDATE casillas SET estado = 'activa', accion = '', token_hash = '', clave_cifrada = ?, clave_visible = ?, error = '', actualizada_en = ? WHERE tienda_id = ?")
      .run(enviada ? '' : fila.claveCifrada, enviada ? 0 : 1, momento, tiendaId);
  }
  return { status: 200, ok: true };
}
