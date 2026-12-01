// "Olvidé mi clave" del panel de una tienda. El flujo:
//  1. pedirRestablecer: se escribe el email con el que se suscribió. Si existe, se genera un link de un solo uso (vale una hora) y se manda por mail
//     a la casilla de la tienda (camisetas@vezzadev.com) si tiene una activa; si no, a ese mismo email (ver destinoDeCorreo en avisos-tienda.js).
//  2. leerRestablecer / restablecerClave: el link lleva a elegir una clave nueva. Al usarlo se borran todos los links del usuario y se cierran sus sesiones.
//
// Cómo se cuida: el link tiene 256 bits al azar y en la base queda solo su SHA-256; sirve una vez y vence a la hora; pedir uno nuevo anula los anteriores;
// y nunca se revela si un email tiene cuenta (la respuesta es la misma exista o no).
import { createHash, randomBytes } from 'node:crypto';
import { enTransaccion } from './db.js';
import { destinoDeCorreo } from './avisos-tienda.js';
import { hashClave } from './claves.js';
import { LARGO_MINIMO_CLAVE } from './tiendas.js';

export const MINUTOS_DE_VIGENCIA = 60;
// Cuántos links se pueden pedir por usuario en una hora: frena a quien llene de mails la casilla de otro.
export const MAX_PEDIDOS_POR_HORA = 3;

const comoTexto = (fecha) => fecha.toISOString().slice(0, 19).replace('T', ' ');
const hashDe = (token) => createHash('sha256').update(String(token)).digest('hex');
const FORMATO_DE_TOKEN = /^[A-Za-z0-9_-]{20,100}$/;

// Pide el link. `avisar(evento, datos)` es el notificador de mails; `urlBase` es la dirección pública del panel.
// Devuelve { enviado } (siempre, exista o no el email: quien lo pide no tiene que enterarse de cuál fue el caso).
export async function pedirRestablecer(db, { email, urlBase, avisar, ahora = new Date() }) {
  const limpio = String(email ?? '').trim().slice(0, 200);
  if (!limpio) return { enviado: false };
  const usuario = await db
    .prepare('SELECT u.id, u.tienda_id AS "tiendaId", u.email, u.nombre, t.nombre AS "tiendaNombre" FROM usuarios u JOIN tiendas t ON t.id = u.tienda_id WHERE lower(u.email) = lower(?)')
    .get(limpio);
  if (!usuario) return { enviado: false };

  const haceUnaHora = comoTexto(new Date(ahora.getTime() - 3_600_000));
  const { n } = await db.prepare('SELECT count(*) AS n FROM restablecer_claves WHERE usuario_id = ? AND creado_en > ?').get(usuario.id, haceUnaHora);
  if (Number(n) >= MAX_PEDIDOS_POR_HORA) return { enviado: false };

  const token = randomBytes(32).toString('base64url');
  // Un link nuevo anula los anteriores sin usar: queda uno solo vivo. Los de más de una hora se limpian de paso (los de la última hora quedan: cuentan para el tope).
  await enTransaccion(db, async (tx) => {
    await tx.prepare('DELETE FROM restablecer_claves WHERE usuario_id = ? AND creado_en <= ?').run(usuario.id, haceUnaHora);
    await tx.prepare('UPDATE restablecer_claves SET vence_en = ? WHERE usuario_id = ? AND usado_en IS NULL').run(comoTexto(ahora), usuario.id);
    await tx
      .prepare('INSERT INTO restablecer_claves (usuario_id, token_hash, creado_en, vence_en) VALUES (?, ?, ?, ?)')
      .run(usuario.id, hashDe(token), comoTexto(ahora), comoTexto(new Date(ahora.getTime() + MINUTOS_DE_VIGENCIA * 60_000)));
  });

  const destino = await destinoDeCorreo(db, usuario.tiendaId, usuario.email);
  const enviado = await avisar('clave_restablecer', {
    email: destino.email,
    nombre: usuario.nombre ?? '',
    tienda: { nombre: usuario.tiendaNombre },
    urlRestablecer: `${urlBase}/admin/restablecer/${token}`,
    enCasilla: destino.enCasilla,
    vigenciaMinutos: MINUTOS_DE_VIGENCIA,
  });
  return { enviado: Boolean(enviado) };
}

// El usuario dueño de un link que todavía sirve, o null (no existe, ya se usó o venció).
export async function leerRestablecer(db, token, ahora = new Date()) {
  if (typeof token !== 'string' || !FORMATO_DE_TOKEN.test(token)) return null;
  return (
    (await db
      .prepare(
        `SELECT u.id AS "usuarioId", u.email, r.id AS "restablecerId"
         FROM restablecer_claves r JOIN usuarios u ON u.id = r.usuario_id
         WHERE r.token_hash = ? AND r.usado_en IS NULL AND r.vence_en > ?`,
      )
      .get(hashDe(token), comoTexto(ahora))) ?? null
  );
}

// Pone la clave nueva. Devuelve { ok: true } o { error } ('vencido' si el link no sirve, o { campo, mensaje } con lo que hay que corregir).
export async function restablecerClave(db, token, { nueva, repetida }, ahora = new Date()) {
  const dueno = await leerRestablecer(db, token, ahora);
  if (!dueno) return { error: 'vencido' };
  const clave = String(nueva ?? '');
  if (clave.length < LARGO_MINIMO_CLAVE) return { campo: 'claveNueva', mensaje: `La clave nueva tiene que tener al menos ${LARGO_MINIMO_CLAVE} caracteres` };
  if (clave.length > 200) return { campo: 'claveNueva', mensaje: 'La clave nueva es demasiado larga' };
  if (clave !== String(repetida ?? '')) return { campo: 'claveRepetida', mensaje: 'Las dos claves no coinciden' };

  const hash = await hashClave(clave);
  const usado = await enTransaccion(db, async (tx) => {
    // El link se gasta en el mismo paso en que se verifica: si lo usan dos a la vez, solo uno lo logra.
    const { changes } = await tx
      .prepare('UPDATE restablecer_claves SET usado_en = ? WHERE id = ? AND usado_en IS NULL AND vence_en > ?')
      .run(comoTexto(ahora), dueno.restablecerId, comoTexto(ahora));
    if (!changes) return false;
    await tx.prepare('UPDATE usuarios SET hash_clave = ? WHERE id = ?').run(hash, dueno.usuarioId);
    await tx.prepare('DELETE FROM restablecer_claves WHERE usuario_id = ? AND usado_en IS NULL').run(dueno.usuarioId);
    // Quien tenía la clave vieja (o se la sacaron) no tiene que seguir adentro: se cierran todas las sesiones de este usuario.
    await tx.prepare(`DELETE FROM sesiones WHERE datos::jsonb #>> '{usuario,id}' = ?`).run(String(dueno.usuarioId));
    return true;
  });
  return usado ? { ok: true } : { error: 'vencido' };
}
