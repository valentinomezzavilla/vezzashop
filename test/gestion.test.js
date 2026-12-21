// Gestión de la tienda desde el panel: productos de a uno, fotos, categorías, cuenta e inicio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda, autenticar } from '../src/tiendas.js';
import { validarProducto, guardarProducto, leerProducto, precioParaEditar } from '../src/productos.js';
import { crearCategoria } from '../src/categorias.js';
import { crearNavegador, pedirConHost, crearTiendaVacia, PNG, otraFoto } from './ayudantes.js';
import { huellaDe } from '../src/imagenes.js';
import { crearPedido } from '../src/pedidos.js';

const DATOS_PEDIDO = {
  cliente: { nombre: 'Cliente de Prueba', telefono: '3511234567', email: '' },
  entrega: { tipo: 'retiro', nombre: 'Retiro en el local', descripcion: '', costo: 0, gratisDesde: null },
  direccion: { calle: '', piso: '', ciudad: '', provincia: '', cp: '', referencias: '' },
  pago: { clave: 'efectivo', descuento: 0 },
  notas: '',
};

let servidor;
let puerto;
let db;
let dirSubidas;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = (await abrirBase(':memory:'));
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

const vidriera = (slug, ruta = '/') => pedirConHost(puerto, `${slug}.localhost`, ruta);

async function tiendaConPanel(slug) {
  const { tienda, clave } = await crearTienda(db, { nombre: slug, email: `${slug}@ejemplo.com` });
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: tienda.id, clave };
}

// Arma el formulario del editor de producto como lo manda el navegador: listas paralelas por variante.
function formularioProducto({ nombre, descripcion = '', atributos = [], variantes, visible = true, destacado = false, categorias = [] }) {
  const pares = [['nombre', nombre], ['descripcion', descripcion], ['marca', '']];
  if (visible) pares.push(['visible', '1']);
  if (destacado) pares.push(['destacado', '1']);
  for (const id of categorias) pares.push(['categorias', String(id)]);
  for (let n = 0; n < 3; n++) pares.push([`atributo${n + 1}`, atributos[n] ?? '']);
  for (const v of variantes) {
    pares.push(['varianteId', String(v.id ?? '')]);
    for (let n = 0; n < 3; n++) pares.push([`valor${n + 1}`, v.valores?.[n] ?? '']);
    pares.push(['idProducto', v.idProducto], ['precio', v.precio ?? ''], ['precioPromocional', v.oferta ?? ''], ['stock', v.stock ?? '0']);
  }
  return Object.fromEntries(Map.groupBy(pares, ([k]) => k).entries().map(([k, lista]) => [k, lista.length === 1 ? lista[0][1] : lista.map(([, v]) => v)]));
}
const comoPares = (campos) => Object.entries(campos).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]]));

const REMERA = {
  nombre: 'Remera Básica',
  atributos: ['Talle'],
  variantes: [
    { idProducto: 'REM-S', valores: ['S'], precio: '12.500', stock: '4' },
    { idProducto: 'REM-M', valores: ['M'], precio: '12500', oferta: '9.900,50', stock: '0' },
  ],
};

// ---------- Validación y guardado ----------

test('validarProducto acepta un producto con variantes y convierte precios y stock', async () => {
  const db = (await abrirBase(':memory:'));
  const tiendaId = (await crearTiendaVacia(db, 'a'));
  const { datos, errores } = (await validarProducto(db, tiendaId, null, formularioProducto(REMERA)));
  assert.deepEqual(errores, {});
  assert.equal(datos.slug, 'remera-basica');
  assert.deepEqual(
    datos.variantes.map((v) => [v.idProducto, v.valores, v.precio, v.precioPromocional, v.stock]),
    [['REM-S', ['S'], 1250000, null, 4], ['REM-M', ['M'], 1250000, 990050, 0]],
  );
});

test('validarProducto marca cada problema en su fila', async () => {
  const db = (await abrirBase(':memory:'));
  const tiendaId = (await crearTiendaVacia(db, 'a'));
  const { errores } = (await validarProducto(db, tiendaId, null, formularioProducto({
    nombre: 'Buzo',
    atributos: ['Talle'],
    variantes: [
      { idProducto: 'B-1', valores: ['M'], precio: '100' },
      { idProducto: 'b-1', valores: ['m'], precio: '100', oferta: '200' },
      { idProducto: 'B-3', valores: [''], precio: 'gratis' },
      { idProducto: '', valores: [''], precio: '', stock: '0' }, // vacía: se ignora
    ],
  })));
  assert.deepEqual(errores.filas[0], undefined);
  assert.match(errores.filas[1].join(' | '), /ID "b-1" está repetido/);
  assert.match(errores.filas[1].join(' | '), /oferta tiene que ser menor/);
  assert.match(errores.filas[1].join(' | '), /M está repetida/i);
  assert.match(errores.filas[2].join(' | '), /Precio inválido/);
  assert.match(errores.filas[2].join(' | '), /Falta talle/);
  assert.equal(errores.filas[3], undefined);
});

test('validarProducto pide atributos para tener varias variantes y no deja repetir nombres ni ID de otro producto', async () => {
  const db = (await abrirBase(':memory:'));
  const tiendaId = (await crearTiendaVacia(db, 'a'));
  (await guardarProducto(db, tiendaId, null, (await validarProducto(db, tiendaId, null, formularioProducto(REMERA))).datos));

  const { errores } = (await validarProducto(db, tiendaId, null, formularioProducto({
    nombre: 'remera  BÁSICA',
    variantes: [{ idProducto: 'REM-S', precio: '1' }, { idProducto: 'OTRO', precio: '1' }],
  })));
  assert.match(errores.nombre, /otro producto con este nombre/);
  assert.match(errores.variantes, /qué cambia entre ellas/);
  assert.match(errores.filas[0][0], /ya lo usa otro producto/);
});

test('guardarProducto actualiza, borra variantes quitadas y permite intercambiar ID', async () => {
  const db = (await abrirBase(':memory:'));
  const tiendaId = (await crearTiendaVacia(db, 'a'));
  const id = (await guardarProducto(db, tiendaId, null, (await validarProducto(db, tiendaId, null, formularioProducto(REMERA))).datos));
  const [s, m] = (await leerProducto(db, tiendaId, id)).variantes;

  const edicion = formularioProducto({
    ...REMERA,
    variantes: [
      { id: s.id, idProducto: 'REM-M', valores: ['S'], precio: '13000', stock: '2' },
      { id: m.id, idProducto: 'REM-S', valores: ['M'], precio: '13000', stock: '1' },
      { idProducto: 'REM-L', valores: ['L'], precio: '13000', stock: '5' },
    ],
  });
  const { datos, errores } = (await validarProducto(db, tiendaId, id, edicion));
  assert.deepEqual(errores, {});
  (await guardarProducto(db, tiendaId, id, datos));
  assert.deepEqual((await leerProducto(db, tiendaId, id)).variantes.map((v) => [v.idProducto, v.valores[0], v.precio, v.stock]), [
    ['REM-M', 'S', 1300000, 2], ['REM-S', 'M', 1300000, 1], ['REM-L', 'L', 1300000, 5],
  ]);

  const quitando = formularioProducto({ ...REMERA, variantes: [{ id: s.id, idProducto: 'REM-M', valores: ['S'], precio: '13000' }] });
  (await guardarProducto(db, tiendaId, id, (await validarProducto(db, tiendaId, id, quitando)).datos));
  assert.equal((await leerProducto(db, tiendaId, id)).variantes.length, 1);
});

test('precioParaEditar devuelve un texto que se puede volver a cargar', async () => {
  assert.equal(precioParaEditar(1250000), '12.500');
  assert.equal(precioParaEditar(1250050), '12.500,50');
  assert.equal(precioParaEditar(null), '');
});

// ---------- Productos desde el panel ----------

test('crear un producto desde el panel lo muestra en la tienda', async () => {
  const { nav } = await tiendaConPanel('creando');
  const respuesta = await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)));
  assert.equal(respuesta.status, 302);
  const ubicacion = respuesta.headers.get('location');
  assert.match(ubicacion, /^\/admin\/productos\/\d+$/);
  assert.match(await (await nav.pedir(ubicacion)).text(), /Creamos el producto/);

  const ficha = await vidriera('creando', '/producto/remera-basica');
  assert.equal(ficha.status, 200);
  assert.match(ficha.cuerpo, /\$\s12\.500,00/);
  // La ficha arranca en la S (la primera con stock); la oferta de la M está en los datos del selector.
  assert.match(ficha.cuerpo, /data-id-producto>REM-S</);
  assert.match(ficha.cuerpo, /"idProducto":"REM-M","precio":"\$\s9\.900,50","precioLista":"\$\s12\.500,00","off":21/);
});

test('con errores, el editor vuelve con lo escrito y no guarda nada', async () => {
  const { nav } = await tiendaConPanel('conerror');
  const campos = formularioProducto({ nombre: 'Taza', variantes: [{ idProducto: 'T-1', precio: 'mucho' }] });
  const respuesta = await nav.enviar('/admin/productos/nuevo', comoPares(campos), { desde: '/admin/productos/nuevo' });
  assert.equal(respuesta.status, 400);
  const html = await respuesta.text();
  assert.match(html, /Hay datos para revisar/);
  assert.match(html, /Precio inválido/);
  assert.match(html, /value="mucho"/);
  assert.equal((await vidriera('conerror', '/producto/taza')).status, 404);
});

test('editar: cambiar precio y quitar una variante', async () => {
  const { nav, tiendaId } = await tiendaConPanel('editando');
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' })).headers.get('location');
  const id = Number(ubicacion.split('/').at(-1));
  const [s] = (await leerProducto(db, tiendaId, id)).variantes;

  const edicion = formularioProducto({ ...REMERA, variantes: [{ id: s.id, idProducto: 'REM-S', valores: ['S'], precio: '15000', stock: '3' }] });
  assert.equal((await nav.enviar(ubicacion, comoPares(edicion))).status, 302);
  const guardado = (await leerProducto(db, tiendaId, id));
  assert.deepEqual(guardado.variantes.map((v) => [v.idProducto, v.precio]), [['REM-S', 1500000]]);

  const html = await (await nav.pedir(ubicacion)).text();
  assert.match(html, /name="precio" value="15\.000"/);
});

test('ocultar y destacar desde el listado', async () => {
  const { nav } = await tiendaConPanel('marcas');
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' })).headers.get('location');

  await nav.enviar(`${ubicacion}/destacado`, { valor: '1' }, { desde: '/admin/productos' });
  let portada = (await vidriera('marcas')).cuerpo;
  assert.match(portada, /id="titulo-destacados"/);

  const oculto = await nav.enviar(`${ubicacion}/visible`, { valor: '0', volver: '/admin/productos?filtro=ocultos' }, { desde: '/admin/productos' });
  assert.equal(oculto.headers.get('location'), '/admin/productos?filtro=ocultos');
  portada = (await vidriera('marcas')).cuerpo;
  assert.doesNotMatch(portada, /Remera Básica/);
  assert.match(await (await nav.pedir('/admin/productos?filtro=ocultos')).text(), /Remera Básica/);

  const afuera = await nav.enviar(`${ubicacion}/visible`, { valor: '1', volver: 'https://otro-sitio.com' }, { desde: '/admin/productos' });
  assert.equal(afuera.headers.get('location'), '/admin/productos', 'no redirige a otros sitios');
});

// ---------- Borrar varios productos desde el listado ----------

const crearDesdePanel = async (nav, nombre, idProducto, stock = '1') =>
  (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ nombre, variantes: [{ idProducto, precio: '1000', stock }] })),
    { desde: '/admin/productos/nuevo' })).headers.get('location');
const idDeUbicacion = (ubicacion) => ubicacion.split('/').pop();

test('borrar varios desde el listado: se confirma viendo la lista y se borran solo esos, con sus fotos', async () => {
  const { nav, tiendaId } = await tiendaConPanel('borrarvarios');
  const a = await crearDesdePanel(nav, 'Taza Roja', 'T1');
  const b = await crearDesdePanel(nav, 'Plato Azul', 'P1');
  await crearDesdePanel(nav, 'Vaso Verde', 'V1');
  await nav.enviarArchivos(`${a}/fotos`, { fotos: [{ contenido: PNG, nombre: 'a.png' }] }, { desde: a });
  const volver = '/admin/productos?filtro=todos&q=a';

  const lista = await (await nav.pedir('/admin/productos')).text();
  const encabezado = lista.match(/<thead>[\s\S]*?<\/thead>/)[0];
  assert.doesNotMatch(encabezado, /data-seleccionar-todos/, '"Seleccionar todos" no puede quedar en el encabezado: en el celular se oculta');
  assert.match(lista, /<input type="checkbox" data-seleccionar-todos[^>]*>\s*Seleccionar todos/);
  assert.match(lista, new RegExp(`name="ids" value="${idDeUbicacion(a)}" form="borrar-varios"`));

  const pares = [['ids', idDeUbicacion(a)], ['ids', idDeUbicacion(b)], ['ids', idDeUbicacion(b)], ['volver', volver]];
  const confirmacion = await nav.enviar('/admin/productos/borrar-varios', pares, { desde: '/admin/productos' });
  assert.equal(confirmacion.status, 200);
  const html = await confirmacion.text();
  assert.match(html, /Taza Roja/);
  assert.match(html, /Plato Azul/);
  assert.doesNotMatch(html, /Vaso Verde/);
  assert.match(html, /Sí, borrar 2 productos/);
  assert.match(html, /Los pedidos ya hechos no cambian/);
  assert.match(await (await nav.pedir('/admin/productos')).text(), /Taza Roja/, 'mostrar la confirmación no borra nada');

  const borrado = await nav.enviar('/admin/productos/borrar-varios/confirmar', pares, { desde: '/admin/productos' });
  assert.equal(borrado.headers.get('location'), volver);
  const despues = await (await nav.pedir('/admin/productos')).text();
  assert.match(despues, /Borramos 2 productos/);
  assert.doesNotMatch(despues, /Taza Roja|Plato Azul/);
  assert.match(despues, /Vaso Verde/);
  assert.equal(readdirSync(path.join(dirSubidas, String(tiendaId))).length, 0, 'se borran las fotos');

  // Volver a confirmar lo que ya se borró no muestra un error: los productos ya no están.
  const otraVez = await nav.enviar('/admin/productos/borrar-varios/confirmar', pares, { desde: '/admin/productos' });
  assert.equal(otraVez.headers.get('location'), volver);
  assert.doesNotMatch(await (await nav.pedir('/admin/productos')).text(), /Elegí al menos un producto para borrar/);

  // Sin ningún producto marcado, sí.
  await nav.enviar('/admin/productos/borrar-varios/confirmar', [['volver', volver]], { desde: '/admin/productos' });
  assert.match(await (await nav.pedir('/admin/productos')).text(), /Elegí al menos un producto para borrar/);
});

test('un doble clic en "Sí, borrar" deja el aviso de que se borró, no un error', async () => {
  const { nav } = await tiendaConPanel('dobleclic');
  const a = await crearDesdePanel(nav, 'Uno Doble', 'D1');
  const b = await crearDesdePanel(nav, 'Dos Doble', 'D2');
  const csrf = await nav.csrfDe('/admin/productos/nuevo');
  const envio = () => nav.pedir('/admin/productos/borrar-varios/confirmar', {
    method: 'POST',
    body: new URLSearchParams([['_csrf', csrf], ['ids', idDeUbicacion(a)], ['ids', idDeUbicacion(b)]]),
  });
  const respuestas = await Promise.all([envio(), envio()]);
  assert.deepEqual(respuestas.map((r) => r.status), [302, 302]);
  const lista = await (await nav.pedir('/admin/productos')).text();
  assert.match(lista, /Borramos 2 productos/);
  assert.doesNotMatch(lista, /Elegí al menos un producto para borrar/);
});

test('marcar más de mil productos no rompe la confirmación', async () => {
  const { nav } = await tiendaConPanel('muchosids');
  const a = await crearDesdePanel(nav, 'Entre Muchos', 'M1');
  const pares = [['ids', idDeUbicacion(a)], ...Array.from({ length: 1500 }, (_, i) => ['ids', String(900000 + i)])];
  const respuesta = await nav.enviar('/admin/productos/borrar-varios', pares, { desde: '/admin/productos' });
  assert.equal(respuesta.status, 200);
  assert.match(await respuesta.text(), /Sí, borrar 1 producto</);
});

test('borrar varios no toca productos de otra tienda ni redirige afuera', async () => {
  const { nav: navA } = await tiendaConPanel('borrara');
  const ajeno = idDeUbicacion(await crearDesdePanel(navA, 'Remera Ajena', 'RA1'));
  const { nav: navB } = await tiendaConPanel('borrarb');

  const sinNada = await navB.enviar('/admin/productos/borrar-varios', [['ids', ajeno], ['ids', 'x']], { desde: '/admin/productos/nuevo' });
  assert.equal(sinNada.headers.get('location'), '/admin/productos');
  const afuera = await navB.enviar('/admin/productos/borrar-varios/confirmar', [['ids', ajeno], ['volver', 'https://otro-sitio.com']],
    { desde: '/admin/productos/nuevo' });
  assert.equal(afuera.headers.get('location'), '/admin/productos');
  assert.match(await (await navA.pedir('/admin/productos')).text(), /Remera Ajena/);
});

test('borrar un producto que ya tiene pedidos no cambia el pedido', async () => {
  const { nav, tiendaId } = await tiendaConPanel('borrarconpedido');
  const ubicacion = await crearDesdePanel(nav, 'Taza Vendida', 'TV1', '5');
  const pedido = await crearPedido(db, tiendaId, [{ idProducto: 'TV1', cantidad: 1 }], DATOS_PEDIDO);
  await nav.enviar('/admin/productos/borrar-varios/confirmar', [['ids', idDeUbicacion(ubicacion)]], { desde: '/admin/productos' });
  assert.doesNotMatch(await (await nav.pedir('/admin/productos')).text(), /Taza Vendida/);
  const vista = await nav.pedir(`/admin/pedidos/${pedido.id}`);
  assert.equal(vista.status, 200);
  assert.match(await vista.text(), /Taza Vendida/);
});

test('buscar y filtrar en el listado', async () => {
  const { nav } = await tiendaConPanel('buscando');
  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' });
  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ nombre: 'Gorra 50%_off', variantes: [{ idProducto: 'GOR', precio: '1', stock: '0' }] })), { desde: '/admin/productos/nuevo' });

  const porId = await (await nav.pedir('/admin/productos?q=rem-m')).text();
  assert.match(porId, /Remera Básica/);
  assert.doesNotMatch(porId, /Gorra/);
  const literal = await (await nav.pedir(`/admin/productos?q=${encodeURIComponent('%_')}`)).text();
  assert.match(literal, /Gorra 50%_off/);
  assert.doesNotMatch(literal, /Remera Básica/, 'los comodines de LIKE se buscan literales');
  const sinStock = await (await nav.pedir('/admin/productos?filtro=sin-stock')).text();
  assert.match(sinStock, /Gorra/);
  assert.doesNotMatch(sinStock, /Remera Básica/);
});

test('últimas unidades: cada producto elige si la tienda lo avisa (por defecto sí)', async () => {
  const { nav } = await tiendaConPanel('pocasunidades');
  const campos = (extra = {}) => ({ ...formularioProducto({ nombre: 'Anillo', variantes: [{ idProducto: 'ANI-1', precio: '3000', stock: '2' }] }), ...extra });
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(campos()), { desde: '/admin/productos/nuevo' })).headers.get('location');
  const tienda = async () => ({ ficha: (await vidriera('pocasunidades', '/producto/anillo')).cuerpo, catalogo: (await vidriera('pocasunidades', '/')).cuerpo });

  // Sin tocar nada se avisa, como siempre.
  let { ficha, catalogo } = await tienda();
  assert.match(ficha, /¡Últimas 2 unidades!/);
  assert.match(catalogo, /¡Últimas!/);
  assert.match(await (await nav.pedir(ubicacion)).text(), /name="avisarPocas" value="1"[^>]* checked/);

  // El formulario manda un 0 de respaldo: sin tildar, no se avisa y dice "En stock".
  assert.equal((await nav.enviar(ubicacion, comoPares(campos({ avisarPocas: '0' })))).status, 302);
  ({ ficha, catalogo } = await tienda());
  assert.ok(!ficha.includes('Últimas') && !catalogo.includes('¡Últimas!'));
  assert.match(ficha, /data-stock role="status">En stock</);
  assert.doesNotMatch(await (await nav.pedir(ubicacion)).text(), /name="avisarPocas" value="1"[^>]* checked/);

  // Tildado de nuevo, vuelve a avisar.
  assert.equal((await nav.enviar(ubicacion, comoPares(campos({ avisarPocas: ['0', '1'] })))).status, 302);
  assert.match((await tienda()).ficha, /¡Últimas 2 unidades!/);

  // En masa, desde el listado: sin entrar producto por producto.
  const id = ubicacion.split('/').pop();
  const masivo = (accion) => nav.enviar('/admin/productos/acciones-varias', comoPares({ volver: '/admin/productos', accion, ids: [id] }), { desde: '/admin/productos' });
  assert.match(await (await nav.pedir('/admin/productos')).text(), /value="no-avisar-pocas"/);
  assert.equal((await masivo('no-avisar-pocas')).status, 302);
  assert.match((await tienda()).ficha, /data-stock role="status">En stock</);
  assert.equal((await masivo('avisar-pocas')).status, 302);
  assert.match((await tienda()).ficha, /¡Últimas 2 unidades!/);
});

test('ofertas: un botón propio en el menú, el descuento en los productos elegidos y todo se deshace al desactivar o borrar', async () => {
  const { nav, tiendaId } = await tiendaConPanel('modulooferta');
  const crear = async (nombre, precio, visible = true) => {
    const campos = formularioProducto({ nombre, atributos: ['Talle'], visible, variantes: [{ idProducto: `${nombre}-S`, valores: ['S'], precio, stock: '3' }] });
    return Number((await nav.enviar('/admin/productos/nuevo', comoPares(campos), { desde: '/admin/productos/nuevo' })).headers.get('location').split('/').pop());
  };
  const a = await crear('Remera', '10000');
  const b = await crear('Buzo', '20000');
  const c = await crear('Gorra', '5000');
  const precios = async () => (await db.prepare('SELECT id_producto AS id, precio_promocional_centavos AS o FROM variantes WHERE tienda_id = ? ORDER BY id_producto').all(tiendaId)).map((v) => `${v.id}:${v.o === null ? '-' : Number(v.o) / 100}`);
  const guardar = (ruta, campos) => nav.enviar(ruta, comoPares(campos), { desde: ruta });
  const menu = async () => (await vidriera('modulooferta', '/')).cuerpo;

  // Validación: sin nombre o con un porcentaje inválido no se crea nada.
  assert.equal((await guardar('/admin/ofertas', { nombre: '', porcentaje: '20' })).status, 400);
  assert.equal((await guardar('/admin/ofertas', { nombre: 'Hot Sale', porcentaje: '100' })).status, 400);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM ofertas').get()).n, 0);

  // Crear: descuento en los productos elegidos y botón en el menú, con su propia página.
  assert.equal((await guardar('/admin/ofertas', { nombre: 'Hot Sale', porcentaje: '20', activa: '1', productoIds: [String(a), String(b)] })).status, 302);
  const oferta = await db.prepare('SELECT id, slug FROM ofertas WHERE tienda_id = ?').get(tiendaId);
  assert.equal(oferta.slug, 'hot-sale');
  assert.deepEqual(await precios(), ['Buzo-S:16000', 'Gorra-S:-', 'Remera-S:8000']);
  assert.match(await menu(), /<li class="navegacion-item navegacion-oferta"><a href="\/oferta\/hot-sale">Hot Sale<\/a><\/li>/);
  const pagina = (await vidriera('modulooferta', '/oferta/hot-sale')).cuerpo;
  assert.ok(pagina.includes('Remera') && pagina.includes('Buzo') && !pagina.includes('Gorra'), 'la página de la oferta lista solo sus productos');
  assert.equal((await vidriera('modulooferta', '/oferta/no-existe')).status, 404);

  // El panel la lista y deja editarla.
  assert.match(await (await nav.pedir('/admin/ofertas')).text(), /Hot Sale[\s\S]*20% off/);
  assert.match(await (await nav.pedir(`/admin/ofertas/${oferta.id}`)).text(), /Productos en la oferta/);

  // Cambiar porcentaje y productos: el que sale vuelve a su precio, el que entra pasa a oferta.
  await guardar(`/admin/ofertas/${oferta.id}`, { nombre: 'Hot Sale', porcentaje: '50', activa: '1', productoIds: [String(b), String(c)] });
  assert.deepEqual(await precios(), ['Buzo-S:10000', 'Gorra-S:2500', 'Remera-S:-']);

  // Un producto está en una sola oferta: otra oferta se lo lleva.
  await guardar('/admin/ofertas', { nombre: 'Liquidación', porcentaje: '10', activa: '1', productoIds: [String(c)] });
  assert.equal((await db.prepare('SELECT count(*) AS n FROM oferta_productos WHERE producto_id = ?').get(c)).n, 1, 'Gorra quedó en una sola oferta');
  assert.equal((await db.prepare('SELECT o.slug FROM oferta_productos op JOIN ofertas o ON o.id = op.oferta_id WHERE op.producto_id = ?').get(c)).slug, 'liquidacion');
  assert.deepEqual(await precios(), ['Buzo-S:10000', 'Gorra-S:4500', 'Remera-S:-']);

  // Desactivar: sale el botón, la página no existe y los precios vuelven.
  await guardar(`/admin/ofertas/${oferta.id}`, { nombre: 'Hot Sale', porcentaje: '50', productoIds: [String(b)] });
  assert.deepEqual(await precios(), ['Buzo-S:-', 'Gorra-S:4500', 'Remera-S:-']);
  assert.ok(!(await menu()).includes('/oferta/hot-sale'));
  assert.equal((await vidriera('modulooferta', '/oferta/hot-sale')).status, 404);

  // Borrar la otra: los precios de sus productos vuelven al normal.
  const otra = await db.prepare("SELECT id FROM ofertas WHERE slug = 'liquidacion'").get();
  assert.equal((await nav.enviar(`/admin/ofertas/${otra.id}/borrar`, {}, { desde: '/admin/ofertas' })).status, 302);
  assert.deepEqual(await precios(), ['Buzo-S:-', 'Gorra-S:-', 'Remera-S:-']);

  // Un producto oculto no hace aparecer el botón: sin productos visibles no hay nada que mostrar.
  const oculto = await crear('Secreto', '3000', false);
  await guardar('/admin/ofertas', { nombre: 'Solo ocultos', porcentaje: '10', activa: '1', productoIds: [String(oculto)] });
  assert.ok(!(await menu()).includes('/oferta/solo-ocultos'));
});

test('descuento masivo: porcentaje sobre el precio normal, no se acumula, valida y se puede quitar', async () => {
  const { nav, tiendaId } = await tiendaConPanel('descuentomasivo');
  const crear = async (nombre, variantes) =>
    Number((await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ nombre, atributos: ['Talle'], variantes })), { desde: '/admin/productos/nuevo' })).headers.get('location').split('/').pop());
  const a = await crear('Remera', [{ idProducto: 'R-S', valores: ['S'], precio: '10000', stock: '3' }, { idProducto: 'R-M', valores: ['M'], precio: '12500', oferta: '9000', stock: '3' }]);
  const b = await crear('Buzo', [{ idProducto: 'B-U', valores: ['U'], precio: '20000', stock: '3' }]);
  const ofertas = async () => (await db.prepare('SELECT id_producto AS id, precio_promocional_centavos AS o FROM variantes WHERE tienda_id = ? ORDER BY id_producto').all(tiendaId)).map((v) => `${v.id}:${v.o === null ? '-' : Number(v.o) / 100}`);
  const aplicar = (campos) => nav.enviar('/admin/productos/acciones-varias', comoPares({ volver: '/admin/productos', ...campos }), { desde: '/admin/productos' });

  await aplicar({ accion: 'descuento', porcentaje: '20', ids: [String(a)] });
  assert.deepEqual(await ofertas(), ['B-U:-', 'R-M:10000', 'R-S:8000'], '20% sobre el precio normal (pisa la oferta que había), solo en el producto elegido');
  await aplicar({ accion: 'descuento', porcentaje: '20', ids: [String(a)] });
  assert.deepEqual(await ofertas(), ['B-U:-', 'R-M:10000', 'R-S:8000'], 'aplicarlo de nuevo no acumula');
  for (const malo of ['0', '100', '-5', 'abc', '']) await aplicar({ accion: 'descuento', porcentaje: malo, ids: [String(b)] });
  assert.equal((await ofertas())[0], 'B-U:-', 'un porcentaje inválido no cambia nada');
  await aplicar({ accion: 'descuento', porcentaje: '15', ids: [String(a), String(b)] });
  assert.deepEqual(await ofertas(), ['B-U:17000', 'R-M:10625', 'R-S:8500']);
  await aplicar({ accion: 'quitar-ofertas', ids: [String(a), String(b)] });
  assert.deepEqual(await ofertas(), ['B-U:-', 'R-M:-', 'R-S:-']);
  await aplicar({ accion: 'descuento', porcentaje: '10', ids: [] });
  assert.deepEqual(await ofertas(), ['B-U:-', 'R-M:-', 'R-S:-'], 'sin productos marcados no hace nada');
});

test('fotos por opción: cada foto se asigna a un color y la ficha muestra las de la opción elegida más las generales', async () => {
  const { nav, tiendaId } = await tiendaConPanel('fotoscolor');
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({
    nombre: 'Pulsera',
    atributos: ['Color'],
    variantes: [
      { idProducto: 'PUL-N', valores: ['Negro'], precio: '5000', stock: '5' },
      { idProducto: 'PUL-B', valores: ['Blanco'], precio: '5000', stock: '5' },
    ],
  })), { desde: '/admin/productos/nuevo' })).headers.get('location');
  await nav.enviarArchivos(`${ubicacion}/fotos`, { fotos: [1, 2, 3].map((n) => ({ contenido: otraFoto(n), nombre: `p${n}.png` })) }, { desde: ubicacion });
  const fotosDe = () => db.prepare('SELECT id, valor FROM producto_fotos WHERE tienda_id = ? ORDER BY orden, id').all(tiendaId);
  const [negra, blanca, general] = await fotosDe();
  const asignar = (foto, valor) => nav.enviar(`${ubicacion}/fotos/${foto.id}/valor`, { valor }, { desde: ubicacion });

  // El editor ofrece las opciones de las variantes en cada foto.
  const editor = await (await nav.pedir(ubicacion)).text();
  assert.ok(editor.includes('<optgroup label="Color">') && editor.includes('<option value="Blanco">Blanco</option>'));

  assert.equal((await asignar(negra, 'Negro')).status, 302);
  assert.equal((await asignar(blanca, 'Blanco')).status, 302);
  assert.deepEqual((await fotosDe()).map((f) => f.valor), ['Negro', 'Blanco', null]);
  // Una opción que el producto no tiene no se guarda; "todas" la vuelve general; y no se toca la foto de otro producto ni una inexistente.
  await asignar(general, 'Rojo');
  assert.equal((await fotosDe())[2].valor, null);
  assert.equal((await asignar({ id: 999999 }, 'Negro')).status, 302);
  await asignar(general, 'Blanco');
  await asignar(general, '');
  assert.equal((await fotosDe())[2].valor, null);

  // La ficha arranca con la primera opción con stock (Negro): la foto del Blanco queda escondida, la general se ve.
  const ficha = (await vidriera('fotoscolor', '/producto/pulsera')).cuerpo;
  const boton = (n) => ficha.match(new RegExp(`<button[^>]*data-ampliar="${n}"[^>]*>`))[0];
  assert.ok(boton(0).includes('data-valor="Negro"') && !boton(0).includes(' hidden'));
  assert.ok(boton(1).includes('data-valor="Blanco"') && boton(1).includes(' hidden'));
  assert.ok(!boton(2).includes('data-valor') && !boton(2).includes(' hidden'));

  // Una opción que ya no existe (por ejemplo, se le cambió el nombre) hace general a la foto; y si ninguna sirve para la opción elegida, se ven todas.
  await db.prepare("UPDATE producto_fotos SET valor = 'Rojo' WHERE id = ?").run(negra.id);
  assert.ok(!(await vidriera('fotoscolor', '/producto/pulsera')).cuerpo.match(/<button[^>]*data-ampliar="0"[^>]*>/)[0].includes('data-valor'));
  await db.prepare("UPDATE producto_fotos SET valor = 'Blanco' WHERE tienda_id = ?").run(tiendaId);
  assert.ok(!/<button[^>]*data-ampliar="\d"[^>]* hidden/.test((await vidriera('fotoscolor', '/producto/pulsera')).cuerpo), 'sin fotos para Negro, no se esconde ninguna');
});

test('fotos: subir varias, elegir la principal, verlas en la tienda y borrarlas con el producto', async () => {
  const { nav, tiendaId } = await tiendaConPanel('confotos');
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' })).headers.get('location');

  // El formulario trae lo que usa admin.js para avisar antes de subir: el peso máximo y cuántas fotos entran todavía.
  const formulario = await (await nav.pedir(ubicacion)).text();
  const lugarAntes = Number(formulario.match(/<form [^>]*data-subir-fotos data-max-megas="5" data-lugar="(\d+)">/)?.[1]);
  assert.ok(lugarAntes >= 2, 'entran por lo menos dos fotos');

  const subida = await nav.enviarArchivos(`${ubicacion}/fotos`, { fotos: [{ contenido: PNG, nombre: 'a.png' }, { contenido: PNG, nombre: 'b.png' }] }, { desde: ubicacion });
  assert.equal(subida.status, 302);
  const carpeta = path.join(dirSubidas, String(tiendaId));
  // Cada foto se guarda en tres versiones: la grande (<uuid>.webp) y las miniaturas -m y -s.
  const archivos = readdirSync(carpeta);
  assert.equal(archivos.length, 6);
  assert.equal(archivos.filter((n) => /^[0-9a-f-]{36}\.webp$/.test(n)).length, 2, 'dos versiones grandes');
  assert.equal(archivos.filter((n) => /-m\.webp$/.test(n)).length, 2);
  assert.equal(archivos.filter((n) => /-s\.webp$/.test(n)).length, 2);
  assert.deepEqual((await db.prepare('SELECT huella FROM producto_fotos WHERE tienda_id = ?').all(tiendaId)).map((f) => f.huella), [huellaDe(PNG), huellaDe(PNG)]);

  const editor = await (await nav.pedir(ubicacion)).text();
  assert.match(editor, /Agregamos 2 fotos/);
  assert.match(editor, new RegExp(`data-lugar="${lugarAntes - 2}"`), 'con dos fotos subidas, entran dos menos');
  const [primera, segunda] = [...editor.matchAll(/\/fotos\/(\d+)\/borrar/g)].map((m) => m[1]);
  await nav.enviar(`${ubicacion}/fotos/${segunda}/principal`, {}, { desde: ubicacion });

  const ficha = (await vidriera('confotos', '/producto/remera-basica')).cuerpo;
  const enFicha = [...ficha.matchAll(/class="galeria-foto" src="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(enFicha.length, 2);
  const portada = (await vidriera('confotos')).cuerpo;
  assert.ok(portada.includes(`src="${enFicha[0]}"`), 'la tarjeta usa la foto principal');
  assert.ok(enFicha[0] !== enFicha[1]);
  assert.match(portada, /class="foto-alternativa"/);

  await nav.enviar(`${ubicacion}/fotos/${primera}/borrar`, {}, { desde: ubicacion });
  assert.equal(readdirSync(carpeta).length, 3, 'borrar una foto borra sus tres versiones');
  await nav.enviar(`${ubicacion}/borrar`, {}, { desde: ubicacion });
  assert.equal(readdirSync(carpeta).length, 0, 'borrar el producto borra sus fotos');
  assert.equal((await vidriera('confotos', '/producto/remera-basica')).status, 404);
});

test('una foto que no es imagen no se guarda, ni las demás del mismo envío', async () => {
  const { nav, tiendaId } = await tiendaConPanel('fotomala');
  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' })).headers.get('location');
  await nav.enviarArchivos(`${ubicacion}/fotos`, {
    fotos: [{ contenido: PNG, nombre: 'bien.png' }, { contenido: Buffer.from('<svg/>'), nombre: 'mal.svg' }],
  }, { desde: ubicacion });
  assert.match(await (await nav.pedir(ubicacion)).text(), /No subimos nada/);
  assert.equal(existsSync(path.join(dirSubidas, String(tiendaId))) ? readdirSync(path.join(dirSubidas, String(tiendaId))).length : 0, 0);
});

test('una tienda no puede ver, editar ni borrar productos de otra', async () => {
  const duenia = await tiendaConPanel('duenia2');
  const ubicacion = (await duenia.nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' })).headers.get('location');

  const intrusa = await tiendaConPanel('intrusa2');
  assert.equal((await intrusa.nav.pedir(ubicacion)).status, 404);
  assert.equal((await intrusa.nav.enviar(`${ubicacion}/borrar`, {}, { desde: '/admin/productos' })).status, 404);
  assert.equal((await intrusa.nav.enviar(`${ubicacion}/visible`, { valor: '0' }, { desde: '/admin/productos' })).status, 404);
  assert.equal((await vidriera('duenia2', '/producto/remera-basica')).status, 200);
});

// ---------- Categorías ----------

test('categorías: crear, anidar, renombrar y borrar con subcategorías sin borrar productos', async () => {
  const { nav, tiendaId } = await tiendaConPanel('concategorias');
  assert.equal((await nav.enviar('/admin/categorias', { nombre: 'Ropa', padreId: '' })).status, 302);
  const ropa = (await db.prepare('SELECT id FROM categorias WHERE tienda_id = ? AND slug = ?').get(tiendaId, 'ropa')).id;
  await nav.enviar('/admin/categorias', { nombre: 'Remeras', padreId: String(ropa) });
  const remeras = (await db.prepare('SELECT id FROM categorias WHERE tienda_id = ? AND slug = ?').get(tiendaId, 'remeras')).id;

  const repetida = await nav.enviar('/admin/categorias', { nombre: 'remeras', padreId: String(ropa) });
  assert.equal(repetida.status, 400);
  assert.match(await repetida.text(), /Ya hay una categoría/);

  const ciclo = await nav.enviar(`/admin/categorias/${ropa}`, { nombre: 'Ropa', padreId: String(remeras) }, { desde: '/admin/categorias' });
  assert.equal(ciclo.status, 400);
  assert.match(await ciclo.text(), /no puede ir adentro de sí misma/);

  await nav.enviar(`/admin/categorias/${remeras}`, { nombre: 'Remeras y musculosas', padreId: String(ropa) }, { desde: '/admin/categorias' });
  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ ...REMERA, categorias: [remeras] })), { desde: '/admin/productos/nuevo' });
  assert.match((await vidriera('concategorias', '/categoria/ropa/remeras-y-musculosas')).cuerpo, /Remera Básica/);

  await nav.enviar(`/admin/categorias/${ropa}/borrar`, {}, { desde: '/admin/categorias' });
  assert.equal((await db.prepare('SELECT count(*) AS n FROM categorias WHERE tienda_id = ?').get(tiendaId)).n, 0);
  assert.equal((await vidriera('concategorias', '/producto/remera-basica')).status, 200, 'el producto sigue');
});

test('no se puede usar una categoría de otra tienda como padre ni asignarla a un producto', async () => {
  const { nav, tiendaId } = await tiendaConPanel('catpropia');
  const ajena = (await crearCategoria(db, (await crearTiendaVacia(db, 'ajena')), { nombre: 'Ajena', slug: 'ajena', padreId: null }));
  const respuesta = await nav.enviar('/admin/categorias', { nombre: 'Mía', padreId: String(ajena) });
  assert.equal(respuesta.status, 400);

  const ubicacion = (await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ ...REMERA, categorias: [ajena] })), { desde: '/admin/productos/nuevo' })).headers.get('location');
  assert.deepEqual((await leerProducto(db, tiendaId, Number(ubicacion.split('/').at(-1)))).categoriaIds, []);
});

// ---------- Cuenta ----------

test('cuenta: cambiar el nombre de la tienda y la clave', async () => {
  const { nav, clave } = await tiendaConPanel('cuenta');
  await nav.enviar('/admin/cuenta/tienda', { nombre: 'Mi Tienda Nueva' }, { desde: '/admin/cuenta' });
  assert.match((await vidriera('cuenta')).cuerpo, /<title>Mi Tienda Nueva<\/title>/, 'el link sigue siendo el mismo');

  const mal = await nav.enviar('/admin/cuenta/clave', { claveActual: 'otra', claveNueva: 'una-clave-larga', claveRepetida: 'una-clave-larga' }, { desde: '/admin/cuenta' });
  assert.equal(mal.status, 400);
  assert.match(await mal.text(), /clave actual no es correcta/);
  const distinta = await nav.enviar('/admin/cuenta/clave', { claveActual: clave, claveNueva: 'una-clave-larga', claveRepetida: 'otra-clave-larga' }, { desde: '/admin/cuenta' });
  assert.match(await distinta.text(), /no coinciden/);
  const corta = await nav.enviar('/admin/cuenta/clave', { claveActual: clave, claveNueva: 'corta', claveRepetida: 'corta' }, { desde: '/admin/cuenta' });
  assert.match(await corta.text(), /al menos 6 caracteres/);

  assert.equal((await nav.enviar('/admin/cuenta/clave', { claveActual: clave, claveNueva: 'una-clave-larga', claveRepetida: 'una-clave-larga' }, { desde: '/admin/cuenta' })).status, 302);
  assert.ok(await autenticar(db, 'cuenta@ejemplo.com', 'una-clave-larga'));
  assert.equal(await autenticar(db, 'cuenta@ejemplo.com', clave), null);
});

test('la clave mínima es de 6 caracteres: con 5 no se cambia, con 6 sí', async () => {
  const { nav, clave } = await tiendaConPanel('clave-seis');
  const cinco = await nav.enviar('/admin/cuenta/clave', { claveActual: clave, claveNueva: 'abcde', claveRepetida: 'abcde' }, { desde: '/admin/cuenta' });
  assert.equal(cinco.status, 400);
  assert.match(await cinco.text(), /al menos 6 caracteres/);
  assert.ok(await autenticar(db, 'clave-seis@ejemplo.com', clave), 'con 5 caracteres no cambió nada');
  const seis = await nav.enviar('/admin/cuenta/clave', { claveActual: clave, claveNueva: 'abcdef', claveRepetida: 'abcdef' }, { desde: '/admin/cuenta' });
  assert.equal(seis.status, 302);
  assert.ok(await autenticar(db, 'clave-seis@ejemplo.com', 'abcdef'));
  assert.equal(await autenticar(db, 'clave-seis@ejemplo.com', clave), null);
  // Al crear una tienda a mano con una clave elegida también vale el mínimo de 6.
  await assert.rejects(crearTienda(db, { nombre: 'Clave Corta', email: 'corta@ejemplo.com', clave: 'abcde' }), /al menos 6 caracteres/);
  assert.ok(await crearTienda(db, { nombre: 'Clave Justa', email: 'justa@ejemplo.com', clave: 'abcdef' }));
});

// ---------- Inicio ----------

test('inicio: muestra los pasos que faltan y las alertas de stock', async () => {
  const { nav } = await tiendaConPanel('inicio');
  let html = await (await nav.pedir('/admin/inicio')).text();
  assert.match(html, /0 de 8 pasos listos/);
  assert.match(html, /Todo en orden/);

  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto(REMERA)), { desde: '/admin/productos/nuevo' });
  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ nombre: 'Gorra', variantes: [{ idProducto: 'G', precio: '1', stock: '0' }] })), { desde: '/admin/productos/nuevo' });
  await nav.enviar('/admin/productos/nuevo', comoPares(formularioProducto({ nombre: 'Taza', variantes: [{ idProducto: 'T', precio: '1', stock: '2' }] })), { desde: '/admin/productos/nuevo' });
  html = await (await nav.pedir('/admin/inicio')).text();
  assert.match(html, /1 de 8 pasos listos/);
  assert.match(html, /3 productos visibles sin foto/);
  const [, sinStock, pocas] = html.split(/<h3 class="alertas-titulo[^>]*>/);
  assert.match(sinStock, /Gorra/);
  assert.doesNotMatch(sinStock, /Remera Básica/, 'la Remera tiene stock en la S');
  assert.match(pocas, /Taza/);
});

test('después de ingresar se llega al inicio', async () => {
  const { clave } = await crearTienda(db, { nombre: 'Llegada', email: 'llegada@ejemplo.com' });
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  const respuesta = await nav.enviar('/admin/ingresar', { email: 'llegada@ejemplo.com', clave });
  assert.equal(respuesta.headers.get('location'), '/admin/inicio');
});
