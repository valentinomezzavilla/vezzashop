// Dos cosas que usan la casilla de mail de la tienda (o, si no tiene, el email con el que se suscribió):
//  - los avisos de lo que pasa en el negocio (pedido nuevo, pago, cambios de estado), para los planes que incluyen la casilla;
//  - "olvidé mi clave" del panel, con el link por mail.
// n8n se reemplaza por un servidor de mentira que guarda lo que le llega.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda, autenticar } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { actualizarAjustes } from '../src/diseno.js';
import { crearMetodoEntrega } from '../src/pagos.js';
import { crearPedido, leerPedido } from '../src/pedidos.js';
import { destinoDeCorreo } from '../src/avisos-tienda.js';
import { MAX_PEDIDOS_POR_HORA, leerRestablecer, pedirRestablecer, restablecerClave } from '../src/restablecer-clave.js';
import { crearNavegador, enviarConHost } from './ayudantes.js';
import { crearN8nFalso } from './mercadopago-falso.js';

let n8n;
let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  n8n = crearN8nFalso();
  n8n.servidor.listen(0, '127.0.0.1');
  await once(n8n.servidor, 'listening');
  n8n.puerto = n8n.servidor.address().port;
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'avisos-'));
});

after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
  n8n.servidor.closeAllConnections();
  n8n.servidor.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

beforeEach(async () => {
  servidor?.closeAllConnections();
  servidor?.close();
  n8n.recibidos.length = 0;
  n8n.fallar = false;
  db = await abrirBase(':memory:');
  const config = {
    produccion: false,
    secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres',
    dominio: 'localhost',
    dirImportaciones: '.',
    dirSubidas,
    n8n: { url: `http://127.0.0.1:${n8n.puerto}/hook`, secreto: 'secreto-de-n8n' },
  };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

const base = () => `http://127.0.0.1:${puerto}`;
const avisosDe = (evento) => n8n.recibidos.filter((r) => r.cuerpo.evento === evento).map((r) => r.cuerpo);
// Los mails salen sin que nadie los espere (después de contestar): se espera a que lleguen.
async function esperarAvisos(evento, cantidad = 1) {
  for (let i = 0; i < 100 && avisosDe(evento).length < cantidad; i++) await new Promise((r) => setTimeout(r, 20));
  return avisosDe(evento);
}
const unPoco = () => new Promise((r) => setTimeout(r, 150));

const CON_CASILLA = [...funcionesDePreset('a_medida'), 'casilla'];
const SIN_CASILLA = funcionesDePreset('a_medida');

// Una tienda con un producto, retiro en el local y pago en efectivo, en un plan con las funciones dadas. `casilla`: el estado de su casilla (o null: no tiene).
async function tienda({ funciones = CON_CASILLA, casilla = 'activa', conSesion = true } = {}) {
  contador++;
  const slug = `tienda-aviso-${contador}`;
  const email = `${slug}@personal.com`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Nube ${contador}`, email, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${slug}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  const { productos } = interpretarHoja([['ID', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 100]]);
  await aplicarImportacion(db, creada.id, productos);
  await actualizarAjustes(db, creada.id, { whatsapp: '5493511234567', pagoTransferencia: true, transferenciaAlias: 'mi.alias.mp' });
  const retiro = await crearMetodoEntrega(db, creada.id, { tipo: 'retiro', nombre: 'Retiro en el local', descripcion: '', costo: 0, gratisDesde: null, aceptaEfectivo: true, activo: true });
  const usuario = slug.replaceAll('-', '');
  if (casilla) {
    await db
      .prepare("INSERT INTO casillas (tienda_id, usuario, dominio, estado, buzon_id) VALUES (?, ?, 'vezzadev.com', ?, 'AC1')")
      .run(creada.id, usuario, casilla);
  }
  let nav = null;
  if (conSesion) {
    nav = crearNavegador(base());
    assert.equal((await nav.enviar('/admin/ingresar', { email, clave })).status, 302);
  }
  return { nav, tiendaId: creada.id, slug, email, clave, retiro, direccion: `${usuario}@vezzadev.com`, host: `${slug}.localhost` };
}

const pedidoDirecto = (tiendaId, { notas = '', email = 'lucia@correo.com' } = {}) =>
  crearPedido(db, tiendaId, [{ idProducto: 'TAZA', cantidad: 2 }], {
    cliente: { nombre: 'Lucía Gómez', telefono: '351 123 4567', email },
    entrega: { tipo: 'retiro', nombre: 'Retiro en el local', descripcion: '', costo: 0, gratisDesde: null },
    direccion: { calle: '', piso: '', ciudad: '', provincia: '', cp: '', referencias: '' },
    pago: { clave: 'efectivo', descuento: 0 },
    notas,
  });

// ---------- A dónde van los mails de una tienda ----------

test('los mails van a la casilla de la tienda si está activa; si no, al email con el que se suscribió', async () => {
  const activa = await tienda({ conSesion: false });
  assert.deepEqual(await destinoDeCorreo(db, activa.tiendaId), { email: activa.direccion, enCasilla: true, conAvisos: true });
  assert.equal((await destinoDeCorreo(db, activa.tiendaId, 'otro@personal.com')).email, activa.direccion, 'la casilla gana al email que se pase');

  for (const estado of ['pendiente', 'suspendida', 'error']) {
    const t = await tienda({ casilla: estado, conSesion: false });
    assert.deepEqual(await destinoDeCorreo(db, t.tiendaId), { email: t.email, enCasilla: false, conAvisos: true }, `con la casilla ${estado}`);
  }
  const sinCasilla = await tienda({ casilla: null, conSesion: false });
  assert.deepEqual(await destinoDeCorreo(db, sinCasilla.tiendaId), { email: sinCasilla.email, enCasilla: false, conAvisos: true });

  // Un plan que ya no incluye la función: la casilla (que sigue en Hostinger) no cuenta y no hay avisos.
  const sinFuncion = await tienda({ funciones: SIN_CASILLA, conSesion: false });
  assert.deepEqual(await destinoDeCorreo(db, sinFuncion.tiendaId), { email: sinFuncion.email, enCasilla: false, conAvisos: false });
});

// ---------- Avisos de lo que pasa en la tienda ----------

test('un pedido nuevo por el checkout le llega a la casilla de la tienda, con todo lo que hace falta y el mensaje del comprador', async () => {
  const t = await tienda();
  const origen = `http://${t.host}:${puerto}`;
  const respuesta = await enviarConHost(puerto, t.host, '/checkout', [
    ['id', 'TAZA'], ['cantidad', '2'], ['nombre', 'Lucía Gómez'], ['telefono', '351 123 4567'], ['email', 'lucia@correo.com'],
    ['entrega', String(t.retiro)], ['pago', 'transferencia'], ['notas', 'Que sea para regalo, por favor.'],
  ], { origin: origen });
  assert.equal(respuesta.status, 303);

  const [aviso] = await esperarAvisos('aviso_tienda');
  assert.ok(aviso, 'salió el aviso');
  const pedido = await leerPedido(db, t.tiendaId, (await db.prepare('SELECT id FROM pedidos WHERE tienda_id = ?').get(t.tiendaId)).id);
  assert.equal(aviso.email, t.direccion, 'a la casilla de la tienda');
  assert.equal(aviso.tipo, 'pedido_nuevo');
  assert.equal(aviso.tienda.nombre, `Nube ${contador}`);
  assert.equal(aviso.titulo, `Pedido nuevo #${pedido.numero} de Lucía Gómez`);
  assert.equal(aviso.url, `http://localhost:${puerto}/admin/pedidos/${pedido.id}`, 'el botón lleva al pedido en el panel');
  assert.equal(aviso.responderA, 'lucia@correo.com', 'responder el mail le contesta al comprador');
  const filas = Object.fromEntries(aviso.filas);
  assert.equal(filas.Comprador, 'Lucía Gómez');
  assert.equal(filas['Mensaje del comprador'], 'Que sea para regalo, por favor.');
  assert.match(filas.Total, /3\.000,00/);
  assert.deepEqual(aviso.items, ['2 × Taza']);
  assert.equal(avisosDe('pedido_actualizado').length, 0, 'al comprador no se le manda nada por esto');
});

test('si el plan no incluye la casilla, el pedido no manda ningún aviso a la tienda', async () => {
  const t = await tienda({ funciones: SIN_CASILLA, casilla: null });
  const respuesta = await enviarConHost(puerto, t.host, '/checkout', [
    ['id', 'TAZA'], ['cantidad', '1'], ['nombre', 'Lucía Gómez'], ['telefono', '351 123 4567'], ['entrega', String(t.retiro)], ['pago', 'transferencia'],
  ], { origin: `http://${t.host}:${puerto}` });
  assert.equal(respuesta.status, 303);
  await unPoco();
  assert.equal(avisosDe('aviso_tienda').length, 0);
});

test('con la casilla todavía sin activar, el aviso va al email con el que se suscribió', async () => {
  const t = await tienda({ casilla: 'pendiente' });
  await enviarConHost(puerto, t.host, '/checkout', [
    ['id', 'TAZA'], ['cantidad', '1'], ['nombre', 'Lucía Gómez'], ['telefono', '351 123 4567'], ['entrega', String(t.retiro)], ['pago', 'transferencia'],
  ], { origin: `http://${t.host}:${puerto}` });
  const [aviso] = await esperarAvisos('aviso_tienda');
  assert.equal(aviso.email, t.email);
  assert.equal(aviso.responderA, '', 'sin email del comprador no hay a quién responderle');
});

test('un n8n caído no rompe la compra', async () => {
  const t = await tienda();
  n8n.fallar = true;
  const respuesta = await enviarConHost(puerto, t.host, '/checkout', [
    ['id', 'TAZA'], ['cantidad', '1'], ['nombre', 'Lucía Gómez'], ['telefono', '351 123 4567'], ['entrega', String(t.retiro)], ['pago', 'transferencia'],
  ], { origin: `http://${t.host}:${puerto}` });
  assert.equal(respuesta.status, 303);
  assert.match(respuesta.location, /^\/pedido\//);
  assert.equal((await esperarAvisos('aviso_tienda')).length, 1, 'se intentó avisar, y el fallo no le llegó al comprador');
});

test('cambiar el estado, el envío o cancelar un pedido desde el panel le avisa a la tienda; no hacer nada, no', async () => {
  const t = await tienda();
  const { id, numero } = await pedidoDirecto(t.tiendaId);
  const desde = `/admin/pedidos/${id}`;

  assert.equal((await t.nav.enviar(`${desde}/estado`, { estado: 'pagado' }, { desde })).status, 302);
  let [aviso] = await esperarAvisos('aviso_tienda', 1);
  assert.equal(aviso.tipo, 'pedido_estado');
  assert.equal(aviso.email, t.direccion);
  assert.equal(aviso.titulo, `Pedido #${numero}: Pagado`);
  assert.equal(aviso.mensaje, 'El pedido pasó a "Pagado".');
  assert.equal(aviso.url, `http://localhost:${puerto}/admin/pedidos/${id}`);

  // Dejarlo como estaba no es una novedad.
  await t.nav.enviar(`${desde}/estado`, { estado: 'pagado' }, { desde });
  await unPoco();
  assert.equal(avisosDe('aviso_tienda').length, 1);

  assert.equal((await t.nav.enviar(`${desde}/estado`, { estado: 'enviado' }, { desde })).status, 302);
  assert.equal((await esperarAvisos('aviso_tienda', 2)).at(-1).titulo, `Pedido #${numero}: Listo para retirar`, 'con retiro, "Enviado" se lee "Listo para retirar"');

  assert.equal((await t.nav.enviar(`${desde}/cancelar`, {}, { desde })).status, 302);
  const todos = await esperarAvisos('aviso_tienda', 3);
  assert.equal(todos.at(-1).titulo, `Pedido #${numero}: Cancelado`);
  assert.equal(todos.at(-1).mensaje, 'El pedido se canceló y los productos volvieron al stock.');
});

test('sin la casilla en el plan, cambiar un pedido no manda avisos a la tienda', async () => {
  const t = await tienda({ funciones: SIN_CASILLA, casilla: null });
  const { id } = await pedidoDirecto(t.tiendaId);
  await t.nav.enviar(`/admin/pedidos/${id}/estado`, { estado: 'pagado' }, { desde: `/admin/pedidos/${id}` });
  await unPoco();
  assert.equal(avisosDe('aviso_tienda').length, 0);
});

// ---------- Olvidé mi clave ----------

const olvide = (nav, email) => nav.enviar('/admin/olvide', { email }, { desde: '/admin/olvide' });
const tokenDe = (aviso) => aviso.urlRestablecer.split('/').pop();

test('el login ofrece "¿Olvidaste tu clave?" y la pantalla pide el email', async () => {
  const nav = crearNavegador(base());
  assert.match(await (await nav.pedir('/admin/ingresar')).text(), /href="\/admin\/olvide"[^>]*>¿Olvidaste tu clave\?/);
  const html = await (await nav.pedir('/admin/olvide')).text();
  assert.match(html, /name="email"/);
  assert.match(html, /action="\/admin\/olvide"/);
});

test('el link para recuperar la clave va al email de la cuenta (aunque la tienda tenga casilla), y con él se elige una clave nueva', async () => {
  const t = await tienda({ conSesion: false });
  const nav = crearNavegador(base());
  const respuesta = await olvide(nav, t.email.toUpperCase());
  assert.equal(respuesta.status, 200);
  const pantalla = await respuesta.text();
  assert.match(pantalla, /Si <strong>.*<\/strong> tiene una cuenta/);
  assert.ok(!pantalla.includes(t.direccion), 'no se muestra a dónde fue: eso diría que la cuenta existe');

  const [aviso] = await esperarAvisos('clave_restablecer');
  assert.equal(aviso.email, t.email, 'al email con el que se pidió, no a la casilla de la tienda');
  assert.notEqual(aviso.email, t.direccion);
  assert.equal(aviso.tienda.nombre, `Nube ${contador}`);
  assert.equal(aviso.vigenciaMinutos, 60);
  assert.match(aviso.urlRestablecer, new RegExp(`^http://localhost:${puerto}/admin/restablecer/[\\w-]{43}$`));
  const token = tokenDe(aviso);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM restablecer_claves WHERE token_hash = ?').get(token)).n, 0, 'en la base no queda el link, solo su hash');

  // El link abre el formulario (sin cache y sin pasar el link a otros sitios).
  const formulario = await nav.pedir(`/admin/restablecer/${token}`);
  assert.equal(formulario.status, 200);
  assert.equal(formulario.headers.get('referrer-policy'), 'no-referrer');
  assert.match(formulario.headers.get('cache-control'), /no-store/);
  assert.match(await formulario.text(), /name="claveNueva"/);

  // Una clave corta o que no coincide no gasta el link.
  const corta = await nav.enviar(`/admin/restablecer/${token}`, { claveNueva: '123', claveRepetida: '123' }, { desde: `/admin/restablecer/${token}` });
  assert.equal(corta.status, 400);
  assert.match(await corta.text(), /al menos 6 caracteres/);
  const distinta = await nav.enviar(`/admin/restablecer/${token}`, { claveNueva: 'clave-nueva-1', claveRepetida: 'clave-nueva-2' }, { desde: `/admin/restablecer/${token}` });
  assert.equal(distinta.status, 400);
  assert.match(await distinta.text(), /no coinciden/);
  assert.ok(await leerRestablecer(db, token), 'el link sigue sirviendo');

  const listo = await nav.enviar(`/admin/restablecer/${token}`, { claveNueva: 'clave-nueva-1', claveRepetida: 'clave-nueva-1' }, { desde: `/admin/restablecer/${token}` });
  assert.equal(listo.status, 302);
  assert.equal(listo.headers.get('location'), '/admin/ingresar');
  assert.match(await (await nav.pedir('/admin/ingresar')).text(), /cambiaste tu clave/);
  assert.equal(await autenticar(db, t.email, t.clave), null, 'la clave vieja ya no entra');
  assert.ok(await autenticar(db, t.email, 'clave-nueva-1'), 'la nueva sí');
  assert.equal((await nav.enviar('/admin/ingresar', { email: t.email, clave: 'clave-nueva-1' })).status, 302);

  // Un link sirve una sola vez.
  const otraVez = await nav.pedir(`/admin/restablecer/${token}`);
  assert.equal(otraVez.status, 410);
  assert.match(await otraVez.text(), /Este link ya no sirve/);
  const anonimo = crearNavegador(base());
  assert.equal((await anonimo.enviar(`/admin/restablecer/${token}`, { claveNueva: 'otra-clave-9', claveRepetida: 'otra-clave-9' }, { desde: '/admin/olvide' })).status, 410);
  assert.ok(await autenticar(db, t.email, 'clave-nueva-1'), 'no se cambió');
});

test('con o sin casilla (activa, sin activar, suspendida, o con un plan que no la incluye), el link va siempre al email de la cuenta', async () => {
  const casos = [
    await tienda({ casilla: 'activa', conSesion: false }),
    await tienda({ casilla: null, conSesion: false }),
    await tienda({ casilla: 'pendiente', conSesion: false }),
    await tienda({ casilla: 'suspendida', conSesion: false }),
    await tienda({ funciones: SIN_CASILLA, casilla: 'activa', conSesion: false }),
  ];
  for (const [i, t] of casos.entries()) {
    await olvide(crearNavegador(base()), t.email);
    const avisos = await esperarAvisos('clave_restablecer', i + 1);
    assert.equal(avisos.at(-1).email, t.email, `caso ${i}`);
  }
});

test('con un email que no tiene cuenta la respuesta es la misma y no se manda nada', async () => {
  const t = await tienda({ conSesion: false });
  const conCuenta = await (await olvide(crearNavegador(base()), t.email)).text();
  const sinCuenta = await (await olvide(crearNavegador(base()), 'nadie@nada.com')).text();
  const sinEmailValido = await olvide(crearNavegador(base()), 'esto no es un mail');
  assert.equal(sinEmailValido.status, 400);
  assert.match(await sinEmailValido.text(), /Escribí el email con el que creaste tu cuenta/);
  // Salvo por el email que se escribió, es la misma pantalla.
  const igual = (a, b) => a.replace(/<strong>[^<]*<\/strong>/, '').replace(/value="[^"]*"/g, '') === b.replace(/<strong>[^<]*<\/strong>/, '').replace(/value="[^"]*"/g, '');
  assert.ok(igual(conCuenta.replace(t.email, 'x'), sinCuenta.replace('nadie@nada.com', 'x')));
  await esperarAvisos('clave_restablecer');
  await unPoco();
  assert.equal(avisosDe('clave_restablecer').length, 1, 'solo el de la cuenta que existe');
});

test('un link nuevo anula el anterior, uno vencido no sirve y hay un tope de pedidos por hora', async () => {
  const t = await tienda({ conSesion: false });
  const urlBase = 'https://panel.ejemplo.com';
  const avisos = [];
  const avisar = async (evento, datos) => (avisos.push(datos), true);
  const ahora = new Date('2026-12-01T12:00:00Z');

  await pedirRestablecer(db, { email: t.email, urlBase, avisar, ahora });
  await pedirRestablecer(db, { email: t.email, urlBase, avisar, ahora: new Date(ahora.getTime() + 60_000) });
  const [primero, segundo] = avisos.map(tokenDe);
  assert.equal(await leerRestablecer(db, primero, new Date(ahora.getTime() + 120_000)), null, 'el primero ya no sirve');
  assert.ok(await leerRestablecer(db, segundo, new Date(ahora.getTime() + 120_000)));

  // Vence a la hora.
  assert.ok(await leerRestablecer(db, segundo, new Date(ahora.getTime() + 60_000 + 59 * 60_000)));
  assert.equal(await leerRestablecer(db, segundo, new Date(ahora.getTime() + 60_000 + 61 * 60_000)), null);
  assert.deepEqual(await restablecerClave(db, segundo, { nueva: 'clave-nueva-1', repetida: 'clave-nueva-1' }, new Date(ahora.getTime() + 3 * 3_600_000)), { error: 'vencido' });

  // Tope: el tercero sale, el cuarto no.
  await pedirRestablecer(db, { email: t.email, urlBase, avisar, ahora: new Date(ahora.getTime() + 120_000) });
  assert.equal(avisos.length, MAX_PEDIDOS_POR_HORA);
  const rechazado = await pedirRestablecer(db, { email: t.email, urlBase, avisar, ahora: new Date(ahora.getTime() + 180_000) });
  assert.deepEqual(rechazado, { enviado: false });
  assert.equal(avisos.length, MAX_PEDIDOS_POR_HORA);
  // Pasada la hora, se puede de nuevo.
  await pedirRestablecer(db, { email: t.email, urlBase, avisar, ahora: new Date(ahora.getTime() + 2 * 3_600_000) });
  assert.equal(avisos.length, MAX_PEDIDOS_POR_HORA + 1);
});

test('un link que no existe o está mal armado no sirve', async () => {
  const nav = crearNavegador(base());
  for (const token of ['abc', 'a'.repeat(43), '..%2F..%2Fetc', 'x'.repeat(300)]) {
    assert.equal((await nav.pedir(`/admin/restablecer/${token}`)).status, 410, token.slice(0, 20));
  }
  assert.equal(await leerRestablecer(db, null), null);
  assert.equal(await leerRestablecer(db, 12345), null);
});

test('cambiar la clave con el link cierra las sesiones que ya estaban abiertas', async () => {
  const t = await tienda();
  assert.equal((await t.nav.pedir('/admin/inicio')).status, 200, 'estaba adentro');
  const otra = tienda({ conSesion: true });
  await olvide(crearNavegador(base()), t.email);
  const token = tokenDe((await esperarAvisos('clave_restablecer'))[0]);
  await crearNavegador(base()).enviar(`/admin/restablecer/${token}`, { claveNueva: 'clave-nueva-1', claveRepetida: 'clave-nueva-1' }, { desde: `/admin/restablecer/${token}` });
  const despues = await t.nav.pedir('/admin/inicio');
  assert.equal(despues.status, 302);
  assert.equal(despues.headers.get('location'), '/admin/ingresar', 'la sesión vieja ya no sirve');
  assert.equal((await (await otra).nav.pedir('/admin/inicio')).status, 200, 'la de otra tienda no se toca');
});

test('un n8n caído no rompe la pantalla de "olvidé mi clave"', async () => {
  const t = await tienda({ conSesion: false });
  n8n.fallar = true;
  const respuesta = await olvide(crearNavegador(base()), t.email);
  assert.equal(respuesta.status, 200);
  assert.match(await respuesta.text(), /Si <strong>/);
});
