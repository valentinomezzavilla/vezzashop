// Un solo diseño a la vez (src/diseno-activo.js y src/tema-maqueta.js): la tienda usa el diseño manual, el dinámico (Diseñar) o el de una maqueta, y
// solo ese. Al cambiar, el que se deja queda guardado y vuelve tal cual; los que no están en uso no se pueden cambiar; la maqueta se dibuja en la tienda
// con sus colores, su letra y su plantilla, pero con los productos reales. n8n se reemplaza por un servidor de mentira, como en kit-de-marca.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { actualizarAjustes, leerAjustes } from '../src/diseno.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { borrarArchivo, listarArchivos } from '../src/marca.js';
import { activarDiseno } from '../src/diseno-activo.js';
import { ESTILOS, coloresDeMaqueta, leerDisenoMaqueta } from '../src/tema-maqueta.js';
import { limpiarImagenes, subirImagenDeBloque } from '../src/portada-editor.js';
import { crearNavegador, pedirConHost, otraFoto } from './ayudantes.js';

let db;
let servidor;
let n8n;
let puerto;
let dirSubidas;
let contador = 0;
const recibidos = [];

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'diseno-activo-'));
  n8n = http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => {
      recibidos.push(JSON.parse(cuerpo || '{}'));
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"recibido":true}');
    });
  });
  n8n.listen(0);
  await once(n8n, 'listening');
  db = await abrirBase(':memory:');
  const config = {
    produccion: false,
    secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres',
    dominio: 'localhost',
    dirImportaciones: '.',
    dirSubidas,
    maquetas: { url: `http://127.0.0.1:${n8n.address().port}/webhook/maquetas`, secreto: 'secreto-de-n8n' },
  };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
  n8n?.closeAllConnections();
  n8n?.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

// ---------- Ayudas ----------

const HTML_OK = '<!doctype html><html><head><meta charset="utf-8"><title>Maqueta</title></head><body><h1>Casa de ejemplo</h1><p>Una tienda con mucho para ver y comprar</p></body></html>';
const TEXTOS = {
  anuncio: 'Envíos a todo el país',
  eslogan: 'Tu casa, tu estilo',
  bajada: 'Todo para el hogar.',
  boton: 'Ver productos',
  sobreTitulo: 'Sobre nosotros',
  sobreTexto: 'Somos una tienda familiar que ama lo hecho a mano.',
  valores: [{ titulo: 'Uno', texto: 'Uno bien' }, { titulo: 'Dos', texto: 'Dos bien' }, { titulo: 'Tres', texto: 'Tres bien' }],
  cierre: 'Gracias por visitarnos',
};

// Una tienda con productos (uno destacado) y la sesión iniciada, en un plan con las funciones del punto de partida dado (o de una lista).
async function tienda(nivel = 'a_medida') {
  contador++;
  const slug = `activo-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const funciones = Array.isArray(nivel) ? nivel : funcionesDePreset(nivel);
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  const { productos } = interpretarHoja([['SKU', 'Nombre', 'Precio', 'Stock', 'Categoría'], ['TAZA', 'Taza', 1500, 10, 'Cocina'], ['MATE', 'Mate', 2500, 10, 'Mates']]);
  await aplicarImportacion(db, creada.id, productos);
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Taza'").run(creada.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id, slug };
}

const pagina = async (t, ruta) => (await t.nav.pedir(ruta)).text();
const vidriera = async (t, ruta = '/') => (await pedirConHost(puerto, `${t.slug}.localhost`, ruta)).cuerpo;
const ajustes = (t) => leerAjustes(db, t.tiendaId);
const activar = (t, modo, desde = '/admin/diseno') => t.nav.enviar('/admin/diseno/activar', { modo }, { desde });
const guardarManual = (t, campos) => t.nav.enviar('/admin/diseno', { colorPrincipal: '#336699', ordenCatalogo: 'nombre', ...campos }, { desde: '/admin/diseno' });
const guardarDinamico = (t, estilo, bloques = [{ id: 'catalogo', tipo: 'catalogo', props: {} }]) =>
  t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(bloques), estilo: JSON.stringify(estilo) }, { desde: '/admin/disenar' });
const hayArchivo = (t, archivo) => existsSync(path.join(dirSubidas, String(t.tiendaId), archivo));

// El kit (color, logo y una foto), y una maqueta pedida por el panel y entregada lista. Devuelve su id.
async function maquetaLista(t, { color = '#aa3300', textos = TEXTOS, conKit = true } = {}) {
  if (conKit) {
    assert.equal((await t.nav.enviar('/admin/marca', { colorPrincipal: color, estilo: 'elegante' }, { desde: '/admin/marca' })).status, 302);
    assert.equal((await t.nav.enviarArchivos('/admin/marca/archivos', { tipo: 'logo', archivos: [{ contenido: otraFoto(10), nombre: 'logo.png' }] }, { desde: '/admin/marca' })).status, 302);
    assert.equal((await t.nav.enviarArchivos('/admin/marca/archivos', { tipo: 'foto', archivos: [{ contenido: otraFoto(20), nombre: 'foto.png' }] }, { desde: '/admin/marca' })).status, 302);
  }
  const antes = recibidos.length;
  assert.equal((await t.nav.enviar('/admin/marca/maqueta', {}, { desde: '/admin/marca' })).status, 302);
  assert.equal(recibidos.length, antes + 1, 'le llegó el aviso a n8n');
  const { id, token } = recibidos.at(-1).maqueta;
  const respuesta = await fetch(`http://127.0.0.1:${puerto}/webhooks/maquetas/${id}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, estado: 'lista', html: HTML_OK, resumen: 'Listo.', textos }),
  });
  assert.equal(respuesta.status, 200);
  return id;
}
const usar = (t, id) => t.nav.enviar(`/admin/marca/maqueta/${id}/usar`, {}, { desde: `/admin/marca/maqueta?ver=${id}` });

// ---------- Manual y dinámico: uno a la vez, y cada uno guardado ----------

test('una tienda nueva usa el diseño manual: Diseño lo dice y Diseñar está desactivado, con el botón para usarlo', async () => {
  const t = await tienda();
  assert.equal((await ajustes(t)).disenoActivo, 'manual');
  const diseno = await pagina(t, '/admin/diseno');
  assert.ok(diseno.includes('Utilizando diseño manual'));
  assert.ok(!diseno.includes('class="ajuste-diseno" disabled'), 'el manual se puede cambiar');
  const disenar = await pagina(t, '/admin/disenar');
  assert.ok(disenar.includes('Utilizando diseño manual'));
  assert.ok(disenar.includes('Diseño dinámico: desactivado'));
  assert.ok(disenar.includes('name="modo" value="dinamico"'), 'ofrece usar el dinámico');
  assert.ok(!disenar.includes('data-disenar'), 'el editor no se abre');
  const maqueta = await pagina(t, '/admin/marca/maqueta');
  assert.ok(maqueta.includes('Utilizando diseño manual'));
  assert.ok(!maqueta.includes('name="modo" value="maqueta"'), 'sin una maqueta usada, no hay a cuál volver');
});

test('cambiar de diseño guarda el que se deja y, al volver, vuelve tal cual (el dinámico arranca como copia del manual)', async () => {
  const t = await tienda();
  assert.equal((await guardarManual(t, { colorPrincipal: '#336699', franjaTexto: 'Franja manual', fuente: 'elegante', logoTamano: '96' })).status, 302);
  assert.equal((await activar(t, 'dinamico', '/admin/disenar')).status, 302);
  let a = await ajustes(t);
  assert.equal(a.disenoActivo, 'dinamico');
  assert.deepEqual([a.colorPrincipal, a.logoTamano], ['#336699', 96], 'la primera vez, copia del manual');
  assert.ok((await pagina(t, '/admin/disenar')).includes('Listo: tu tienda ahora usa el diseño dinámico'));

  const bloques = [{ id: 'x', tipo: 'texto', props: { titulo: 'Hola desde Diseñar' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }];
  assert.equal((await guardarDinamico(t, { colorPrincipal: '#aa3300', franjaTexto: 'Franja dinámica', logoTamano: 48 }, bloques)).status, 302);
  assert.ok((await vidriera(t)).includes('Hola desde Diseñar'));

  // Al manual: vuelve el suyo, sin nada de Diseñar.
  assert.equal((await activar(t, 'manual')).status, 302);
  a = await ajustes(t);
  assert.deepEqual([a.disenoActivo, a.colorPrincipal, a.franjaTexto, a.fuente, a.logoTamano, a.portadaBloques], ['manual', '#336699', 'Franja manual', 'elegante', 96, '']);
  let tienda1 = await vidriera(t);
  assert.ok(!tienda1.includes('Hola desde Diseñar') && tienda1.includes('Franja manual'));

  // Y de nuevo al dinámico: vuelve lo de Diseñar.
  assert.equal((await activar(t, 'dinamico')).status, 302);
  a = await ajustes(t);
  assert.deepEqual([a.colorPrincipal, a.franjaTexto, a.logoTamano], ['#aa3300', 'Franja dinámica', 48]);
  tienda1 = await vidriera(t);
  assert.ok(tienda1.includes('Hola desde Diseñar') && tienda1.includes('Franja dinámica'));
});

test('lo que es de la tienda (contacto, orden del catálogo) vale para todos los diseños y no se pierde al cambiar', async () => {
  const t = await tienda();
  assert.equal((await guardarManual(t, { whatsapp: '1155551234', ordenCatalogo: 'precio-menor' })).status, 302);
  await activar(t, 'dinamico');
  await activar(t, 'manual');
  const a = await ajustes(t);
  assert.deepEqual([a.whatsapp, a.ordenCatalogo], ['1155551234', 'precio-menor']);
});

test('con otro diseño en uso, Diseño no cambia el diseño aunque se arme el pedido a mano, y Diseñar no guarda nada', async () => {
  const t = await tienda();
  await activar(t, 'dinamico');
  const antes = await ajustes(t);
  // Diseño: los campos de diseño se ignoran; los de la tienda se guardan.
  assert.equal((await guardarManual(t, { colorPrincipal: '#000000', fuente: 'moderna', esquinas: '0', whatsapp: '1144443333' })).status, 302);
  let a = await ajustes(t);
  assert.deepEqual([a.colorPrincipal, a.fuente, a.esquinas, a.whatsapp], [antes.colorPrincipal, antes.fuente, antes.esquinas, '1144443333']);
  // Un color que no sirve en un campo desactivado no frena lo demás.
  assert.equal((await guardarManual(t, { colorPrincipal: 'rojo', whatsapp: '1122221111' })).status, 302);
  assert.equal((await ajustes(t)).whatsapp, '1122221111');

  // Diseñar, con el manual en uso: rechaza guardar, deshacer, subir imágenes y la vista previa.
  await activar(t, 'manual');
  const sinCambios = await ajustes(t);
  assert.equal((await guardarDinamico(t, { colorPrincipal: '#123456' })).status, 302);
  assert.ok((await pagina(t, '/admin/disenar')).includes('Diseñar está desactivado: tu tienda usa el diseño manual'));
  a = await ajustes(t);
  assert.deepEqual([a.colorPrincipal, a.portadaBloques], [sinCambios.colorPrincipal, sinCambios.portadaBloques]);
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/diseno' })).status, 302);
  const vista = await t.nav.enviar('/admin/disenar/vista', { bloques: '[]', estilo: '{}' }, { desde: '/admin/diseno' });
  assert.equal(vista.status, 409);
  const imagen = await t.nav.enviarArchivos('/admin/disenar/imagen', { imagen: { contenido: otraFoto(3), nombre: 'a.png' } }, { desde: '/admin/diseno' });
  assert.equal(imagen.status, 409);
});

test('cambiar de diseño: pide el token, el plan tiene que incluirlo y un diseño que no existe se rechaza', async () => {
  const t = await tienda('esencial');
  assert.equal((await activar(t, 'dinamico')).status, 302);
  assert.ok((await pagina(t, '/admin/diseno')).includes('Tu plan no incluye el diseño dinámico'));
  assert.equal((await ajustes(t)).disenoActivo, 'manual');
  await activar(t, 'cualquiera');
  assert.equal((await ajustes(t)).disenoActivo, 'manual');
  const sinToken = await t.nav.pedir('/admin/diseno/activar', { method: 'POST', body: new URLSearchParams({ modo: 'dinamico' }) });
  assert.equal(sinToken.status, 403);

  const conPortada = await tienda();
  await activar(conPortada, 'maqueta');
  assert.equal((await ajustes(conPortada)).disenoActivo, 'manual', 'sin una maqueta usada, no hay a cuál volver');
});

test('las imágenes de un diseño guardado no se borran al limpiar las de Diseñar', async () => {
  const t = await tienda();
  await activar(t, 'dinamico');
  const { archivo } = await subirImagenDeBloque({ db, dirSubidas, tiendaId: t.tiendaId, buffer: otraFoto(7) });
  assert.equal((await guardarDinamico(t, {}, [{ id: 'f', tipo: 'imagen_texto', props: { imagen: archivo, titulo: 'Con foto' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }])).status, 302);
  await activar(t, 'manual');
  await limpiarImagenes({ db, dirSubidas, tiendaId: t.tiendaId, ahora: new Date(Date.now() + 86_400_000) });
  assert.ok(hayArchivo(t, archivo), 'el dinámico guardado la sigue usando');
  await activar(t, 'dinamico');
  assert.ok((await vidriera(t)).includes(archivo.replace('.webp', '')));
});

// ---------- La maqueta ----------

test('usar una maqueta: la tienda se ve como la maqueta, con los productos reales, y los otros dos diseños quedan desactivados', async () => {
  const t = await tienda();
  await guardarManual(t, { colorPrincipal: '#336699', franjaTexto: 'Franja manual' });
  const id = await maquetaLista(t);
  assert.ok((await pagina(t, `/admin/marca/maqueta?ver=${id}`)).includes(`action="/admin/marca/maqueta/${id}/usar"`));
  assert.equal((await usar(t, id)).status, 302);
  assert.equal((await ajustes(t)).disenoActivo, 'maqueta');
  assert.equal((await ajustes(t)).colorPrincipal, '#336699', 'los ajustes del manual quedan como estaban');

  const portada = await vidriera(t);
  assert.ok(portada.includes('data-tema="maqueta"') && portada.includes('data-estilo="elegante"'));
  assert.ok(portada.includes('/tema-maqueta.css'));
  assert.ok(portada.includes('family=Playfair+Display'), 'la letra de la maqueta');
  assert.ok(portada.includes('--mq-p: #aa3300'), 'los colores de la maqueta');
  assert.ok(portada.includes('class="mq-portada"') && portada.includes('Tu casa, tu estilo'), 'la portada de la maqueta, con sus textos');
  assert.ok(portada.includes('class="mq-cinta"') && portada.includes('Envíos a todo el país'));
  assert.ok(portada.includes('Taza') && portada.includes('Mate') && portada.includes('$'), 'con los productos y precios de verdad');
  assert.ok(portada.includes('Cocina'), 'y sus categorías');
  assert.ok(portada.includes('Somos una tienda familiar'));
  assert.ok(!portada.includes('Franja manual'), 'nada del diseño manual');
  // El resto de la tienda lleva sus colores y su letra.
  const catalogo = await vidriera(t, '/categoria/cocina');
  assert.ok(catalogo.includes('data-tema="maqueta"') && catalogo.includes('--mq-p: #aa3300') && !catalogo.includes('class="mq-portada"'));

  const maqueta = await pagina(t, `/admin/marca/maqueta?ver=${id}`);
  assert.ok(maqueta.includes('Utilizando diseño de maqueta') && maqueta.includes('En uso en tu tienda'));
  assert.ok((await pagina(t, '/admin/diseno')).includes('<fieldset class="ajuste-diseno" disabled>'));
  assert.ok((await pagina(t, '/admin/disenar')).includes('Diseño dinámico: desactivado'));
});

test('la maqueta en uso tiene sus propias copias del logo y las fotos: si se borra el kit o la maqueta, la tienda sigue igual', async () => {
  const t = await tienda();
  const id = await maquetaLista(t);
  await usar(t, id);
  const { datos } = await leerDisenoMaqueta(db, t.tiendaId);
  assert.ok(datos.logo && datos.fotos.length === 1);
  assert.ok(hayArchivo(t, datos.logo) && hayArchivo(t, datos.fotos[0]));
  for (const archivo of await listarArchivos(db, t.tiendaId)) await borrarArchivo(db, dirSubidas, t.tiendaId, archivo.id);
  assert.equal((await t.nav.enviar(`/admin/marca/maqueta/${id}/borrar`, {}, { desde: `/admin/marca/maqueta?ver=${id}` })).status, 302);
  assert.ok(hayArchivo(t, datos.logo) && hayArchivo(t, datos.fotos[0]));
  const portada = await vidriera(t);
  assert.ok(portada.includes('class="mq-portada"') && portada.includes(datos.fotos[0].replace('.webp', '')));
});

test('volver de la maqueta al manual deja la tienda como estaba; "Volver a usar tu maqueta" la pone de nuevo, y otra maqueta reemplaza a la anterior', async () => {
  const t = await tienda();
  await guardarManual(t, { franjaTexto: 'Franja manual' });
  const primera = await maquetaLista(t);
  await usar(t, primera);
  assert.equal((await activar(t, 'manual', '/admin/marca/maqueta')).status, 302);
  let portada = await vidriera(t);
  assert.ok(!portada.includes('data-tema="maqueta"') && portada.includes('Franja manual'));

  const pantalla = await pagina(t, '/admin/marca/maqueta');
  assert.ok(pantalla.includes('name="modo" value="maqueta"') && pantalla.includes('Volver a usar tu maqueta'));
  assert.equal((await activar(t, 'maqueta', '/admin/marca/maqueta')).status, 302);
  assert.ok((await vidriera(t)).includes('class="mq-portada"'));

  // Otra maqueta: la anterior deja de usarse y sus copias se borran.
  const anteriores = (await leerDisenoMaqueta(db, t.tiendaId)).datos;
  const segunda = await maquetaLista(t, { conKit: false, textos: { ...TEXTOS, eslogan: 'La segunda maqueta' } });
  await usar(t, segunda);
  const ahora = await leerDisenoMaqueta(db, t.tiendaId);
  assert.equal(ahora.maquetaId, segunda);
  portada = await vidriera(t);
  assert.ok(portada.includes('La segunda maqueta'));
  assert.ok(!hayArchivo(t, anteriores.logo) && !hayArchivo(t, anteriores.fotos[0]), 'las copias de la anterior se borraron');
  assert.ok(hayArchivo(t, ahora.datos.logo));
});

test('usar una maqueta: la de otra tienda, una que no está lista o sin el plan, no se usa', async () => {
  const t = await tienda();
  const otra = await tienda();
  const ajena = await maquetaLista(otra);
  assert.equal((await usar(t, ajena)).status, 302);
  assert.equal((await ajustes(t)).disenoActivo, 'manual');
  assert.ok((await pagina(t, '/admin/marca/maqueta')).includes('Esa maqueta no existe o todavía no está lista'));

  const sinPlan = await tienda('esencial');
  await usar(sinPlan, ajena);
  assert.equal((await ajustes(sinPlan)).disenoActivo, 'manual');
});

test('si el plan deja de incluir la maqueta, la tienda se ve con el diseño de antes (sin borrar la maqueta)', async () => {
  const t = await tienda();
  await guardarManual(t, { franjaTexto: 'Franja manual' });
  await usar(t, await maquetaLista(t));
  const planId = await crearPlan(db, { nombre: `Sin maqueta ${t.tiendaId}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: funcionesDePreset('esencial') });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, t.tiendaId);
  const portada = await vidriera(t);
  assert.ok(!portada.includes('data-tema="maqueta"') && portada.includes('Franja manual'));
  assert.ok(await leerDisenoMaqueta(db, t.tiendaId));
});

test('activarDiseno: sin cambiar de diseño no guarda nada, y el manual de la primera vez no trae los bloques de Diseñar', async () => {
  const t = await tienda();
  assert.deepEqual(await activarDiseno(db, t.tiendaId, 'manual'), { cambio: false, desde: 'manual', maquetaAnterior: null });
  await actualizarAjustes(db, t.tiendaId, { disenoActivo: 'dinamico', portadaBloques: JSON.stringify([{ id: 'catalogo', tipo: 'catalogo', props: {} }]) });
  await activarDiseno(db, t.tiendaId, 'manual');
  assert.equal((await ajustes(t)).portadaBloques, '');
  await assert.rejects(activarDiseno(db, t.tiendaId, 'otro'));
});

// ---------- Los colores y la letra, los mismos que en la maqueta de n8n ----------

test('los colores y los estilos de la tienda con maqueta son la misma cuenta que hace n8n/maqueta-armar.js', () => {
  const codigo = readFileSync(path.join(import.meta.dirname, '..', 'n8n', 'maqueta-armar.js'), 'utf8');
  const armar = ({ principal, secundario, acento, estilo }) => {
    const pedido = { token: 'x', respuesta: {}, tienda: { nombre: 'Casa' }, colores: { principal, secundario, acento }, estilo, rubro: '', descripcion: '', logo: null, fotos: [], productos: [], categorias: [] };
    const salida = new Function('$input', '$', codigo)({ all: () => [{ json: {} }] }, () => ({ first: () => ({ json: { pedido } }) }))[0].json;
    assert.equal(salida.estado, 'lista', salida.error);
    return salida.html;
  };
  for (const [principal, secundario, acento] of [['#336699', '', ''], ['#ffd400', '#222222', '#ff0055'], ['#7a3b1d', '#f4e6dc', '#e0a458'], ['#000000', '#ffffff', '#000000']]) {
    for (const estilo of Object.keys(ESTILOS)) {
      const html = armar({ principal, secundario, acento, estilo });
      const raiz = /:root\{([^}]*)\}/.exec(html)[1];
      const v = (nombre) => new RegExp(`--${nombre}:([^;]+)`).exec(raiz)[1];
      const c = coloresDeMaqueta({ principal, secundario, acento });
      for (const nombre of ['p', 'pt', 'pc', 's', 'st', 'a', 'at', 'p2', 'p3', 'fr', 'frt']) assert.equal(c[nombre], v(nombre), `--${nombre} con ${principal}/${secundario}/${acento}`);
      assert.equal(`${ESTILOS[estilo].radio}px`, v('r'), estilo);
      assert.equal(`'${ESTILOS[estilo].titulos}',system-ui,sans-serif`, v('ft'), estilo);
      assert.equal(`'${ESTILOS[estilo].texto}',system-ui,sans-serif`, v('fx'), estilo);
      assert.equal(ESTILOS[estilo].curva, v('e'), estilo);
      assert.ok(html.includes(`.btn{`) && new RegExp(`\\.btn\\{[^}]*background:${c.boton.fondo};color:${c.boton.texto}\\}`).test(html), `el botón con ${principal}`);
      assert.ok(html.includes(`background:${c.pie};color:#fff`), `el pie con ${principal}`);
      assert.ok(html.includes(ESTILOS[estilo].familias.replaceAll('&', '&amp;')), estilo);
    }
  }
});

// ---------- Ajustar diseño de maqueta: la maqueta como punto de partida de Diseñar ----------

const ajustar = (t, id) => t.nav.enviar(`/admin/marca/maqueta/${id}/ajustar`, {}, { desde: `/admin/marca/maqueta?ver=${id}` });

test('"Ajustar diseño de maqueta" pasa la tienda al diseño dinámico con la maqueta como bloques y estilo, editable en Diseñar', async () => {
  const t = await tienda();
  const id = await maquetaLista(t);
  const pantalla = await pagina(t, `/admin/marca/maqueta?ver=${id}`);
  assert.ok(pantalla.includes(`action="/admin/marca/maqueta/${id}/ajustar"`) && pantalla.includes('Ajustar diseño de maqueta'));

  // Lo que había en Diseñar, para ver que queda como versión anterior.
  await activar(t, 'dinamico');
  assert.equal((await guardarDinamico(t, { colorPrincipal: '#123456' }, [{ id: 'x', tipo: 'texto', props: { titulo: 'Lo de antes' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }])).status, 302);
  await activar(t, 'manual');

  const respuesta = await ajustar(t, id);
  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/admin/disenar');
  const a = await ajustes(t);
  assert.equal(a.disenoActivo, 'dinamico');
  assert.equal(a.colorPrincipal, '#aa3300');
  assert.equal(a.franjaTexto, TEXTOS.anuncio);
  assert.deepEqual([a.fuente, a.esquinas, a.fuenteTitulos, a.fuenteTexto], ['elegante', 0, ESTILOS.elegante.titulos, ESTILOS.elegante.texto]);
  assert.equal(a.pieEstilo, 'propio');
  assert.ok(a.logo, 'sin logo en la tienda, usa el de la maqueta');

  const bloques = JSON.parse(a.portadaBloques);
  assert.deepEqual(bloques.map((b) => b.tipo), ['imagen_texto', 'cinta', 'categorias', 'destacados', 'catalogo', 'valores', 'texto', 'texto']);
  assert.equal(bloques[0].props.titulo, TEXTOS.eslogan);
  assert.equal(bloques[0].props.botonEnlace, '/#catalogo');
  assert.ok(bloques[0].props.imagen && hayArchivo(t, bloques[0].props.imagen), 'la foto se copió como imagen de Diseñar');
  const porId = (id) => bloques.find((b) => b.id === id);
  assert.equal(porId('valores').props.titulo2, 'Dos');
  assert.equal(porId('sobre').props.titulo, TEXTOS.sobreTitulo, 'el kit tiene una sola foto: el "sobre" va como texto');
  assert.equal(porId('cierre').props.titulo, TEXTOS.cierre);

  // Se abre en Diseñar, se ve en la tienda y se puede volver a lo que había.
  const disenar = await pagina(t, '/admin/disenar');
  assert.ok(disenar.includes('data-disenar') && disenar.includes('armamos tu diseño a partir de la maqueta'));
  const vista = await vidriera(t);
  assert.ok(vista.includes(TEXTOS.eslogan) && vista.includes(TEXTOS.sobreTexto) && !vista.includes('data-tema="maqueta"'));
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' })).status, 302);
  assert.ok((await vidriera(t)).includes('Lo de antes'));

  // Las imágenes copiadas son de Diseñar: se pueden usar al guardar desde el editor.
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' })).status, 302);
  assert.equal((await guardarDinamico(t, { colorPrincipal: '#aa3300' }, JSON.parse((await ajustes(t)).portadaBloques).map((b) => (b.id === 'cierre' ? { ...b, props: { ...b.props, titulo: 'Cambiado' } } : b)))).status, 302);
  assert.ok((await vidriera(t)).includes('Cambiado'));
});

test('ajustar la maqueta en uso parte de lo guardado al usarla, y sin el diseño dinámico en el plan no se ofrece ni se hace', async () => {
  const t = await tienda();
  const id = await maquetaLista(t);
  assert.equal((await usar(t, id)).status, 302);
  assert.equal((await ajustes(t)).disenoActivo, 'maqueta');
  assert.equal((await ajustar(t, id)).status, 302);
  const a = await ajustes(t);
  assert.equal(a.disenoActivo, 'dinamico');
  assert.equal(JSON.parse(a.portadaBloques)[0].props.titulo, TEXTOS.eslogan);

  const sinPortada = await tienda(['kit_de_marca']);
  const otra = await maquetaLista(sinPortada);
  const pantalla = await pagina(sinPortada, `/admin/marca/maqueta?ver=${otra}`);
  assert.ok(!pantalla.includes(`/ajustar"`));
  assert.ok(pantalla.includes('tu plan tiene que incluir el diseño dinámico'));
  assert.equal((await ajustar(sinPortada, otra)).status, 302);
  assert.equal((await ajustes(sinPortada)).disenoActivo, 'manual');
  assert.ok((await pagina(sinPortada, `/admin/marca/maqueta?ver=${otra}`)).includes('Para ajustar la maqueta, tu plan tiene que incluir'));

  // Una maqueta que no existe.
  assert.equal((await ajustar(t, 999999)).status, 302);
  assert.ok((await pagina(t, '/admin/marca/maqueta')).includes('Esa maqueta no existe o todavía no está lista'));
});
