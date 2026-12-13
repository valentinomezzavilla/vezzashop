// Casilla de mail propia de cada tienda (función "Casilla de mail propia" del plan): el nombre, las contraseñas, los estados, lo que se le pide a n8n y lo que
// contesta, y el recorrido completo por el panel. n8n se reemplaza por servidores de mentira que guardan lo que les llega.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan, crearSuperadmin } from '../src/plataforma.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { cifrar } from '../src/secretos.js';
import {
  DIAS_CLAVE_VISIBLE,
  MINUTOS_DE_ESPERA,
  entregarResultado,
  esNombreDeCasilla,
  generarClave,
  hashDeToken,
  leerCasilla,
  nombreDeCasilla,
  pedirAccion,
  tomarClaveVisible,
  vencerPendiente,
} from '../src/casillas.js';
import { crearNavegador } from './ayudantes.js';

const SECRETO = 'secreto-de-prueba-de-al-menos-32-caracteres';

// ---------- El nombre de la casilla ----------

test('el nombre de la casilla sale del link de la tienda; los reservados y los que no sirven se resuelven o se rechazan', () => {
  assert.equal(nombreDeCasilla('camisetas'), 'camisetas');
  assert.equal(nombreDeCasilla('Mi-Tienda_2'), 'mitienda_2', 'en minúsculas y sin guiones');
  assert.equal(nombreDeCasilla('tienda-de-futbol'), 'tiendadefutbol', 'sin guiones');
  assert.equal(nombreDeCasilla('a-b-c'), 'abc');
  assert.equal(nombreDeCasilla('info'), 'infotienda', 'info lo usa la plataforma');
  assert.equal(nombreDeCasilla('postmaster'), 'postmastertienda');
  assert.equal(nombreDeCasilla('admin'), 'admintienda');
  assert.equal(nombreDeCasilla('no-reply'), 'noreplytienda', 'sin guiones queda "noreply", que está reservado');
  assert.equal(nombreDeCasilla('tienda'), 'tiendatienda');
  for (const malo of ['', null, undefined, '-', '---', 'ca sa', 'ca@sa', 'ñandu', 'a'.repeat(51)]) assert.equal(nombreDeCasilla(malo), null, String(malo));
  assert.equal(nombreDeCasilla('-casa'), 'casa', 'un guion de más en las puntas no molesta: se saca como todos');
  assert.equal(nombreDeCasilla('a'.repeat(50)), 'a'.repeat(50), 'justo 50 sirve');
  assert.equal(nombreDeCasilla(`${'a'.repeat(30)}-${'b'.repeat(30)}`), null, 'si sin guiones pasa de 50, no sirve');
  assert.ok(esNombreDeCasilla('a.b') && esNombreDeCasilla('a-b_c') && !esNombreDeCasilla('a..b') && !esNombreDeCasilla('.a') && !esNombreDeCasilla('A'));
});

// ---------- Las contraseñas ----------

test('las contraseñas generadas cumplen lo que exige Hostinger, no se repiten y no llevan letras que se confunden', () => {
  const vistas = new Set();
  for (let i = 0; i < 300; i++) {
    const clave = generarClave();
    assert.match(clave, /^[\x21-\x7e]{8,50}$/, 'de 8 a 50 caracteres visibles');
    assert.ok(/[a-z]/.test(clave) && /[A-Z]/.test(clave) && /\d/.test(clave) && /[^A-Za-z0-9]/.test(clave), `mayúscula, minúscula, número y símbolo: ${clave}`);
    assert.doesNotMatch(clave, /[0O1lI]/, 'sin letras que se confunden');
    vistas.add(clave);
  }
  assert.equal(vistas.size, 300);
  assert.equal(generarClave(30).length, 30);
});

// ---------- Lo que se le pide a n8n y lo que contesta (sin servidor) ----------

let db;
let contador = 0;
const avisos = [];
const avisarCasillas = async (evento, cuerpo) => {
  avisos.push({ evento, cuerpo });
  return true;
};
const mails = [];
const avisarMails = async (evento, datos) => {
  mails.push({ evento, datos });
  return true;
};

async function unaTienda(slug = `casa-${(contador += 1)}x${Date.now().toString(36)}`) {
  const { tienda } = await crearTienda(db, { nombre: `Casa ${slug}`, email: `${slug}@ejemplo.com`, slug });
  return tienda;
}
const pedir = (tienda, accion, extra = {}) =>
  pedirAccion(db, { tienda, accion, dominio: 'vezzadev.com', urlBase: 'https://panel.ejemplo.com', secreto: SECRETO, avisarCasillas, ...extra });
const ultimoAviso = () => avisos.at(-1).cuerpo;
const entregar = (tienda, cuerpo, extra = {}) => entregarResultado(db, tienda.id, cuerpo, { secreto: SECRETO, avisar: avisarMails, urlBase: 'https://panel.ejemplo.com', ...extra });
const fila = (tienda) => db.prepare('SELECT * FROM casillas WHERE tienda_id = ?').get(tienda.id);

test('pedir la casilla: se anota, se le avisa a n8n con un token y una clave, y en la base no queda ninguno de los dos en claro', async () => {
  const tienda = await unaTienda('camisetas');
  assert.deepEqual(await pedir(tienda, 'crear'), { ok: true });
  const aviso = avisos.at(-1);
  assert.equal(aviso.evento, 'casilla_pedida');
  const { accion, casilla, usuario, dominio, direccion, clave, buzonId } = aviso.cuerpo;
  assert.deepEqual([accion, usuario, dominio, direccion, buzonId], ['crear', 'camisetas', 'vezzadev.com', 'camisetas@vezzadev.com', '']);
  assert.equal(casilla.id, tienda.id);
  assert.equal(casilla.respuesta, `https://panel.ejemplo.com/webhooks/casillas/${tienda.id}`);
  assert.ok(casilla.token.length >= 40 && clave.length >= 8);

  const guardada = await fila(tienda);
  assert.deepEqual([guardada.estado, guardada.accion, guardada.clave_visible, guardada.buzon_id], ['pendiente', 'crear', 0, '']);
  assert.equal(guardada.token_hash, hashDeToken(casilla.token));
  const todo = JSON.stringify(guardada);
  assert.ok(!todo.includes(casilla.token) && !todo.includes(clave), 'ni el token ni la clave están en claro en la base');
  assert.notEqual(guardada.clave_cifrada, '');
  assert.deepEqual(await leerCasilla(db, tienda.id), { usuario: 'camisetas', dominio: 'vezzadev.com', estado: 'pendiente', accion: 'crear', error: '', claveVisible: false, buzonId: '', creadaEn: guardada.creada_en, actualizadaEn: guardada.actualizada_en, direccion: 'camisetas@vezzadev.com', enCurso: true });

  assert.equal((await pedir(tienda, 'crear')).error, 'Ya hay algo en camino. Esperá un momento.', 'una sola acción en camino por tienda');
});

test('si n8n no recibe el pedido, la casilla queda con error y se puede volver a pedir; y una activa no se pide de nuevo', async () => {
  const tienda = await unaTienda();
  const caido = await pedir(tienda, 'crear', { avisarCasillas: async () => false });
  assert.match(caido.error, /No pudimos avisarle al servicio de casillas/);
  const mala = await leerCasilla(db, tienda.id);
  assert.deepEqual([mala.estado, mala.enCurso, mala.claveVisible], ['error', false, false]);
  assert.equal((await fila(tienda)).clave_cifrada, '', 'la clave que no se usó se borra');

  assert.deepEqual(await pedir(tienda, 'crear'), { ok: true }, 'el reintento anda');
  const { casilla } = ultimoAviso();
  assert.equal((await entregar(tienda, { token: casilla.token, ok: true, buzonId: 'AC123' })).status, 200);
  assert.equal((await pedir(tienda, 'crear')).error, 'Tu tienda ya tiene una casilla.');
});

test('un link que no sirve de nombre, o una dirección ya usada, no crean nada y lo dicen', async () => {
  const sin = await pedirAccion(db, { tienda: { id: (await unaTienda()).id, slug: '---' }, accion: 'crear', dominio: 'vezzadev.com', urlBase: 'https://p.com', secreto: SECRETO, avisarCasillas });
  assert.match(sin.error, /No pudimos armar un nombre de casilla/);

  const primera = await unaTienda('mismo-nombre');
  assert.deepEqual(await pedir(primera, 'crear'), { ok: true });
  // Otra tienda con la misma dirección (por ejemplo, de un link que cambió): la base lo rechaza y se avisa.
  const otra = await unaTienda();
  const repetida = await pedirAccion(db, { tienda: { id: otra.id, slug: 'mismo-nombre' }, accion: 'crear', dominio: 'vezzadev.com', urlBase: 'https://p.com', secreto: SECRETO, avisarCasillas });
  assert.equal(repetida.error, 'Esa dirección ya está en uso. Contactanos.');
  assert.equal(await leerCasilla(db, otra.id), null, 'no quedó nada anotado');
});

test('lo que contesta n8n: sin token, con otro token o para una tienda sin casilla es 401; mal armado, 400; repetido, 409', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  const { casilla } = ultimoAviso();
  assert.equal((await entregar(tienda, { ok: true })).status, 401);
  assert.equal((await entregar(tienda, { token: 'otro-token-que-no-es-el-del-pedido-aaaaaaaa', ok: true })).status, 401);
  assert.equal((await entregar(tienda, { token: casilla.token.slice(0, 10), ok: true })).status, 401);
  assert.equal((await entregar(tienda, null)).status, 401);
  assert.equal((await entregar({ id: 987654 }, { token: casilla.token, ok: true })).status, 401, 'una tienda sin casilla responde igual que un token malo');
  assert.equal((await entregar(tienda, { token: casilla.token })).status, 400, 'falta ok');
  assert.equal((await entregar(tienda, { token: casilla.token, ok: 'si' })).status, 400, 'ok no es true o false');
  assert.equal((await leerCasilla(db, tienda.id)).estado, 'pendiente', 'nada de eso la tocó');

  assert.deepEqual(await entregar(tienda, { token: casilla.token, ok: true, buzonId: 'AC999' }), { status: 200, ok: true });
  assert.equal((await entregar(tienda, { token: casilla.token, ok: true })).status, 401, 'el token se usa una sola vez');
});

test('crear sale bien: la casilla queda activa, y la contraseña inicial se muestra una sola vez', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  const { casilla, clave } = ultimoAviso();
  await entregar(tienda, { token: casilla.token, ok: true, buzonId: 'AC42' });
  const activa = await leerCasilla(db, tienda.id);
  assert.deepEqual([activa.estado, activa.enCurso, activa.claveVisible, activa.buzonId], ['activa', false, true, 'AC42']);
  assert.equal(JSON.stringify(activa).includes(clave), false, 'leerCasilla nunca devuelve la clave');

  assert.equal(await tomarClaveVisible(db, tienda.id, SECRETO), clave, 'la primera vez sale la clave que se le mandó a Hostinger');
  assert.equal(await tomarClaveVisible(db, tienda.id, SECRETO), null, 'la segunda ya no');
  assert.equal((await fila(tienda)).clave_cifrada, '');
  assert.equal((await leerCasilla(db, tienda.id)).claveVisible, false);
});

test('una contraseña que nadie vio en una semana se borra, y con otro secreto no se puede leer', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: true });
  await db.prepare("UPDATE casillas SET actualizada_en = '2020-01-01 00:00:00' WHERE tienda_id = ?").run(tienda.id);
  assert.equal(await tomarClaveVisible(db, tienda.id, SECRETO, new Date('2026-12-01T00:00:00Z')), null, `pasaron más de ${DIAS_CLAVE_VISIBLE} días`);
  assert.equal((await fila(tienda)).clave_cifrada, '');

  const otra = await unaTienda();
  await pedir(otra, 'crear');
  await entregar(otra, { token: ultimoAviso().casilla.token, ok: true });
  assert.equal(await tomarClaveVisible(db, otra.id, 'otro-secreto-de-al-menos-32-caracteres!!'), null, 'cifrada con SECRETO_SESION: con otro no se lee, y no tira');
});

test('crear sale mal: queda con error y el motivo (de una sola línea), y no queda ninguna clave guardada', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: false, error: 'Hostinger respondió 422:\n  sin cupo\u0000 de casillas ' + 'x'.repeat(400) });
  const mala = await leerCasilla(db, tienda.id);
  assert.equal(mala.estado, 'error');
  assert.ok(mala.error.startsWith('Hostinger respondió 422: sin cupo de casillas') && mala.error.length <= 300 && !/[\n\u0000]/.test(mala.error));
  assert.equal((await fila(tienda)).clave_cifrada, '');
  assert.equal((await fila(tienda)).token_hash, '', 'el token ya no sirve');
});

test('olvidé mi contraseña: n8n cambia la clave y la provisoria le llega por mail al titular, sin guardarse', async () => {
  const tienda = await unaTienda('olvidadiza');
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: true, buzonId: 'AC7' });
  await tomarClaveVisible(db, tienda.id, SECRETO);
  const antes = mails.length;

  assert.deepEqual(await pedir(tienda, 'clave'), { ok: true });
  const pedido = ultimoAviso();
  assert.deepEqual([pedido.accion, pedido.buzonId, pedido.direccion], ['clave', 'AC7', 'olvidadiza@vezzadev.com'], 'n8n recibe el id de la casilla que ya se conoce');
  assert.equal((await leerCasilla(db, tienda.id)).estado, 'activa', 'mientras tanto sigue activa');
  assert.equal((await leerCasilla(db, tienda.id)).enCurso, true);

  assert.equal(mails.length, antes, 'todavía no se mandó nada');
  await entregar(tienda, { token: pedido.casilla.token, ok: true, buzonId: 'AC7' });
  assert.equal(mails.length, antes + 1);
  const { evento, datos } = mails.at(-1);
  assert.equal(evento, 'casilla_clave_provisoria');
  assert.equal(datos.email, 'olvidadiza@ejemplo.com', 'al mail con el que se suscribió, no a la casilla');
  assert.equal(datos.clave, pedido.clave, 'la que n8n le puso a la casilla');
  assert.equal(datos.casilla.direccion, 'olvidadiza@vezzadev.com');
  assert.equal(datos.urlWebmail, 'https://mail.hostinger.com');
  assert.equal(datos.reactivada, false);
  const guardada = await fila(tienda);
  assert.deepEqual([guardada.clave_cifrada, guardada.clave_visible, guardada.accion], ['', 0, ''], 'la provisoria no queda guardada');
});

test('si el mail con la provisoria no sale, la clave se muestra una vez en el panel (no se pierde)', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: true, buzonId: 'AC8' });
  await tomarClaveVisible(db, tienda.id, SECRETO);
  await pedir(tienda, 'clave');
  const pedido = ultimoAviso();
  await entregar(tienda, { token: pedido.casilla.token, ok: true }, { avisar: async () => false });
  assert.equal(await tomarClaveVisible(db, tienda.id, SECRETO), pedido.clave);
  assert.equal(await tomarClaveVisible(db, tienda.id, SECRETO), null);
});

test('cambiar la clave falla: la casilla sigue activa con su contraseña de antes, con el aviso del problema', async () => {
  const tienda = await unaTienda();
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: true, buzonId: 'AC9' });
  await tomarClaveVisible(db, tienda.id, SECRETO);
  const antes = mails.length;
  await pedir(tienda, 'clave');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: false });
  const casilla = await leerCasilla(db, tienda.id);
  assert.deepEqual([casilla.estado, casilla.enCurso, casilla.error], ['activa', false, 'No pudimos completar el cambio. Probá de nuevo.']);
  assert.equal(mails.length, antes, 'no se mandó ninguna clave');
  assert.equal((await fila(tienda)).clave_cifrada, '');
});

test('suspender y reactivar: la suspendida queda sin acceso (una clave que nadie conoce, que no se guarda) y al volver recibe una provisoria por mail', async () => {
  const tienda = await unaTienda('suspendida');
  await pedir(tienda, 'crear');
  await entregar(tienda, { token: ultimoAviso().casilla.token, ok: true, buzonId: 'AC10' });
  await tomarClaveVisible(db, tienda.id, SECRETO);

  assert.equal((await pedir(tienda, 'reactivar')).error, 'La casilla no estaba suspendida.');
  assert.deepEqual(await pedir(tienda, 'suspender'), { ok: true });
  const suspender = ultimoAviso();
  assert.equal(suspender.accion, 'suspender');
  assert.ok(suspender.clave.length >= 8, 'n8n recibe una clave al azar para ponerla');
  assert.equal((await fila(tienda)).clave_cifrada, '', 'esa clave no se guarda: nadie la sabe');
  await entregar(tienda, { token: suspender.casilla.token, ok: true });
  assert.equal((await leerCasilla(db, tienda.id)).estado, 'suspendida');
  assert.equal((await pedir(tienda, 'clave')).error, 'La casilla está suspendida.', 'suspendida no se le cambia la clave');
  assert.equal((await pedir(tienda, 'suspender')).error, 'La casilla ya estaba suspendida.');

  const antes = mails.length;
  assert.deepEqual(await pedir(tienda, 'reactivar'), { ok: true });
  const reactivar = ultimoAviso();
  await entregar(tienda, { token: reactivar.casilla.token, ok: true });
  assert.equal((await leerCasilla(db, tienda.id)).estado, 'activa');
  assert.equal(mails.length, antes + 1);
  assert.deepEqual([mails.at(-1).datos.clave, mails.at(-1).datos.reactivada], [reactivar.clave, true]);
});

test('si n8n no contesta a tiempo la acción se da por fallida y se puede volver a pedir', async () => {
  const ahora = new Date('2026-12-01T12:00:00Z');
  const tienda = await unaTienda();
  await pedir(tienda, 'crear', { ahora });
  await vencerPendiente(db, tienda.id, new Date(ahora.getTime() + (MINUTOS_DE_ESPERA - 1) * 60_000));
  assert.equal((await leerCasilla(db, tienda.id)).estado, 'pendiente', 'todavía puede contestar');
  await vencerPendiente(db, tienda.id, new Date(ahora.getTime() + (MINUTOS_DE_ESPERA + 1) * 60_000));
  const vencida = await leerCasilla(db, tienda.id);
  assert.deepEqual([vencida.estado, vencida.enCurso], ['error', false]);
  assert.match(vencida.error, /a tiempo/);

  // Una casilla que ya existía solo pierde la acción: sigue activa.
  const otra = await unaTienda();
  await pedir(otra, 'crear', { ahora });
  await entregar(otra, { token: ultimoAviso().casilla.token, ok: true, buzonId: 'AC11' }, { ahora });
  await pedir(otra, 'clave', { ahora });
  await vencerPendiente(db, otra.id, new Date(ahora.getTime() + 20 * 60_000));
  const sigue = await leerCasilla(db, otra.id);
  assert.deepEqual([sigue.estado, sigue.enCurso], ['activa', false]);
  // Y el token vencido ya no sirve.
  assert.equal((await entregar(otra, { token: ultimoAviso().casilla.token, ok: true })).status, 401);
});

// ---------- El recorrido por el panel, con n8n de mentira ----------

let servidor;
let n8nCasillas;
let n8nMails;
let dirSubidas;
let puerto;
let respuestaCasillas = 202;
const pedidosACasillas = [];
const mailsRecibidos = [];

const servidorFalso = (guardar, codigo = () => 200) =>
  http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => {
      guardar({ headers: req.headers, cuerpo: JSON.parse(cuerpo || '{}') });
      res.writeHead(codigo(), { 'content-type': 'application/json' }).end('{"recibido":true}');
    });
  });

before(async () => {
  db = await abrirBase(':memory:');
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'casillas-'));
  n8nCasillas = servidorFalso((r) => pedidosACasillas.push(r), () => respuestaCasillas);
  n8nMails = servidorFalso((r) => mailsRecibidos.push(r));
  n8nCasillas.listen(0);
  n8nMails.listen(0);
  await Promise.all([once(n8nCasillas, 'listening'), once(n8nMails, 'listening')]);
  const config = {
    produccion: false,
    secretoSesion: SECRETO,
    dominio: 'localhost',
    dirImportaciones: '.',
    dirSubidas,
    contactoPlataforma: 'info@ejemplo.com',
    n8n: { url: `http://127.0.0.1:${n8nMails.address().port}/webhook/mails`, secreto: 'secreto-de-n8n' },
    casillas: { url: `http://127.0.0.1:${n8nCasillas.address().port}/webhook/casillas`, secreto: 'secreto-de-n8n', dominio: 'vezzadev.com' },
  };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  for (const s of [servidor, n8nCasillas, n8nMails]) {
    s?.closeAllConnections();
    s?.close();
  }
  rmSync(dirSubidas, { recursive: true, force: true });
});

// Una tienda en un plan con las funciones dadas, con la sesión iniciada. `slug`: el link (y el nombre de la casilla).
async function conSesion(funciones, slug = `panel-${(contador += 1)}x${Date.now().toString(36)}`) {
  const { tienda, clave } = await crearTienda(db, { nombre: `Tienda ${slug}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${slug}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, tienda.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tienda, slug, email: `${slug}@ejemplo.com` };
}
const cuenta = async (t) => (await t.nav.pedir('/admin/cuenta')).text();
const crearCasilla = (t) => t.nav.enviar('/admin/cuenta/casilla', {}, { desde: '/admin/cuenta' });
const olvide = (t) => t.nav.enviar('/admin/cuenta/casilla/clave', {}, { desde: '/admin/cuenta' });
const contestar = (id, cuerpo) =>
  fetch(`http://127.0.0.1:${puerto}/webhooks/casillas/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
const seccion = (html) => html.slice(html.indexOf('id="casilla"'), html.indexOf('<h2>Tu plan</h2>'));

test('un plan sin la función ve la casilla bloqueada, y armar los pedidos a mano no hace nada', async () => {
  const t = await conSesion(funcionesDePreset('a_medida'));
  assert.ok(seccion(await cuenta(t)).includes('no incluye <strong>Casilla de mail propia</strong>'));
  const antes = pedidosACasillas.length;
  const csrf = await t.nav.csrfDe('/admin/cuenta');
  for (const ruta of ['/admin/cuenta/casilla', '/admin/cuenta/casilla/clave']) {
    assert.equal((await t.nav.pedir(ruta, { method: 'POST', body: new URLSearchParams({ _csrf: csrf }) })).status, 302);
  }
  assert.equal(pedidosACasillas.length, antes, 'no se le avisó a n8n');
  assert.equal(await leerCasilla(db, t.tienda.id), null);
});

test('el recorrido: crear la casilla, ver la contraseña una sola vez, olvidarla y recibir la provisoria por mail', async () => {
  const t = await conSesion(['casilla'], 'camisetas-demo');
  let html = seccion(await cuenta(t));
  assert.ok(html.includes('Crear mi casilla') && !html.includes('Olvidé la contraseña'));

  assert.equal((await crearCasilla(t)).status, 302);
  const pedido = pedidosACasillas.at(-1);
  assert.equal(pedido.headers['x-webhook-secret'], 'secreto-de-n8n');
  assert.equal(pedido.cuerpo.evento, 'casilla_pedida');
  assert.deepEqual([pedido.cuerpo.accion, pedido.cuerpo.direccion], ['crear', 'camisetasdemo@vezzadev.com']);
  assert.ok(pedido.cuerpo.casilla.respuesta.endsWith(`/webhooks/casillas/${t.tienda.id}`));

  html = seccion(await cuenta(t));
  assert.ok(html.includes('camisetasdemo@vezzadev.com') && html.includes('Creándose') && html.includes('Actualizar'));
  assert.ok(!html.includes('Crear mi casilla'), 'ya no se puede volver a pedir');
  assert.ok(!html.includes('Usar mi casilla en Gmail'), 'el instructivo de Gmail aparece cuando la casilla está activa');

  // n8n contesta que salió bien: la contraseña aparece, una sola vez.
  assert.equal((await contestar(t.tienda.id, { token: pedido.cuerpo.casilla.token, ok: true, buzonId: 'AC55' })).status, 200);
  html = seccion(await cuenta(t));
  assert.ok(html.includes('Activa') && html.includes(`<code>${pedido.cuerpo.clave}</code>`), 'se ve la contraseña');
  assert.ok(html.includes('Entrar a mi casilla') && html.includes('https://mail.hostinger.com') && html.includes('Olvidé la contraseña de mi casilla'));
  assert.ok(html.includes('Usar mi casilla en Gmail') && html.includes('imap.hostinger.com') && html.includes('smtp.hostinger.com'), 'con los datos de Hostinger');
  assert.ok(html.split('camisetasdemo@vezzadev.com').length > 4, 'y con su dirección en los pasos');
  const otraVez = seccion(await cuenta(t));
  assert.ok(!otraVez.includes('Tu contraseña</strong>') && !otraVez.includes(pedido.cuerpo.clave), 'la segunda vez ya no se muestra');

  // Olvidó la contraseña: se le pide a n8n una provisoria, que llega al mail con el que se suscribió.
  assert.equal((await olvide(t)).status, 302);
  const cambio = pedidosACasillas.at(-1).cuerpo;
  assert.deepEqual([cambio.accion, cambio.buzonId], ['clave', 'AC55']);
  assert.notEqual(cambio.clave, pedido.cuerpo.clave, 'otra clave');
  const mailsAntes = mailsRecibidos.length;
  assert.equal((await contestar(t.tienda.id, { token: cambio.casilla.token, ok: true })).status, 200);
  // El mail sale sin esperar la respuesta de n8n: se da un momento.
  for (let i = 0; i < 50 && mailsRecibidos.length === mailsAntes; i++) await new Promise((r) => setTimeout(r, 20));
  const mail = mailsRecibidos.at(-1).cuerpo;
  assert.equal(mail.evento, 'casilla_clave_provisoria');
  assert.deepEqual([mail.email, mail.clave, mail.casilla.direccion], [t.email, cambio.clave, 'camisetasdemo@vezzadev.com']);
  assert.ok(!seccion(await cuenta(t)).includes(cambio.clave), 'la provisoria no se muestra en el panel: solo va por mail');
});

test('la entrega de n8n por internet: id que no existe, token que no es y cuerpo roto responden como corresponde', async () => {
  const t = await conSesion(['casilla']);
  await crearCasilla(t);
  const { casilla } = pedidosACasillas.at(-1).cuerpo;
  assert.equal((await contestar('abc', {})).status, 404);
  assert.equal((await contestar(t.tienda.id, { token: 'x'.repeat(40), ok: true })).status, 401);
  assert.equal((await contestar(999999, { token: casilla.token, ok: true })).status, 401);
  assert.equal((await contestar(t.tienda.id, '{no es json')).status, 400);
  assert.equal((await contestar(t.tienda.id, JSON.stringify({ token: casilla.token, ok: true, relleno: 'x'.repeat(30_000) }))).status, 413);
  assert.equal((await leerCasilla(db, t.tienda.id)).estado, 'pendiente', 'nada de eso la tocó');
  assert.equal((await contestar(t.tienda.id, { token: casilla.token, ok: false, error: 'Hostinger respondió 409: ya existe' })).status, 200);
  const html = seccion(await cuenta(t));
  assert.ok(html.includes('Con problemas') && html.includes('Hostinger respondió 409: ya existe') && html.includes('Intentar de nuevo'));
});

test('si n8n está caído al pedir la casilla, el cliente lo ve y puede reintentar; sin la URL de n8n no se ofrece', async () => {
  const t = await conSesion(['casilla']);
  respuestaCasillas = 500;
  try {
    assert.equal((await crearCasilla(t)).status, 302);
  } finally {
    respuestaCasillas = 202;
  }
  const html = seccion(await cuenta(t));
  assert.ok(html.includes('Con problemas') && html.includes('No pudimos avisarle al servicio de casillas') && html.includes('Intentar de nuevo'));
  assert.equal((await crearCasilla(t)).status, 302);
  assert.equal((await leerCasilla(db, t.tienda.id)).estado, 'pendiente', 'el reintento salió');

  const sinN8n = crearApp({ db, config: { produccion: false, secretoSesion: SECRETO, dominio: 'localhost', dirImportaciones: '.', dirSubidas, contactoPlataforma: 'info@ejemplo.com' } }).listen(0);
  await once(sinN8n, 'listening');
  try {
    const { tienda, clave } = await crearTienda(db, { nombre: 'Sin n8n', email: 'sin-n8n-casilla@ejemplo.com', slug: 'sin-n8n-casilla' });
    const planId = await crearPlan(db, { nombre: 'Plan sin n8n', precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: ['casilla'] });
    await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, tienda.id);
    const nav = crearNavegador(`http://127.0.0.1:${sinN8n.address().port}`);
    await nav.enviar('/admin/ingresar', { email: 'sin-n8n-casilla@ejemplo.com', clave });
    const pagina = await (await nav.pedir('/admin/cuenta')).text();
    assert.ok(seccion(pagina).includes('Por ahora no podemos crear casillas') && !seccion(pagina).includes('Crear mi casilla'));
  } finally {
    sinN8n.closeAllConnections();
    sinN8n.close();
  }
});

test('suspender y reactivar a un cliente desde la plataforma mueve también su casilla', async () => {
  const t = await conSesion(['casilla']);
  await crearCasilla(t);
  await contestar(t.tienda.id, { token: pedidosACasillas.at(-1).cuerpo.casilla.token, ok: true, buzonId: 'AC60' });

  const email = `super-casillas-${Date.now().toString(36)}@vezza.dev`;
  const { clave } = await crearSuperadmin(db, { email });
  const admin = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await admin.enviar('/plataforma/ingresar', { email, clave }, { desde: '/plataforma/ingresar' })).status, 302);

  const desde = `/plataforma/clientes/${t.tienda.id}`;
  assert.equal((await admin.enviar(`${desde}/suspender`, { motivo: 'falta de pago' }, { desde })).status, 302);
  const suspender = pedidosACasillas.at(-1).cuerpo;
  assert.deepEqual([suspender.accion, suspender.buzonId, suspender.usuario], ['suspender', 'AC60', t.slug.replaceAll('-', '')]);
  await contestar(t.tienda.id, { token: suspender.casilla.token, ok: true });
  assert.equal((await leerCasilla(db, t.tienda.id)).estado, 'suspendida');

  const mailsAntes = mailsRecibidos.length;
  assert.equal((await admin.enviar(`${desde}/reactivar`, {}, { desde })).status, 302);
  const reactivar = pedidosACasillas.at(-1).cuerpo;
  assert.equal(reactivar.accion, 'reactivar');
  await contestar(t.tienda.id, { token: reactivar.casilla.token, ok: true });
  assert.equal((await leerCasilla(db, t.tienda.id)).estado, 'activa');
  for (let i = 0; i < 50 && mailsRecibidos.length === mailsAntes; i++) await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([mailsRecibidos.at(-1).cuerpo.evento, mailsRecibidos.at(-1).cuerpo.reactivada], ['casilla_clave_provisoria', true]);

  // Un cliente sin casilla se suspende y se reactiva como siempre.
  const sin = await conSesion([]);
  const hasta = `/plataforma/clientes/${sin.tienda.id}`;
  const antes = pedidosACasillas.length;
  assert.equal((await admin.enviar(`${hasta}/suspender`, { motivo: 'x' }, { desde: hasta })).status, 302);
  assert.equal((await admin.enviar(`${hasta}/reactivar`, {}, { desde: hasta })).status, 302);
  assert.equal(pedidosACasillas.length, antes, 'sin casilla, no se le avisa a n8n');
});

test('cifrar sigue siendo el que usa la plataforma para los secretos (la clave guardada no se puede leer sin SECRETO_SESION)', async () => {
  assert.notEqual(cifrar('Abc123!x', SECRETO), 'Abc123!x');
  assert.match(cifrar('Abc123!x', SECRETO), /^v1\./);
});
