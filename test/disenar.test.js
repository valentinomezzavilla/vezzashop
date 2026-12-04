// El editor de la portada, Diseñar (rutas/admin-disenar.js y portada-editor.js): la pantalla, guardar la lista de bloques, volver a la versión anterior, las
// imágenes de los bloques y que lo que manda el navegador nunca se confía. Qué es cada bloque y cómo se limpia está en portada.test.js.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { actualizarAjustes, leerAjustes } from '../src/diseno.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { BLOQUES, MAX_BLOQUES, bloquesDeAjustes, imagenesDeBloques, textoDeBloques } from '../src/portada.js';
import { MAX_IMAGENES, deshacerPortada, esImagenDeLaTienda, guardarPortada, leerPortada, limpiarImagenes, subirImagenDeBloque } from '../src/portada-editor.js';
import { crearNavegador, otraFoto, pedirConHost } from './ayudantes.js';

let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'disenar-'));
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirImportaciones: '.', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

// ---------- Ayudas ----------

// Una tienda con la sesión iniciada, en un plan con las funciones del punto de partida dado.
async function tienda(nivel = 'acompanado') {
  contador++;
  const slug = `disenar-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: funcionesDePreset(nivel) });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  // Diseñar solo edita con el diseño dinámico en uso (ver diseno-activo.js).
  await actualizarAjustes(db, creada.id, { disenoActivo: 'dinamico' });
  // Con productos (y uno destacado) la vidriera dibuja los destacados y el catálogo.
  const { productos } = interpretarHoja([['SKU', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 10], ['MATE', 'Mate', 2500, 10]]);
  await aplicarImportacion(db, creada.id, productos);
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Taza'").run(creada.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id, slug };
}

const pagina = async (t, ruta = '/admin/disenar') => (await t.nav.pedir(ruta)).text();
// Los datos que la pantalla le pasa al editor (van como JSON dentro de la página).
const datosDe = (html) => JSON.parse(html.match(/<script type="application\/json" id="datos-disenar">([\s\S]*?)<\/script>/)[1]);
const guardada = async (t) => bloquesDeAjustes(await leerAjustes(db, t.tiendaId));
const tipos = (bloques) => bloques.map((b) => b.tipo);
const vidriera = async (t, ruta = '/') => (await pedirConHost(puerto, `${t.slug}.localhost`, ruta)).cuerpo;

const bloque = (tipo, props = {}, id = `${tipo}-1`) => ({ id, tipo, props });
const CATALOGO = bloque('catalogo', {}, 'catalogo');
const guardarPedido = (t, lista, desde = '/admin/disenar') => t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(lista) }, { desde });
const subirImagen = (t, n = 1, nombre = 'foto.png') => t.nav.enviarArchivos('/admin/disenar/imagen', { imagen: { contenido: otraFoto(n), nombre } }, { desde: '/admin/disenar' });
const imagenSubida = async (t, n) => {
  const respuesta = await subirImagen(t, n);
  assert.equal(respuesta.status, 200);
  return (await respuesta.json()).archivo;
};
const hayArchivo = (t, archivo) => existsSync(path.join(dirSubidas, String(t.tiendaId), archivo));
const filasDeImagenes = async (t) => (await db.prepare('SELECT archivo FROM portada_imagenes WHERE tienda_id = ? ORDER BY id').all(t.tiendaId)).map((fila) => fila.archivo);
// Hace "viejas" las imágenes anotadas: pasó más de la hora de gracia.
const envejecerImagenes = (t) => db.prepare("UPDATE portada_imagenes SET creada_en = '2000-01-01 00:00:00' WHERE tienda_id = ?").run(t.tiendaId);

// ---------- La pantalla ----------

test('Diseñar: con la función del plan muestra el editor con la portada de siempre (banners, destacados y el catálogo)', async () => {
  const t = await tienda();
  const respuesta = await t.nav.pedir('/admin/disenar');
  assert.equal(respuesta.status, 200);
  const html = await respuesta.text();
  assert.ok(html.includes('data-disenar') && html.includes('<script type="module" src="/disenar/editor.js">'));
  const datos = datosDe(html);
  assert.deepEqual(tipos(datos.bloques), ['banners', 'destacados', 'catalogo']);
  assert.deepEqual(datos.guardados, datos.bloques, 'sin cambios: lo que se arma es lo que está guardado');
  assert.deepEqual(datos.errores, []);
  assert.equal(datos.hayAnterior, false);
  assert.equal(datos.maxBloques, MAX_BLOQUES);
  assert.equal(datos.tiendaId, t.tiendaId);
  assert.deepEqual(Object.keys(datos.catalogo), Object.keys(BLOQUES), 'el editor ofrece los mismos bloques que conoce la vidriera');
  for (const [tipo, definicion] of Object.entries(datos.catalogo)) {
    assert.equal(definicion.titulo, BLOQUES[tipo].titulo);
    assert.deepEqual(definicion.campos.map((c) => c.clave), BLOQUES[tipo].campos.map((c) => c.clave));
  }
  assert.ok(datos.iconos.mover && datos.iconos.basura && datos.iconos.paleta, 'los íconos que usa el editor llegan armados');
  // El estilo de la tienda (colores, letra, cabecera, pie...) con lo que hay guardado, el esquema de cada campo y qué incluye el plan.
  assert.deepEqual(datos.estilo, datos.guardadoEstilo, 'sin cambios: lo que se arma es lo que está guardado');
  assert.deepEqual(Object.keys(datos.esquema).sort(), ['banners', 'cabecera', 'catalogo', 'franja', 'pagina', 'pie']);
  assert.deepEqual(datos.erroresEstilo, {});
  assert.equal(datos.plan.puede.portada, true);
  assert.equal(datos.plan.puede.colores, true);
  assert.equal(datos.plan.puede.fuentes, false, 'Acompañado no incluye tipografías a elección');
  assert.equal(datos.plan.titulos.fuentes, 'Tipografías a elección');
  assert.ok(html.includes('Cabecera') && html.includes('Pie de página'), 'la cabecera y el pie están fijos, arriba y abajo');
});

test('Diseñar: en el menú de Diseño hay una card que lleva al editor (también con un plan que no lo incluye)', async () => {
  const con = await tienda();
  assert.ok((await pagina(con, '/admin/diseno')).includes('href="/admin/disenar"'));
  const sin = await tienda('esencial');
  const html = await pagina(sin, '/admin/diseno');
  assert.ok(html.includes('href="/admin/disenar"') && html.includes('Ver qué incluye'));
});

test('Diseñar: con un plan que no incluye el diseño dinámico explica qué falta y no hay editor', async () => {
  const t = await tienda('esencial');
  const respuesta = await t.nav.pedir('/admin/disenar');
  assert.equal(respuesta.status, 200);
  const html = await respuesta.text();
  assert.ok(html.includes('Diseño dinámico'), 'dice qué función falta');
  assert.ok(!html.includes('data-disenar') && !html.includes('datos-disenar'));
});

test('Diseñar: una tienda que ordenaba sus secciones con el ajuste de antes las ve en ese orden, y sigue viéndose igual', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { portadaSecciones: 'destacados,banners' });
  const antes = await vidriera(t);
  const datos = datosDe(await pagina(t));
  assert.deepEqual(tipos(datos.bloques), ['destacados', 'banners', 'catalogo']);
  assert.deepEqual(tipos(datos.guardados), ['destacados', 'banners', 'catalogo']);
  assert.equal(await vidriera(t), antes, 'abrir el editor no cambia nada de la tienda');
});

test('Diseñar: sin sesión no se puede abrir ni guardar', async () => {
  const sinSesion = crearNavegador(`http://127.0.0.1:${puerto}`);
  const abrir = await sinSesion.pedir('/admin/disenar');
  assert.equal(abrir.status, 302);
  assert.equal(abrir.headers.get('location'), '/admin/ingresar');
  const guardar = await sinSesion.pedir('/admin/disenar', { method: 'POST', body: new URLSearchParams({ bloques: '[]' }) });
  assert.equal(guardar.status, 302);
});

test('Diseñar: la pantalla y sus scripts se corresponden (los ganchos que usan están en la página y los módulos no tienen errores)', async () => {
  const t = await tienda();
  const html = await pagina(t);
  const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'publico', 'disenar');
  const archivos = readdirSync(carpeta).filter((nombre) => nombre.endsWith('.js'));
  assert.ok(['editor.js', 'campos.js', 'paneles.js', 'lienzo.js', 'tema.js', 'colores.js', 'arrastre.js', 'dom.js', 'acciones.js', 'paleta.js', 'plantillas.js'].every((nombre) => archivos.includes(nombre)), archivos.join(', '));
  // Son módulos de navegador (con import): se revisa la sintaxis de cada uno como lo hace Node.
  for (const nombre of archivos) {
    const revision = spawnSync(process.execPath, ['--check', path.join(carpeta, nombre)], { encoding: 'utf8' });
    assert.equal(revision.status, 0, `${nombre}: ${revision.stderr}`);
  }
  const scripts = archivos.map((nombre) => readFileSync(path.join(carpeta, nombre), 'utf8')).join('\n');
  for (const gancho of ['data-disenar', 'data-lienzo', 'data-lista', 'data-vacio', 'data-paleta', 'data-paleta-caja', 'data-paleta-alternar', 'data-elementos', 'data-cabecera', 'data-pie', 'data-panel', 'data-panel-vacio', 'data-panel-campos', 'data-estado', 'data-bloques-json', 'data-estilo-json', 'data-anuncios', 'id="datos-disenar"',
    // Deshacer y rehacer, el aviso de lo que se hizo, el buscador de bloques, computadora o celular, las plantillas y los atajos.
    'data-deshacer', 'data-rehacer', 'data-aviso', 'data-aviso-texto', 'data-aviso-deshacer', 'data-buscar-bloque', 'data-sin-resultados', 'data-pantalla', 'data-abrir-plantillas',
    'data-plantillas-dialogo', 'data-plantillas-lista', 'data-plantilla-estilo', 'data-plantillas-cerrar', 'data-abrir-atajos', 'data-atajos-dialogo', 'data-atajos-cerrar', 'data-color-principal']) {
    assert.ok(html.includes(gancho), `la página tiene ${gancho}`);
    assert.ok(scripts.includes(gancho.replace(/^id="(.*)"$/, '$1')), `los scripts usan ${gancho}`);
  }
  assert.ok(html.includes('name="_csrf"') && html.includes('name="bloques"') && html.includes('name="estilo"'));
  // El servidor entrega los módulos tal cual (con el tipo JavaScript, para que el navegador los acepte).
  const modulo = await fetch(`http://127.0.0.1:${puerto}/disenar/editor.js`);
  assert.equal(modulo.status, 200);
  assert.match(modulo.headers.get('content-type'), /javascript/);
});

// ---------- Guardar ----------

test('guardar: la portada queda como la armó el cliente y la tienda la muestra en ese orden', async () => {
  const t = await tienda();
  const lista = [
    bloque('texto', { titulo: 'Hecho a mano', texto: 'Tandas chicas, con cariño.', alineacion: 'centro', colorFondo: 'marca', botonTexto: 'Ver todo', botonEnlace: '/categoria/ofertas' }),
    bloque('destacados', { titulo: 'Lo más pedido' }),
    CATALOGO,
    bloque('valores', { titulo1: 'Envíos', texto1: 'A todo el país' }),
  ];
  const respuesta = await guardarPedido(t, lista);
  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/admin/disenar');
  const html = await pagina(t);
  assert.ok(html.includes('guardamos tu diseño'));
  assert.deepEqual(tipos(await guardada(t)), ['texto', 'destacados', 'catalogo', 'valores']);
  assert.deepEqual(datosDe(html).bloques, lista.map((b) => ({ ...b, props: { ...BLOQUES[b.tipo].campos.reduce((p, c) => ({ ...p, [c.clave]: c.defecto ?? '' }), {}), ...b.props } })));

  const tienda_ = await vidriera(t);
  const lugar = (texto) => tienda_.indexOf(texto);
  assert.ok(lugar('Hecho a mano') > -1 && lugar('Lo más pedido') > -1 && lugar('Envíos') > -1, 'se ven los bloques');
  assert.ok(lugar('Hecho a mano') < lugar('Todos los productos') && lugar('Todos los productos') < lugar('A todo el país'), 'en el orden que se armó, con el catálogo en su lugar');
});

test('guardar: lo anterior queda para volver atrás, y volver a guardar lo mismo no cambia nada', async () => {
  const t = await tienda();
  const primera = [bloque('texto', { titulo: 'Primera' }), CATALOGO];
  assert.equal((await guardarPedido(t, primera)).status, 302);
  assert.equal((await leerPortada(db, t.tiendaId)).anterior.length, 3, 'lo que había (la portada de siempre) quedó como versión anterior');

  const segunda = [CATALOGO, bloque('texto', { titulo: 'Segunda' })];
  assert.equal((await guardarPedido(t, segunda)).status, 302);
  assert.equal((await leerPortada(db, t.tiendaId)).anterior[0].props.titulo, 'Primera');

  const igual = await guardarPedido(t, segunda);
  assert.equal(igual.status, 302);
  assert.ok((await pagina(t)).includes('No había cambios para guardar'));
  assert.equal((await leerPortada(db, t.tiendaId)).anterior[0].props.titulo, 'Primera', 'guardar lo mismo no pisa la versión anterior');
});

test('guardar: lo que manda el navegador se limpia: campos de más, espacios, entradas que no son bloques y el catálogo que falta', async () => {
  const t = await tienda();
  const respuesta = await t.nav.enviar('/admin/disenar', {
    bloques: JSON.stringify([
      { id: 't1', tipo: 'texto', props: { titulo: '  <b>Hola</b>\n  mundo ', evil: '<img src=x onerror=alert(1)>', texto: 'a'.repeat(400) } },
      'no soy un bloque',
      null,
      7,
    ]),
  });
  assert.equal(respuesta.status, 302);
  const guardado = await guardada(t);
  assert.deepEqual(tipos(guardado), ['texto', 'catalogo'], 'lo que no es un bloque se ignora y el catálogo se agrega al final');
  assert.equal(guardado[0].props.titulo, '<b>Hola</b> mundo', 'una línea, sin espacios de más (el HTML se escapa al dibujarlo)');
  assert.equal(guardado[0].props.texto.length, 400);
  assert.deepEqual(Object.keys(guardado[0].props).sort(), BLOQUES.texto.campos.map((c) => c.clave).sort(), 'solo los campos del bloque');
  const html = await vidriera(t);
  assert.ok(html.includes('&lt;b&gt;Hola&lt;/b&gt; mundo') && !html.includes('<b>Hola</b>') && !html.includes('onerror'));
});

test('guardar: una portada que el editor no puede armar (tipos que no existen, bloques de más) se rechaza entera y no se guarda nada', async () => {
  const t = await tienda();
  const rechazadas = [
    [[{ id: 'x', tipo: 'script', props: { html: '<script>alert(1)</script>' } }, CATALOGO], 'Ese tipo de bloque no existe'],
    [[bloque('ofertas', {}, 'o1'), bloque('ofertas', {}, 'o2'), CATALOGO], 'Solo puede haber uno'],
    [[...Array.from({ length: BLOQUES.texto.maximo + 2 }, (_, n) => bloque('texto', { titulo: `T${n}` }, `t${n}`)), CATALOGO], 'Solo puede haber'],
    [[CATALOGO, CATALOGO], 'Solo puede haber uno'],
  ];
  for (const [lista, mensaje] of rechazadas) {
    const respuesta = await guardarPedido(t, lista);
    assert.equal(respuesta.status, 400, mensaje);
    const datos = datosDe(await respuesta.text());
    assert.ok(datos.errores.some((e) => e.mensaje.includes(mensaje)), `${mensaje}: ${JSON.stringify(datos.errores)}`);
  }
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
  assert.deepEqual(tipos(await guardada(t)), ['banners', 'destacados', 'catalogo']);
});

test('guardar: un link peligroso vuelve marcado en su bloque, con lo armado intacto, y no se guarda nada', async () => {
  const t = await tienda();
  const lista = [bloque('texto', { titulo: 'Con link malo', botonTexto: 'Tocá', botonEnlace: 'javascript:alert(1)' }), CATALOGO];
  const respuesta = await guardarPedido(t, lista);
  assert.equal(respuesta.status, 400);
  const datos = datosDe(await respuesta.text());
  assert.deepEqual(datos.errores.map((e) => [e.id, e.tipo, e.campo]), [['texto-1', 'texto', 'botonEnlace']]);
  assert.ok(datos.errores[0].mensaje.length > 0);
  assert.equal(datos.bloques[0].props.titulo, 'Con link malo', 'lo que se estaba armando vuelve a la pantalla');
  assert.deepEqual(tipos(datos.guardados), ['banners', 'destacados', 'catalogo'], 'y lo guardado sigue siendo la portada de antes');
  assert.deepEqual(tipos(await guardada(t)), ['banners', 'destacados', 'catalogo']);
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
});

test('guardar: un pedido que no es una lista de bloques vuelve con un aviso y no cambia nada', async () => {
  const t = await tienda();
  for (const roto of ['{no es json', '', 'null', '{"a":1}', '"texto"', '7', 'true']) {
    const respuesta = await t.nav.enviar('/admin/disenar', { bloques: roto });
    assert.equal(respuesta.status, 302, roto);
    assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '', `${roto} no tiene que dejar la portada vacía`);
  }
  assert.ok((await pagina(t)).includes('No pudimos leer tu portada'));
  assert.deepEqual(tipos(await guardada(t)), ['banners', 'destacados', 'catalogo']);
  // y sin el campo, también
  const sinCampo = await t.nav.enviar('/admin/disenar', {});
  assert.equal(sinCampo.status, 302);
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
});

test('guardar: una lista vacía es válida: queda solo el catálogo', async () => {
  const t = await tienda();
  assert.equal((await guardarPedido(t, [])).status, 302);
  assert.deepEqual(tipos(await guardada(t)), ['catalogo']);
  assert.ok((await vidriera(t)).includes('Todos los productos'));
});

test('guardar: sin el token de seguridad se rechaza', async () => {
  const t = await tienda();
  const respuesta = await t.nav.pedir('/admin/disenar', { method: 'POST', body: new URLSearchParams({ bloques: JSON.stringify([bloque('texto', { titulo: 'Sin token' }), CATALOGO]) }) });
  assert.equal(respuesta.status, 403);
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
});

test('guardar: con un plan que no incluye el diseño dinámico no se guarda nada, aunque se arme el pedido a mano', async () => {
  const t = await tienda('esencial');
  const respuesta = await guardarPedido(t, [bloque('texto', { titulo: 'No debería' }), CATALOGO], '/admin/diseno');
  assert.equal(respuesta.status, 302);
  assert.ok((await pagina(t)).includes('no incluye el diseño dinámico'));
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
  assert.equal((await deshacerPortada({ db, tiendaId: t.tiendaId })).error, 'nada');
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/diseno' })).status, 302);
});

test('guardar: una tienda suspendida puede mirar pero no cambiar su portada', async () => {
  const t = await tienda();
  await db.prepare("UPDATE tiendas SET estado = 'suspendida' WHERE id = ?").run(t.tiendaId);
  assert.equal((await t.nav.pedir('/admin/disenar')).status, 200);
  const respuesta = await guardarPedido(t, [bloque('texto', { titulo: 'No debería' }), CATALOGO]);
  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/admin/inicio');
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
  assert.equal((await subirImagen(t)).status, 302, 'tampoco sube imágenes');
  assert.deepEqual(await filasDeImagenes(t), []);
});

test('guardar: la portada de una tienda no toca la de otra', async () => {
  const a = await tienda();
  const b = await tienda();
  assert.equal((await guardarPedido(a, [bloque('texto', { titulo: 'Solo de A' }), CATALOGO])).status, 302);
  assert.deepEqual(tipos(await guardada(b)), ['banners', 'destacados', 'catalogo']);
  assert.ok(!(await vidriera(b)).includes('Solo de A'));
  assert.ok((await vidriera(a)).includes('Solo de A'));
});

// ---------- Volver a la versión anterior ----------

test('versión anterior: vuelve a la de antes y volver a tocarlo deshace el deshacer', async () => {
  const t = await tienda();
  const nueva = [bloque('texto', { titulo: 'Nueva' }), CATALOGO];
  assert.equal((await guardarPedido(t, nueva)).status, 302);
  assert.equal(datosDe(await pagina(t)).hayAnterior, true);

  const volver = () => t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' });
  assert.equal((await volver()).status, 302);
  assert.deepEqual(tipos(await guardada(t)), ['banners', 'destacados', 'catalogo']);
  assert.ok((await pagina(t)).includes('Volvimos a la versión anterior'));
  assert.ok(!(await vidriera(t)).includes('Nueva'));

  assert.equal((await volver()).status, 302);
  assert.equal((await guardada(t))[0].props.titulo, 'Nueva', 'otra vez, y vuelve la que se había guardado');
  assert.ok((await vidriera(t)).includes('Nueva'));
});

test('versión anterior: sin una guardada avisa y no cambia nada', async () => {
  const t = await tienda();
  assert.equal(datosDe(await pagina(t)).hayAnterior, false);
  assert.equal((await t.nav.enviar('/admin/disenar/deshacer', {}, { desde: '/admin/disenar' })).status, 302);
  assert.ok((await pagina(t)).includes('Todavía no hay una versión anterior'));
  assert.equal((await leerAjustes(db, t.tiendaId)).portadaBloques, '');
  assert.deepEqual(await deshacerPortada({ db, tiendaId: t.tiendaId }), { error: 'nada' });
});

test('versión anterior: sin el token de seguridad se rechaza', async () => {
  const t = await tienda();
  assert.equal((await guardarPedido(t, [bloque('texto', { titulo: 'Algo' }), CATALOGO])).status, 302);
  const respuesta = await t.nav.pedir('/admin/disenar/deshacer', { method: 'POST', body: new URLSearchParams({}) });
  assert.equal(respuesta.status, 403);
  assert.equal((await guardada(t))[0].props.titulo, 'Algo');
});

test('versión anterior: dos guardados a la vez no se pisan (queda uno entero y el otro como versión anterior)', async () => {
  const t = await tienda();
  const a = [bloque('texto', { titulo: 'A' }), CATALOGO];
  const b = [CATALOGO, bloque('texto', { titulo: 'B' })];
  const resultados = await Promise.all([guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: a }), guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: b })]);
  assert.deepEqual(resultados.map((r) => r.cambio), [true, true]);
  const { bloques, anterior } = await leerPortada(db, t.tiendaId);
  const titulo = (lista) => lista.find((x) => x.tipo === 'texto').props.titulo;
  assert.deepEqual([titulo(bloques), titulo(anterior)].sort(), ['A', 'B']);
});

// ---------- Imágenes de los bloques ----------

test('imágenes: se suben al elegirlas, quedan anotadas y la portada las usa', async () => {
  const t = await tienda();
  const respuesta = await subirImagen(t, 1);
  assert.equal(respuesta.status, 200);
  const subida = await respuesta.json();
  assert.match(subida.archivo, /^[\w-]+\.webp$/);
  assert.ok(subida.url.includes(`/subidas/${t.tiendaId}/`) && subida.urlGrande.endsWith(subida.archivo));
  assert.ok(hayArchivo(t, subida.archivo));
  assert.deepEqual(await filasDeImagenes(t), [subida.archivo]);
  assert.equal(await esImagenDeLaTienda(db, t.tiendaId, subida.archivo), true);

  const lista = [bloque('imagen_texto', { imagen: subida.archivo, titulo: 'Conocé el taller', lado: 'derecha' }), CATALOGO];
  assert.equal((await guardarPedido(t, lista)).status, 302);
  const datos = datosDe(await pagina(t));
  assert.equal(datos.bloques[0].props.imagen, subida.archivo);
  assert.deepEqual(datos.urlsImagenes, { [subida.archivo]: subida.url }, 'la pantalla sabe dónde está la imagen de cada bloque');
  const html = await vidriera(t);
  assert.ok(html.includes(subida.archivo) && html.includes('Conocé el taller'));
});

test('imágenes: un archivo que no es una imagen, sin token, sin plan o sin sesión no se acepta', async () => {
  const t = await tienda();
  const texto = await t.nav.enviarArchivos('/admin/disenar/imagen', { imagen: { contenido: Buffer.from('esto no es una imagen'), nombre: 'nota.png' } }, { desde: '/admin/disenar' });
  assert.equal(texto.status, 422);
  assert.ok((await texto.json()).error.length > 0);

  const vacio = await t.nav.enviarArchivos('/admin/disenar/imagen', {}, { desde: '/admin/disenar' });
  assert.equal(vacio.status, 400);

  const formulario = new FormData();
  formulario.set('imagen', new Blob([otraFoto(2)]), 'foto.png');
  const sinToken = await t.nav.pedir('/admin/disenar/imagen', { method: 'POST', body: formulario });
  assert.equal(sinToken.status, 403);
  assert.ok((await sinToken.json()).error.length > 0, 'responde JSON, no una página');

  const sinPlan = await tienda('esencial');
  const rechazada = await sinPlan.nav.enviarArchivos('/admin/disenar/imagen', { imagen: { contenido: otraFoto(3), nombre: 'foto.png' } }, { desde: '/admin/diseno' });
  assert.equal(rechazada.status, 403);
  assert.deepEqual(await filasDeImagenes(sinPlan), []);

  const sinSesion = new FormData();
  sinSesion.set('imagen', new Blob([otraFoto(4)]), 'foto.png');
  const anonima = await fetch(`http://127.0.0.1:${puerto}/admin/disenar/imagen`, { method: 'POST', body: sinSesion, redirect: 'manual' });
  assert.equal(anonima.status, 302);
  assert.deepEqual(await filasDeImagenes(t), [], 'nada de lo rechazado quedó guardado');
});

test('imágenes: una tienda no puede usar en sus bloques la imagen de otra, ni un archivo cualquiera', async () => {
  const a = await tienda();
  const b = await tienda();
  const deA = await imagenSubida(a, 5);
  for (const archivo of [deA, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.webp']) {
    const respuesta = await guardarPedido(b, [bloque('imagen_texto', { imagen: archivo, titulo: 'Robada' }), CATALOGO]);
    assert.equal(respuesta.status, 400, archivo);
    const datos = datosDe(await respuesta.text());
    assert.deepEqual(datos.errores.map((e) => [e.tipo, e.campo]), [['imagen_texto', 'imagen']]);
  }
  assert.equal(await esImagenDeLaTienda(db, b.tiendaId, deA), false);
  assert.equal((await leerAjustes(db, b.tiendaId)).portadaBloques, '');
  assert.equal((await guardarPedido(a, [bloque('imagen_texto', { imagen: deA, titulo: 'Mía' }), CATALOGO])).status, 302, 'la dueña sí');
  for (const raro of ['../../etc/passwd', 'x.php', 'foto.png', '<img src=x>']) {
    assert.equal((await guardarPedido(b, [bloque('imagen_texto', { imagen: raro }), CATALOGO])).status, 400, raro);
  }
});

test('imágenes: hay un tope de imágenes sin usar por tienda', async () => {
  const t = await tienda();
  for (let n = 0; n < MAX_IMAGENES; n++) await db.prepare('INSERT INTO portada_imagenes (tienda_id, archivo) VALUES (?, ?)').run(t.tiendaId, `relleno-${n}.webp`);
  const respuesta = await subirImagen(t, 6);
  assert.equal(respuesta.status, 409);
  assert.ok((await respuesta.json()).error.length > 0);
  assert.equal((await filasDeImagenes(t)).length, MAX_IMAGENES);
  // pasada la hora de gracia, las que nadie usa se limpian y se puede seguir subiendo
  await envejecerImagenes(t);
  assert.equal((await subirImagen(t, 7)).status, 200);
  assert.equal((await filasDeImagenes(t)).length, 1);
});

test('imágenes: se borran las que ya no usa ni la portada actual ni la anterior, pero no las recién subidas', async () => {
  const t = await tienda();
  const usada = await imagenSubida(t, 11);
  const deAntes = await imagenSubida(t, 12);
  const sobrante = await imagenSubida(t, 13);
  const reciente = await imagenSubida(t, 14);
  assert.deepEqual(new Set(await filasDeImagenes(t)), new Set([usada, deAntes, sobrante, reciente]));

  // la que usa la portada de ahora y la que usaba la anterior se conservan
  await guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: [bloque('imagen_texto', { imagen: deAntes }), CATALOGO] });
  await guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: [bloque('imagen_texto', { imagen: usada }), CATALOGO] });
  assert.deepEqual(new Set(imagenesDeBloques((await leerPortada(db, t.tiendaId)).anterior)), new Set([deAntes]));

  // todas recién subidas: no se borra ninguna, aunque nadie la use (puede estar esperando que se guarde)
  assert.equal(await limpiarImagenes({ db, dirSubidas, tiendaId: t.tiendaId }), 0);
  assert.ok([usada, deAntes, sobrante, reciente].every((archivo) => hayArchivo(t, archivo)));

  // pasada la hora, se va la que no usa nadie; las otras dos quedan
  await envejecerImagenes(t);
  assert.equal(await limpiarImagenes({ db, dirSubidas, tiendaId: t.tiendaId }), 2);
  assert.deepEqual(new Set(await filasDeImagenes(t)), new Set([usada, deAntes]));
  assert.ok(hayArchivo(t, usada) && hayArchivo(t, deAntes));
  assert.ok(!hayArchivo(t, sobrante) && !hayArchivo(t, reciente), 'se borran los archivos, no solo las filas');
  assert.ok(![sobrante, reciente].some((archivo) => existsSync(path.join(dirSubidas, String(t.tiendaId), archivo.replace('.webp', '-m.webp')))), 'ni sus miniaturas');

  // al dejar de usar la portada una imagen y salir de la versión anterior, también se limpia
  await guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: [CATALOGO] });
  await guardarPortada({ db, dirSubidas, tiendaId: t.tiendaId, bloques: [bloque('texto', { titulo: 'Sin imágenes' }), CATALOGO] });
  await envejecerImagenes(t);
  await limpiarImagenes({ db, dirSubidas, tiendaId: t.tiendaId });
  assert.deepEqual(await filasDeImagenes(t), []);
  assert.ok(!hayArchivo(t, usada) && !hayArchivo(t, deAntes));
});

test('imágenes: limpiar las de una tienda no toca las de otra', async () => {
  const a = await tienda();
  const b = await tienda();
  const deA = await imagenSubida(a, 21);
  const deB = await imagenSubida(b, 22);
  await envejecerImagenes(a);
  await envejecerImagenes(b);
  assert.equal(await limpiarImagenes({ db, dirSubidas, tiendaId: a.tiendaId }), 1);
  assert.ok(!hayArchivo(a, deA));
  assert.ok(hayArchivo(b, deB));
  assert.deepEqual(await filasDeImagenes(b), [deB]);
});

// ---------- Texto de la portada ----------

test('la portada guardada es la misma que se arma: textoDeBloques y bloquesDeAjustes son inversas', async () => {
  const t = await tienda();
  const lista = [bloque('valores', { titulo: 'Por qué elegirnos', titulo1: 'Uno', texto1: 'Primero' }), CATALOGO, bloque('ofertas', { titulo: 'Ofertas de hoy' })];
  assert.equal((await guardarPedido(t, lista)).status, 302);
  const guardado = await guardada(t);
  assert.equal(textoDeBloques(guardado), (await leerAjustes(db, t.tiendaId)).portadaBloques);
  assert.deepEqual(tipos(guardado), ['valores', 'catalogo', 'ofertas']);
});
