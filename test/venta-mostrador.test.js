// Punto de venta: ventas en el local (venta-mostrador.js, /admin/venta).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { ErrorDeStock, leerPedido, listarPedidos } from '../src/pedidos.js';
import { buscarParaVender, registrarVenta, resumenDeHoy } from '../src/venta-mostrador.js';
import { crearNavegador, pedirConHost } from './ayudantes.js';

let servidor;
let puerto;
let db;
let dirSubidas;
let n8n; // un n8n de mentira: guarda los avisos que le llegan
const avisos = [];

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = await abrirBase(':memory:');
  n8n = http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => { avisos.push(JSON.parse(cuerpo)); res.end('ok'); });
  }).listen(0);
  await once(n8n, 'listening');
  const config = {
    produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas,
    n8n: { url: `http://127.0.0.1:${n8n.address().port}/aviso` },
  };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor.close();
  n8n.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

async function tienda(slug) {
  const { tienda: creada, clave } = await crearTienda(db, { nombre: slug, email: `${slug}@ejemplo.com` });
  const { productos } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Stock'],
    ['TAZA', 'Taza', 1500, 10],
    ['PLATO', 'Plato', 2500, 1],
    ['VACIO', 'Vaso', 800, 0],
  ]);
  await aplicarImportacion(db, creada.id, productos);
  // Un producto oculto de la tienda online igual se vende en el local.
  await db.prepare("UPDATE productos SET visible = 0 WHERE tienda_id = ? AND nombre = 'Plato'").run(creada.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id };
}

const stock = async (tiendaId, id) => (await db.prepare('SELECT stock FROM variantes WHERE tienda_id = ? AND id_producto = ?').get(tiendaId, id)).stock;

test('una venta en el local descuenta el stock, nace entregada y se puede anular', async () => {
  const { tiendaId } = await tienda('vm-basica');
  const { pedido } = await registrarVenta(db, tiendaId, [{ idProducto: 'TAZA', cantidad: 2 }, { idProducto: 'PLATO', cantidad: 1 }], { pago: 'tarjeta', descuento: '10' });
  const venta = await leerPedido(db, tiendaId, pedido.id);
  assert.equal(venta.origen, 'mostrador');
  assert.equal(venta.estado, 'entregado');
  assert.equal(venta.pago, 'tarjeta');
  assert.equal(venta.subtotal, 550_000);
  assert.equal(venta.total, 495_000); // 10% de descuento
  assert.equal(venta.cliente.nombre, 'Consumidor final');
  assert.equal(await stock(tiendaId, 'TAZA'), 8);
  assert.equal(await stock(tiendaId, 'PLATO'), 0);
  assert.equal((await listarPedidos(db, tiendaId, { filtro: 'mostrador' })).length, 1);

  const resumen = await resumenDeHoy(db, tiendaId);
  assert.equal(resumen.ventas, 1);
  assert.equal(resumen.total, 495_000);

  const { cancelarPedido } = await import('../src/pedidos.js');
  assert.equal(await cancelarPedido(db, tiendaId, pedido.id), true);
  assert.equal(await stock(tiendaId, 'TAZA'), 10);
  assert.equal((await resumenDeHoy(db, tiendaId)).ventas, 0);
});

test('no vende más del stock ni deja datos inválidos', async () => {
  const { tiendaId } = await tienda('vm-limites');
  await assert.rejects(registrarVenta(db, tiendaId, [{ idProducto: 'PLATO', cantidad: 2 }], { pago: 'efectivo' }), ErrorDeStock);
  await assert.rejects(registrarVenta(db, tiendaId, [{ idProducto: 'VACIO', cantidad: 1 }], { pago: 'efectivo' }), ErrorDeStock);
  assert.equal(await stock(tiendaId, 'PLATO'), 1);
  assert.ok((await registrarVenta(db, tiendaId, [{ idProducto: 'TAZA', cantidad: 1 }], { pago: 'cheque' })).errores.pago);
  assert.ok((await registrarVenta(db, tiendaId, [{ idProducto: 'TAZA', cantidad: 1 }], { pago: 'efectivo', descuento: '150' })).errores.descuento);
  assert.ok((await registrarVenta(db, tiendaId, [], { pago: 'efectivo' })).errores.items);
});

test('la búsqueda encuentra por nombre y por ID (incluso productos ocultos) y pone primero el ID exacto', async () => {
  const { tiendaId } = await tienda('vm-buscar');
  assert.deepEqual((await buscarParaVender(db, tiendaId, 'plat')).map((v) => v.idProducto), ['PLATO']);
  assert.deepEqual((await buscarParaVender(db, tiendaId, 'taza')).map((v) => v.idProducto), ['TAZA']);
  assert.equal((await buscarParaVender(db, tiendaId, '')).length, 3);
  assert.equal((await buscarParaVender(db, tiendaId, '%')).length, 0); // el comodín se toma como texto
});

test('la caja funciona desde el panel: página, búsqueda, venta y las ventas de una tienda no se ven en otra', async () => {
  const { nav, tiendaId } = await tienda('vm-panel');
  const otra = await tienda('vm-otra');
  const pagina = await (await nav.pedir('/admin/venta')).text();
  assert.match(pagina, /Punto de venta/);

  const buscados = await (await nav.pedir('/admin/venta/buscar?q=taza')).json();
  assert.equal(buscados.resultados[0].idProducto, 'TAZA');
  assert.equal(buscados.resultados[0].precioFinal, 150_000);

  const csrf = await nav.csrfDe('/admin/venta');
  const enviar = (cuerpo) => nav.pedir('/admin/venta', { method: 'POST', body: new URLSearchParams(cuerpo) });
  assert.equal((await enviar([['pago', 'efectivo'], ['id', 'TAZA'], ['cantidad', '1']])).status, 403); // sin CSRF
  const ok = await enviar([['_csrf', csrf], ['pago', 'efectivo'], ['id', 'TAZA'], ['cantidad', '3'], ['cliente', 'Marta']]);
  assert.equal(ok.status, 200);
  const venta = await ok.json();
  assert.equal(venta.numero, 1);
  assert.equal(await stock(tiendaId, 'TAZA'), 7);

  const sinStock = await enviar([['_csrf', csrf], ['pago', 'efectivo'], ['id', 'PLATO'], ['cantidad', '5']]);
  assert.equal(sinStock.status, 409);
  assert.match((await sinStock.json()).error, /quedan 1/);

  assert.match(await (await nav.pedir(`/admin/venta?ultima=${venta.id}`)).text(), /Venta #1 registrada/);
  assert.equal((await otra.nav.pedir(`/admin/venta?ultima=${venta.id}`)).status, 200);
  assert.doesNotMatch(await (await otra.nav.pedir(`/admin/venta?ultima=${venta.id}`)).text(), /Venta #1 registrada/);
});

test('con email, la venta manda el comprobante; sin email no manda nada; un email inválido no registra la venta', async () => {
  const { nav, tiendaId } = await tienda('vm-mail');
  const csrf = await nav.csrfDe('/admin/venta');
  const enviar = (extra) => nav.pedir('/admin/venta', { method: 'POST', body: new URLSearchParams([['_csrf', csrf], ['pago', 'efectivo'], ['id', 'TAZA'], ['cantidad', '2'], ...extra]) });
  avisos.length = 0;

  const malo = await enviar([['email', 'esto-no-es-un-mail']]);
  assert.equal(malo.status, 422);
  assert.match((await malo.json()).error, /email/);
  assert.equal(await stock(tiendaId, 'TAZA'), 10);

  assert.equal((await enviar([])).status, 200);
  assert.equal(avisos.length, 0);

  const ok = await (await enviar([['email', 'marta@ejemplo.com']])).json();
  assert.equal((await leerPedido(db, tiendaId, ok.id)).cliente.email, 'marta@ejemplo.com');
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].evento, 'pedido_actualizado');
  assert.equal(avisos[0].email, 'marta@ejemplo.com');
  assert.equal(avisos[0].titulo, `Gracias por tu compra #${ok.numero}`);
  assert.match(avisos[0].pedido.url, /\/pedido\/[\w-]+$/);
  assert.match(await (await nav.pedir(`/admin/venta?ultima=${ok.id}`)).text(), /Le mandamos el comprobante a marta@ejemplo\.com/);
  // El botón del mail lleva a la página del pedido en la tienda, que muestra lo comprado.
  const pagina = await pedirConHost(puerto, 'vm-mail.localhost', new URL(avisos[0].pedido.url).pathname);
  assert.equal(pagina.status, 200);
  assert.match(pagina.cuerpo, /Taza/);
});
