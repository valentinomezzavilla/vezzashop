// Fotos en lote: se suben juntas, esperan como borradores y cada una se publica cuando se le completan los datos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { nombreDesdeArchivo, idDesdeNombre, MAX_POR_ENVIO } from '../src/fotos-en-lote.js';
import { crearNavegador, PNG, otraFoto } from './ayudantes.js';

let servidor;
let puerto;
let db;
let dirSubidas;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

async function tiendaConPanel(slug) {
  const { tienda, clave } = await crearTienda(db, { nombre: slug, email: `${slug}@ejemplo.com` });
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: tienda.id };
}

const foto = (n, nombre) => ({ contenido: n === 0 ? PNG : otraFoto(n), nombre });
const subir = (nav, fotos) => nav.enviarArchivos('/admin/fotos-en-lote', { fotos }, { desde: '/admin/fotos-en-lote' });
const borradores = (tiendaId) => db.prepare('SELECT id, archivo, nombre_archivo AS nombre FROM fotos_en_lote WHERE tienda_id = ? ORDER BY id').all(tiendaId);
const archivosDe = (tiendaId) => {
  const dir = path.join(dirSubidas, String(tiendaId));
  return existsSync(dir) ? readdirSync(dir) : [];
};

test('el nombre del archivo se vuelve una sugerencia de nombre y de ID', () => {
  assert.equal(nombreDesdeArchivo('remera-azul_01.JPG'), 'Remera azul 01');
  assert.equal(nombreDesdeArchivo('C:\\fotos\\IMG_2034.png'.replaceAll('\\', '/')), 'IMG 2034');
  assert.equal(nombreDesdeArchivo('.jpg'), '');
  assert.equal(idDesdeNombre('Remera azul 01'), 'REMERA-AZUL-01');
  assert.equal(idDesdeNombre('Campera Año Nuevo'), 'CAMPERA-ANO-NUEVO');
});

test('las fotos subidas quedan en una lista con el nombre sugerido y no son productos todavía', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-lista');
  const r = await subir(nav, [foto(0, 'remera-azul.png'), foto(1, 'buzo_negro.png')]);
  assert.equal(r.status, 302);
  assert.equal((await borradores(tiendaId)).length, 2);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM productos WHERE tienda_id = ?').get(tiendaId)).n, 0);

  const html = await (await nav.pedir('/admin/fotos-en-lote')).text();
  assert.match(html, /2 fotos por completar/);
  assert.match(html, /value="Remera azul"/);
  assert.match(html, /value="REMERA-AZUL"/);
  assert.match(html, /value="Buzo negro"/);
});

test('completar una foto la publica como producto con esa foto y la saca de la lista', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-publica');
  await subir(nav, [foto(0, 'remera-azul.png'), foto(1, 'buzo-negro.png')]);
  const [primera] = await borradores(tiendaId);

  const r = await nav.enviar(
    `/admin/fotos-en-lote/${primera.id}`,
    { nombre: 'Remera azul', idProducto: 'REM-AZ', precio: '12.500', stock: '4', accion: 'publicar' },
    { desde: '/admin/fotos-en-lote' },
  );
  assert.equal(r.status, 302);

  const producto = await db.prepare('SELECT id, nombre, visible FROM productos WHERE tienda_id = ?').get(tiendaId);
  assert.equal(producto.nombre, 'Remera azul');
  assert.equal(producto.visible, 1);
  const variante = await db.prepare('SELECT id_producto AS id, precio_centavos AS precio, stock FROM variantes WHERE producto_id = ?').get(producto.id);
  assert.deepEqual({ ...variante }, { id: 'REM-AZ', precio: 1250000, stock: 4 });
  const fotos = await db.prepare('SELECT archivo FROM producto_fotos WHERE producto_id = ?').all(producto.id);
  assert.deepEqual(fotos.map((f) => f.archivo), [primera.archivo]);
  assert.ok(existsSync(path.join(dirSubidas, String(tiendaId), primera.archivo)), 'el archivo de la foto sigue en disco');

  const restantes = await borradores(tiendaId);
  assert.equal(restantes.length, 1);
  assert.notEqual(restantes[0].id, primera.id);
  assert.match(await (await nav.pedir('/admin/fotos-en-lote')).text(), /1 foto por completar/);
});

test('"Guardar oculto" crea el producto sin mostrarlo en la tienda', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-oculto');
  await subir(nav, [foto(2, 'gorra.png')]);
  const [b] = await borradores(tiendaId);
  await nav.enviar(`/admin/fotos-en-lote/${b.id}`, { nombre: 'Gorra', idProducto: 'GORRA', precio: '5000', stock: '1', accion: 'oculto' }, { desde: '/admin/fotos-en-lote' });
  assert.equal((await db.prepare('SELECT visible FROM productos WHERE tienda_id = ?').get(tiendaId)).visible, 0);
});

test('si faltan datos no se guarda nada, la foto sigue esperando y la fila conserva lo escrito', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-errores');
  await subir(nav, [foto(3, 'campera.png')]);
  const [b] = await borradores(tiendaId);
  const r = await nav.enviar(`/admin/fotos-en-lote/${b.id}`, { nombre: 'Campera de abrigo', idProducto: 'CAMP', precio: '', stock: '2', accion: 'publicar' }, { desde: '/admin/fotos-en-lote' });
  assert.equal(r.status, 400);
  const html = await r.text();
  assert.match(html, /Falta el precio/);
  assert.match(html, /value="Campera de abrigo"/);
  assert.equal((await borradores(tiendaId)).length, 1);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM productos WHERE tienda_id = ?').get(tiendaId)).n, 0);
});

test('el nombre y el ID de otro producto de la tienda se rechazan', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-repetidos');
  await subir(nav, [foto(4, 'a.png'), foto(5, 'b.png')]);
  const [a, b] = await borradores(tiendaId);
  await nav.enviar(`/admin/fotos-en-lote/${a.id}`, { nombre: 'Zapatilla', idProducto: 'ZAP', precio: '100', stock: '1', accion: 'publicar' }, { desde: '/admin/fotos-en-lote' });
  const r = await nav.enviar(`/admin/fotos-en-lote/${b.id}`, { nombre: 'Zapatilla', idProducto: 'ZAP', precio: '100', stock: '1', accion: 'publicar' }, { desde: '/admin/fotos-en-lote' });
  assert.equal(r.status, 400);
  const html = await r.text();
  assert.match(html, /Ya tenés otro producto con este nombre/);
  assert.match(html, /ya lo usa otro producto/);
});

test('descartar una foto borra el borrador y sus archivos', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-descarta');
  await subir(nav, [foto(6, 'x.png')]);
  const [b] = await borradores(tiendaId);
  assert.equal(archivosDe(tiendaId).length, 3); // grande y dos miniaturas
  assert.equal((await nav.enviar(`/admin/fotos-en-lote/${b.id}/descartar`, {}, { desde: '/admin/fotos-en-lote' })).status, 302);
  assert.equal((await borradores(tiendaId)).length, 0);
  assert.deepEqual(archivosDe(tiendaId), []);
});

test('una foto repetida no se duplica, y si una no es imagen no se sube ninguna', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-repetida');
  await subir(nav, [foto(7, 'a.png')]);
  await subir(nav, [foto(7, 'a-otra-vez.png'), foto(8, 'b.png')]);
  assert.equal((await borradores(tiendaId)).length, 2);

  const antes = archivosDe(tiendaId).length;
  await subir(nav, [foto(9, 'c.png'), { contenido: Buffer.from('no soy una foto'), nombre: 'texto.png' }]);
  assert.equal((await borradores(tiendaId)).length, 2);
  assert.equal(archivosDe(tiendaId).length, antes);
});

test('con el encabezado X-Lote responde JSON con lo que se subió', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-json');
  const formulario = new FormData();
  formulario.set('_csrf', await nav.csrfDe('/admin/fotos-en-lote'));
  formulario.append('fotos', new Blob([otraFoto(11)]), 'a.png');
  formulario.append('fotos', new Blob([otraFoto(12)]), 'b.png');
  const r = await nav.pedir('/admin/fotos-en-lote', { method: 'POST', body: formulario, headers: { 'x-lote': '1' } });
  assert.equal(r.status, 200);
  const cuerpo = await r.json();
  assert.equal(cuerpo.agregadas, 2);
  assert.equal(cuerpo.tipo, 'ok');
  assert.equal((await borradores(tiendaId)).length, 2);
});

test('no se pueden mandar más fotos que el máximo por envío', async () => {
  const { nav, tiendaId } = await tiendaConPanel('lote-maximo');
  const muchas = Array.from({ length: MAX_POR_ENVIO + 1 }, (_, n) => foto(20 + n, `f${n}.png`));
  await subir(nav, muchas);
  assert.equal((await borradores(tiendaId)).length, 0);
});

test('cada tienda ve y toca solo sus fotos', async () => {
  const a = await tiendaConPanel('lote-a');
  const b = await tiendaConPanel('lote-b');
  await subir(a.nav, [foto(30, 'solo-de-a.png')]);
  const [borrador] = await borradores(a.tiendaId);
  assert.doesNotMatch(await (await b.nav.pedir('/admin/fotos-en-lote')).text(), /Solo de a/);
  await b.nav.enviar(`/admin/fotos-en-lote/${borrador.id}`, { nombre: 'Robada', idProducto: 'R', precio: '1', stock: '1', accion: 'publicar' }, { desde: '/admin/fotos-en-lote' });
  await b.nav.enviar(`/admin/fotos-en-lote/${borrador.id}/descartar`, {}, { desde: '/admin/fotos-en-lote' });
  assert.equal((await borradores(a.tiendaId)).length, 1);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM productos WHERE tienda_id IN (?, ?)').get(a.tiendaId, b.tiendaId)).n, 0);
});
