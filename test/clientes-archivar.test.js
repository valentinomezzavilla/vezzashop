import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearSuperadmin, listarClientes, resumenPlataforma, eliminarCliente, TABLAS_DE_UNA_TIENDA } from '../src/plataforma.js';
import { crearNavegador } from './ayudantes.js';

let servidor;
let puerto;
let db;
let dirSubidas;
let admin;
let n = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
  const { clave } = await crearSuperadmin(db, { email: 'super@vezza.dev' });
  admin = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await admin.enviar('/plataforma/ingresar', { email: 'super@vezza.dev', clave }, { desde: '/plataforma/ingresar' })).status, 302);
});

after(() => {
  servidor.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

const cliente = async (nombre) => (await crearTienda(db, { nombre: `${nombre} ${(n += 1)}`, email: `c${n}@cliente.com` })).tienda;
const nombres = async (filtro) => (await listarClientes(db, { filtro })).clientes.map((c) => c.id);
const verEn = (id, ruta) => admin.enviar(`/plataforma/clientes/${id}/${ruta}`, {}, { desde: `/plataforma/clientes/${id}` });

test('archivar saca al cliente de la lista, de los filtros y de los números, y restaurar lo devuelve', async () => {
  const a = await cliente('Prueba');
  const antes = await resumenPlataforma(db);
  assert.ok((await nombres('todos')).includes(a.id));

  assert.equal((await verEn(a.id, 'archivar')).status, 302);
  assert.ok(!(await nombres('todos')).includes(a.id));
  assert.ok(!(await nombres('activos')).includes(a.id));
  assert.ok((await nombres('archivados')).includes(a.id));
  assert.equal((await resumenPlataforma(db)).clientes, antes.clientes - 1);
  assert.equal((await listarClientes(db)).cuentas.archivados >= 1, true);

  // La ficha sigue abierta (para restaurar) y lo dice; la pestaña "Archivados" lo muestra
  const ficha = await (await admin.pedir(`/plataforma/clientes/${a.id}`)).text();
  assert.match(ficha, /Este cliente está archivado/);
  assert.match(await (await admin.pedir('/plataforma/clientes?filtro=archivados')).text(), new RegExp(a.slug));
  assert.doesNotMatch(await (await admin.pedir('/plataforma/clientes')).text(), new RegExp(`/plataforma/clientes/${a.id}"`));

  assert.equal((await verEn(a.id, 'restaurar')).status, 302);
  assert.ok((await nombres('todos')).includes(a.id));
  assert.equal((await resumenPlataforma(db)).clientes, antes.clientes);
});

test('archivar varios a la vez desde la lista; sin elegir ninguno avisa y no toca nada', async () => {
  const [a, b, c] = [await cliente('Lote'), await cliente('Lote'), await cliente('Lote')];
  const respuesta = await admin.enviar('/plataforma/clientes/archivar', [['ids', String(a.id)], ['ids', String(b.id)], ['ids', 'no-es-un-id']], { desde: '/plataforma/clientes' });
  assert.equal(respuesta.status, 302);
  const visibles = await nombres('todos');
  assert.ok(!visibles.includes(a.id) && !visibles.includes(b.id) && visibles.includes(c.id));

  const vacio = await admin.enviar('/plataforma/clientes/archivar', {}, { desde: '/plataforma/clientes' });
  assert.equal(vacio.status, 302);
  assert.match(await (await admin.pedir('/plataforma/clientes')).text(), /Marcá al menos un cliente/);
  assert.ok((await nombres('todos')).includes(c.id));
});

// Todas las tablas que tienen una columna tienda_id: si una migración nueva suma una y no entra en eliminarCliente, este test lo avisa.
const tablasConTienda = async () =>
  (await db.prepare("SELECT table_name AS t FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'tienda_id' ORDER BY 1").all()).map((f) => f.t);

test('eliminar borra al cliente con todo lo suyo (cualquier tabla con tienda_id), sus imágenes, y no toca a los demás', async () => {
  const { tienda: borrar } = await crearTienda(db, { nombre: 'Borrar Todo', email: 'borrar@cliente.com' });
  const otra = await cliente('Intacta');
  const sembrar = async (id) => {
    const producto = (await db.prepare("INSERT INTO productos (tienda_id, nombre, slug, descripcion) VALUES (?, 'P', 'p', '') RETURNING id").get(id)).id;
    await db.prepare("INSERT INTO variantes (tienda_id, producto_id, id_producto, precio_centavos, stock) VALUES (?, ?, 'S-1', 1000, 1)").run(id, producto);
    await db.prepare("INSERT INTO pagos_plataforma (tienda_id, monto_centavos, meses, vence_despues) VALUES (?, 1000, 1, '2030-01-01')").run(id);
    await db.prepare("INSERT INTO suscripciones (tienda_id, plan_id, estado, email_pagador) VALUES (?, (SELECT min(id) FROM planes), 'cancelada', 'x@x.com')").run(id);
    await db.prepare("INSERT INTO tienda_enlaces_anteriores (tienda_id, slug) VALUES (?, ?)").run(id, `viejo-${id}`);
  };
  await sembrar(borrar.id);
  await sembrar(otra.id);
  const cobro = (await db.prepare("SELECT id FROM suscripciones WHERE tienda_id = ?").get(borrar.id)).id;
  await db.prepare("INSERT INTO suscripcion_cobros (suscripcion_id, mp_cobro_id) VALUES (?, 'cobro-borrar')").run(cobro);
  mkdirSync(path.join(dirSubidas, String(borrar.id)), { recursive: true });
  writeFileSync(path.join(dirSubidas, String(borrar.id), 'foto.webp'), 'x');
  mkdirSync(path.join(dirSubidas, String(otra.id)), { recursive: true });
  writeFileSync(path.join(dirSubidas, String(otra.id), 'foto.webp'), 'x');

  // Sin escribir el link (o con otro): no se borra nada
  for (const confirmacion of ['', 'otro-link']) {
    const r = await admin.enviar(`/plataforma/clientes/${borrar.id}/eliminar`, { confirmacion }, { desde: `/plataforma/clientes/${borrar.id}` });
    assert.equal(r.status, 302);
    assert.ok(await db.prepare('SELECT 1 FROM tiendas WHERE id = ?').get(borrar.id));
  }
  assert.match(await (await admin.pedir(`/plataforma/clientes/${borrar.id}`)).text(), /escribí el link de la tienda/);

  const r = await admin.enviar(`/plataforma/clientes/${borrar.id}/eliminar`, { confirmacion: borrar.slug.toUpperCase() }, { desde: `/plataforma/clientes/${borrar.id}` });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/plataforma/clientes');
  assert.equal(await db.prepare('SELECT 1 FROM tiendas WHERE id = ?').get(borrar.id), undefined);
  assert.equal((await admin.pedir(`/plataforma/clientes/${borrar.id}`)).status, 404);

  for (const tabla of await tablasConTienda()) {
    const { n: quedan } = await db.prepare(`SELECT count(*) AS n FROM ${tabla} WHERE tienda_id = ?`).get(borrar.id);
    assert.equal(Number(quedan), 0, `quedaron filas de ${tabla}`);
  }
  assert.equal(Number((await db.prepare('SELECT count(*) AS n FROM suscripcion_cobros WHERE mp_cobro_id = ?').get('cobro-borrar')).n), 0);
  assert.equal(existsSync(path.join(dirSubidas, String(borrar.id))), false, 'borra sus imágenes');

  // La otra tienda sigue completa
  assert.ok(await db.prepare('SELECT 1 FROM tiendas WHERE id = ?').get(otra.id));
  for (const tabla of ['productos', 'variantes', 'pagos_plataforma', 'suscripciones', 'tienda_enlaces_anteriores', 'usuarios']) {
    assert.equal(Number((await db.prepare(`SELECT count(*) AS n FROM ${tabla} WHERE tienda_id = ?`).get(otra.id)).n), 1, `${tabla} de la otra tienda`);
  }
  assert.ok(existsSync(path.join(dirSubidas, String(otra.id))));

  // El link queda libre para otra tienda
  assert.ok((await crearTienda(db, { nombre: 'Borrar Todo', email: 'borrar2@cliente.com' })).tienda.id);
});

test('no se puede eliminar un cliente con una suscripción viva en Mercado Pago', async () => {
  const a = await cliente('Suscripta');
  await db.prepare("INSERT INTO suscripciones (tienda_id, plan_id, estado, email_pagador, mp_id) VALUES (?, (SELECT min(id) FROM planes), 'autorizada', 'x@x.com', 'mp-1')").run(a.id);
  const r = await admin.enviar(`/plataforma/clientes/${a.id}/eliminar`, { confirmacion: a.slug }, { desde: `/plataforma/clientes/${a.id}` });
  assert.equal(r.status, 302);
  assert.ok(await db.prepare('SELECT 1 FROM tiendas WHERE id = ?').get(a.id));
  assert.match(await (await admin.pedir('/plataforma/clientes')).text() + (await (await admin.pedir(`/plataforma/clientes/${a.id}`)).text()), /suscripción activa/);
});

test('archivar y eliminar piden ser superadministrador', async () => {
  const a = await cliente('Protegida');
  const anonimo = crearNavegador(`http://127.0.0.1:${puerto}`);
  for (const ruta of ['archivar', 'restaurar', 'eliminar']) {
    const r = await anonimo.pedir(`/plataforma/clientes/${a.id}/${ruta}`, { method: 'POST' });
    assert.ok([302, 401, 403].includes(r.status), `${ruta}: ${r.status}`);
  }
  assert.ok(await db.prepare('SELECT 1 FROM tiendas WHERE id = ?').get(a.id));
  assert.equal((await eliminarCliente(db, a.id, { confirmacion: 'mal' })).error?.includes(a.slug), true);
});

test('eliminarCliente conoce todas las tablas con tienda_id (si una migración nueva suma una, hay que agregarla)', async () => {
  // variantes y producto_fotos se borran con sus productos (ON DELETE CASCADE)
  const conocidas = new Set([...TABLAS_DE_UNA_TIENDA, 'variantes', 'producto_fotos']);
  const faltan = (await tablasConTienda()).filter((t) => !conocidas.has(t));
  assert.deepEqual(faltan, []);
});
