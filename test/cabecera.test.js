import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { validarAjustes, leerAjustes, actualizarAjustes, LOGO_ALTO } from '../src/diseno.js';
import { crearNavegador, pedirConHost } from './ayudantes.js';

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

const AJUSTES = { colorPrincipal: '#0a3d62', franjaTexto: '', ordenCatalogo: 'nombre', whatsapp: '', instagram: '', facebook: '', tiktok: '', emailContacto: '', direccion: '' };

// Una tienda con tres categorías de primer nivel (una con subcategorías), todas con productos visibles.
async function tiendaConCategorias(slug) {
  const { tienda, clave } = await crearTienda(db, { nombre: slug, email: `${slug}@ejemplo.com` });
  const { productos } = interpretarHoja([
    ['SKU', 'Nombre', 'Precio', 'Stock', 'Categorías'],
    ['R-1', 'Remera', 10000, 5, 'Ropa > Remeras'],
    ['P-1', 'Pelota', 20000, 5, 'Deportes'],
    ['A-1', 'Auriculares', 30000, 5, 'Tecnología'],
  ]);
  await aplicarImportacion(db, tienda.id, productos);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  const raiz = Object.fromEntries((await db.prepare('SELECT id, nombre FROM categorias WHERE tienda_id = ? AND padre_id IS NULL').all(tienda.id)).map((c) => [c.nombre, c.id]));
  return { nav, tiendaId: tienda.id, raiz, slug };
}

const vidriera = (slug, ruta = '/') => pedirConHost(puerto, `${slug}.localhost`, ruta);
// Las categorías que aparecen en la barra de arriba (no las del pie ni las del catálogo).
const enBarra = (html) => [...(html.match(/<nav class="navegacion"[\s\S]*?<\/nav>/)?.[0] ?? '').matchAll(/<li class="navegacion-item[^"]*">\s*<a href="[^"]*">([^<]+)/g)].map((m) => m[1].trim());

test('el logo se elige con una barra de 32 a 112 px: el "Grande" de antes (56 px) queda justo a la mitad de lo que puede medir', () => {
  assert.deepEqual([LOGO_ALTO.min, LOGO_ALTO.defecto, LOGO_ALTO.max], [32, 40, 112]);
  assert.equal(LOGO_ALTO.max / 2, 56);
  // Los tres tamaños de antes siguen cayendo en un paso de la barra.
  for (const alto of [32, 40, 56]) assert.equal((alto - LOGO_ALTO.min) % LOGO_ALTO.paso, 0, `${alto} px`);
});

test('validarAjustes: el estilo del menú y el tamaño del logo se validan, y si no vienen el ajuste no se toca', () => {
  const bien = validarAjustes({ ...AJUSTES, menuEstilo: 'desplegable', logoTamano: '112' });
  assert.deepEqual(bien.errores, {});
  assert.equal(bien.ajustes.menuEstilo, 'desplegable');
  assert.equal(bien.ajustes.logoTamano, 112, 'un número, no un texto');
  // Los dos extremos de la barra valen; también cuando llega como número (el editor Diseñar lo manda así).
  assert.equal(validarAjustes({ ...AJUSTES, logoTamano: String(LOGO_ALTO.min) }).ajustes.logoTamano, 32);
  assert.equal(validarAjustes({ ...AJUSTES, logoTamano: 72 }).ajustes.logoTamano, 72);

  const mal = validarAjustes({ ...AJUSTES, menuEstilo: 'flotante', logoTamano: '113' });
  assert.ok(mal.errores.menuEstilo && mal.errores.logoTamano);
  assert.match(mal.errores.logoTamano, /Elegí un valor entre 32 y 112/);
  // Fuera de la barra, vacío, con decimales, en otra notación o con los nombres de antes: no vale.
  for (const raro of ['31', '0', '', '  ', '56.5', '5e1', '0x38', '-40', 'grande', 'mediano', '__proto__', ['56', '60'], null]) {
    assert.ok(validarAjustes({ ...AJUSTES, logoTamano: raro }).errores.logoTamano, String(raro));
  }
  // Prototipos y claves raras no valen como opción.
  assert.ok(validarAjustes({ ...AJUSTES, menuEstilo: 'constructor' }).errores.menuEstilo);

  // Un formulario que no trae estos campos (como los de antes) no los cambia.
  const sin = validarAjustes(AJUSTES);
  assert.deepEqual(sin.errores, {});
  assert.equal('menuEstilo' in sin.ajustes, false);
  assert.equal('logoTamano' in sin.ajustes, false);
});

test('por defecto el menú es una barra con todas las categorías y el logo mide 40 px', async () => {
  const { nav, slug, raiz } = await tiendaConCategorias('cabdefecto');
  const html = (await vidriera(slug)).cuerpo;
  assert.match(html, /<header class="cabecera" data-menu="barra">/);
  assert.match(html, /--logo-alto: 40px/);
  assert.deepEqual(enBarra(html).sort(), ['Deportes', 'Ropa', 'Tecnología']);
  // Y en el panel están todas marcadas.
  const panel = await (await nav.pedir('/admin/diseno')).text();
  for (const id of Object.values(raiz)) assert.match(panel, new RegExp(`name="menuCategorias" value="${id}"[^>]*checked`));
  assert.match(panel, /name="menuEstilo" value="barra" checked/);
  assert.match(panel, /<input type="range" id="logoTamano" name="logoTamano" min="32" max="112" step="2" value="40"/);
  assert.match(panel, /style="--logo-prev: 40px"/, 'la vista previa arranca con el mismo alto');
  assert.doesNotMatch(panel, /type="radio" name="logoTamano"/, 'ya no son tres opciones');
});

test('desde Diseño se elige el estilo del menú, el logo y qué categorías van arriba; el pie las sigue mostrando todas', async () => {
  const { nav, slug, raiz, tiendaId } = await tiendaConCategorias('cabelegida');
  const respuesta = await nav.enviarArchivos('/admin/diseno', {
    ...AJUSTES,
    menuEstilo: 'desplegable',
    logoTamano: '112',
    menuCategoriasEnviado: '1',
    menuCategorias: [String(raiz.Ropa), String(raiz.Deportes)],
  }, { desde: '/admin/diseno' });
  assert.equal(respuesta.status, 302);

  const ajustes = await leerAjustes(db, tiendaId);
  assert.equal(ajustes.menuEstilo, 'desplegable');
  assert.equal(ajustes.logoTamano, 112);

  const html = (await vidriera(slug)).cuerpo;
  assert.match(html, /<header class="cabecera" data-menu="desplegable">/);
  assert.match(html, /--logo-alto: 112px/);
  assert.deepEqual(enBarra(html).sort(), ['Deportes', 'Ropa'], 'Tecnología no está en el menú');
  const cabecera = html.slice(html.indexOf('<header'), html.indexOf('</header>'));
  assert.doesNotMatch(cabecera, /Tecnología/, 'tampoco en el menú del celular ni en el desplegable');
  assert.match(html.slice(html.indexOf('<footer')), /Tecnología/, 'el pie muestra todas');

  // La pantalla de Diseño lo recuerda.
  const panel = await (await nav.pedir('/admin/diseno')).text();
  assert.match(panel, /name="menuEstilo" value="desplegable" checked/);
  assert.match(panel, /name="logoTamano" min="32" max="112" step="2" value="112"/);
  assert.match(panel, /<output for="logoTamano" data-lectura="logoTamano">112 px de alto<\/output>/);
  assert.match(panel, /aria-valuetext="112 px de alto"/, 'un lector de pantalla lee lo mismo que se ve');
  assert.match(panel, new RegExp(`value="${raiz.Tecnología}"[^>]*data-categoria-menu data-nombre="Tecnología">`), 'sin marcar');
  assert.doesNotMatch(panel, new RegExp(`value="${raiz.Tecnología}"[^>]*checked`));
});

test('un tamaño de logo que la barra no permite vuelve marcado en su campo y no se guarda nada', async () => {
  const { nav, tiendaId } = await tiendaConCategorias('cabinvalida');
  const respuesta = await nav.enviarArchivos('/admin/diseno', { ...AJUSTES, colorPrincipal: '#ff0000', logoTamano: '500' }, { desde: '/admin/diseno' });
  assert.equal(respuesta.status, 400);
  const html = await respuesta.text();
  assert.match(html, /Elegí un valor entre 32 y 112/);
  assert.match(html, /name="logoTamano" min="32" max="112" step="2" value="40"/, 'la barra vuelve al tamaño de siempre');
  const ajustes = await leerAjustes(db, tiendaId);
  assert.deepEqual([ajustes.logoTamano, ajustes.colorPrincipal], [40, '#1a1a1a'], 'no se guardó nada, ni el color que venía bien');
});

test('la migración 029 pasa el tamaño del logo de nombres a px, también en los diseños guardados y en la versión anterior', async () => {
  const base = await abrirBase(':memory:');
  const migracion = readFileSync(new URL('../src/migraciones/029_logo_tamano_en_px.sql', import.meta.url), 'utf8');
  const ids = [];
  for (const [n, alto] of [['a', 32], ['b', 40], ['c', 56]]) {
    const { tienda } = await crearTienda(base, { nombre: `Vieja ${n}`, email: `vieja-${n}@ejemplo.com` });
    await actualizarAjustes(base, tienda.id, { logoTamano: alto });
    ids.push(tienda.id);
  }
  // Se vuelve a como estaba la base antes de esa migración: el tamaño con su nombre (chico, mediano o grande).
  await base.exec(`
    ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano DROP DEFAULT;
    ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano TYPE TEXT USING (CASE logo_tamano WHEN 32 THEN 'chico' WHEN 56 THEN 'grande' ELSE 'mediano' END);
    ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano SET DEFAULT 'mediano';
    ALTER TABLE ajustes_tienda ADD CONSTRAINT ajustes_tienda_logo_tamano_check CHECK (logo_tamano IN ('chico', 'mediano', 'grande'))`);
  assert.deepEqual((await base.prepare('SELECT logo_tamano AS t FROM ajustes_tienda ORDER BY tienda_id').all()).map((f) => f.t), ['chico', 'mediano', 'grande']);
  const guardado = (nombre) => JSON.stringify({ colorPrincipal: '#336699', logoTamano: nombre, menuEstilo: 'barra' });
  await base.prepare("INSERT INTO disenos_guardados (tienda_id, modo, ajustes) VALUES (?, 'manual', ?)").run(ids[2], guardado('grande'));
  await base.prepare('INSERT INTO portada_anterior (tienda_id, bloques, ajustes) VALUES (?, ?, ?)').run(ids[0], '[]', guardado('chico'));
  // Una versión anterior de cuando Diseñar solo manejaba los bloques (sin ajustes) no se toca.
  await base.prepare("INSERT INTO portada_anterior (tienda_id, bloques, ajustes) VALUES (?, '[]', '')").run(ids[1]);

  await base.exec(migracion);

  assert.deepEqual(await Promise.all(ids.map(async (id) => (await leerAjustes(base, id)).logoTamano)), [32, 40, 56], 'cada tienda sigue con el logo que tenía');
  const json = async (tabla) => Object.fromEntries((await base.prepare(`SELECT tienda_id AS id, ajustes FROM ${tabla}`).all()).map((f) => [f.id, f.ajustes]));
  assert.deepEqual(JSON.parse((await json('disenos_guardados'))[ids[2]]), { colorPrincipal: '#336699', logoTamano: 56, menuEstilo: 'barra' });
  assert.deepEqual(JSON.parse((await json('portada_anterior'))[ids[0]]), { colorPrincipal: '#336699', logoTamano: 32, menuEstilo: 'barra' });
  assert.equal((await json('portada_anterior'))[ids[1]], '');
  // La columna ya no es de nombres: acepta cualquier alto de la barra y las tiendas nuevas arrancan en 40.
  await base.prepare('UPDATE ajustes_tienda SET logo_tamano = 112 WHERE tienda_id = ?').run(ids[0]);
  const { tienda: nueva } = await crearTienda(base, { nombre: 'Nueva', email: 'nueva@ejemplo.com' });
  await base.prepare('INSERT INTO ajustes_tienda (tienda_id) VALUES (?)').run(nueva.id);
  assert.deepEqual([(await leerAjustes(base, ids[0])).logoTamano, (await leerAjustes(base, nueva.id)).logoTamano], [112, 40]);
});

test('si el formulario no avisa que envió las categorías, no se toca cuáles van en el menú (aunque no haya casillas marcadas)', async () => {
  const { nav, slug, raiz } = await tiendaConCategorias('cabsinmarca');
  await nav.enviarArchivos('/admin/diseno', { ...AJUSTES, menuCategoriasEnviado: '1', menuCategorias: [String(raiz.Ropa)] }, { desde: '/admin/diseno' });
  assert.deepEqual(enBarra((await vidriera(slug)).cuerpo), ['Ropa']);
  // Un envío sin ese campo (como los formularios de antes) deja todo como estaba.
  await nav.enviarArchivos('/admin/diseno', { ...AJUSTES, colorPrincipal: '#111111' }, { desde: '/admin/diseno' });
  assert.deepEqual(enBarra((await vidriera(slug)).cuerpo), ['Ropa']);
  // Desmarcar todas es válido: no queda barra ni botón de menú.
  await nav.enviarArchivos('/admin/diseno', { ...AJUSTES, menuCategoriasEnviado: '1' }, { desde: '/admin/diseno' });
  const html = (await vidriera(slug)).cuerpo;
  assert.deepEqual(enBarra(html), []);
  assert.doesNotMatch(html, /data-menu-movil/);
});

test('no se puede cambiar el menú de otra tienda mandando sus ids', async () => {
  const una = await tiendaConCategorias('cabuna');
  const otra = await tiendaConCategorias('cabotra');
  await una.nav.enviarArchivos('/admin/diseno', {
    ...AJUSTES,
    menuCategoriasEnviado: '1',
    menuCategorias: [String(una.raiz.Ropa), String(otra.raiz.Ropa), String(otra.raiz.Deportes), 'no-es-un-numero', '1e3'],
  }, { desde: '/admin/diseno' });
  assert.deepEqual(enBarra((await vidriera(otra.slug)).cuerpo).sort(), ['Deportes', 'Ropa', 'Tecnología'], 'la otra tienda sigue igual');
  assert.deepEqual(enBarra((await vidriera(una.slug)).cuerpo), ['Ropa']);
});

test('el menú de la tienda no se superpone con los íconos: la barra recorta y tienda.js junta lo que no entra en "Más"', () => {
  const css = readFileSync(new URL('../src/publico/tienda.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../src/publico/tienda.js', import.meta.url), 'utf8');
  assert.match(css, /\.navegacion \{ flex: 1; min-width: 0; overflow: hidden; \}/, 'la barra no pasa de su lugar');
  assert.match(css, /\.navegacion-item \{ position: relative; flex-shrink: 0; \}/);
  assert.match(css, /\.navegacion\.ajustada \{ overflow: visible; \}/);
  assert.match(js, /function menuDeCategorias\(\)/);
  assert.match(js, /new ResizeObserver\(siguiente\)/, 'se recalcula al cambiar el tamaño de la ventana');
  assert.match(js, /^menuDeCategorias\(\);$/m, 'se ejecuta');
});
