// "Descargar plantilla" (plantilla-css.js y GET /admin/diseno/plantilla.zip): el HTML de la tienda, limpio y enlazado, para escribir un CSS propio.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { actualizarAjustes } from '../src/diseno.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { prepararHtml } from '../src/plantilla-css.js';
import { atributosDelBody, clasesPorPagina, leerVariables, puntosDeCorte } from '../src/instrucciones-ia.js';
import { guardarRecurso } from '../src/recursos-css.js';
import { MAX_CSS_PROPIO } from '../src/diseno-por-plan.js';
import { crearNavegador } from './ayudantes.js';

let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

const CSS = '.boton { border-radius: 0; }\n.tarjeta-producto .nombre { letter-spacing: .04em; }';

async function tienda({ nivel = 'a_medida', productos = true, css = CSS } = {}) {
  contador++;
  const slug = `plantilla-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: funcionesDePreset(nivel) });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  await actualizarAjustes(db, creada.id, { cssPropio: css, colorPrincipal: '#9a3412' });
  await db.prepare('UPDATE tiendas SET codigo_cabecera = ?, codigo_pie = ? WHERE id = ?').run('<script>window.pixelCabecera = 1</script>', '<script>window.pixelPie = 1</script>', creada.id);
  if (productos) {
    const { productos: lista } = interpretarHoja([['SKU', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 10], ['MATE', 'Mate', 2500, 10]]);
    await aplicarImportacion(db, creada.id, lista);
    await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Taza'").run(creada.id);
  }
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, slug, tiendaId: creada.id };
}
const descargar = async (t) => {
  const respuesta = await t.nav.pedir('/admin/diseno/plantilla.zip');
  return { respuesta, archivos: respuesta.status === 200 ? Object.fromEntries(Object.entries(unzipSync(new Uint8Array(await respuesta.arrayBuffer()))).map(([n, b]) => [n, strFromU8(b)])) : null };
};

// ---------- prepararHtml ----------

test('prepararHtml: sin scripts, con las hojas locales, el CSS propio al final y los links completos', () => {
  const entrada = `<!doctype html>
<html><head>
<link rel="canonical" href="http://x/">
<link rel="stylesheet" href="/tienda.css">
<link rel="stylesheet" href="/tema-maqueta.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
<style>:root{--acento:#123456}\n.mio{color:red}</style>
<script>window.a = 1</script><script src="/tienda.js" defer></script>
</head><body style="background-image: url(/subidas/1/fondo.webp)">
<a href="/">Inicio</a> <a href="/producto/taza">Taza</a> <a href="/categoria/tazas?x=1&amp;y=2">Tazas</a>
<img src="/subidas/1/a-m.webp" srcset="/subidas/1/a-s.webp 128w, /subidas/1/a-m.webp 540w" alt="">
<img src="//cdn.ejemplo.com/b.png" alt=""><img src="https://otra.com/c.png" alt="">
<script type="application/ld+json">{"@type":"Product"}</script>
<span>PIXEL</span></body></html>`;
  const html = prepararHtml(entrada, {
    origen: 'https://mitienda.com',
    locales: { '/': 'portada.html', '/producto/taza': 'producto.html', '/categoria/tazas?x=1&y=2': 'catalogo.html' },
    quitar: ['.mio{color:red}', 'PIXEL', ''],
    titulo: 'Casa Uno',
  });
  assert.match(html, /^<!doctype html>\n<!-- Plantilla de Casa Uno/i);
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /canonical/);
  assert.doesNotMatch(html, /\.mio|PIXEL/, 'lo que se pidió quitar no queda');
  assert.match(html, /<link rel="stylesheet" href="tienda\.css">/);
  assert.match(html, /<link rel="stylesheet" href="tema-maqueta\.css">/);
  assert.match(html, /<link rel="stylesheet" href="mi-estilo\.css">\n<\/head>/);
  assert.match(html, /href="https:\/\/fonts\.googleapis\.com\/css2\?family=Inter"/, 'lo externo no se toca');
  assert.match(html, /<a href="portada\.html">Inicio<\/a> <a href="producto\.html">Taza<\/a> <a href="catalogo\.html">Tazas<\/a>/);
  assert.match(html, /src="https:\/\/mitienda\.com\/subidas\/1\/a-m\.webp"/);
  assert.match(html, /srcset="https:\/\/mitienda\.com\/subidas\/1\/a-s\.webp 128w, https:\/\/mitienda\.com\/subidas\/1\/a-m\.webp 540w"/);
  assert.match(html, /src="\/\/cdn\.ejemplo\.com\/b\.png"/, 'una dirección sin protocolo no es de la tienda');
  assert.match(html, /url\(https:\/\/mitienda\.com\/subidas\/1\/fondo\.webp\)/);
  assert.match(html, /--acento:#123456/, 'los colores de la tienda se quedan');
});

// ---------- La ruta ----------

test('la plantilla trae las tres páginas, las hojas de estilo, tu CSS y el LEEME', async () => {
  const t = await tienda();
  const { respuesta, archivos } = await descargar(t);
  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.headers.get('content-type'), 'application/zip');
  assert.match(respuesta.headers.get('content-disposition'), new RegExp(`^attachment; filename="?plantilla-${t.slug}\\.zip"?$`));
  assert.deepEqual(Object.keys(archivos).sort(), ['INSTRUCCIONES-IA.md', 'LEEME.txt', 'catalogo.html', 'mi-estilo.css', 'portada.html', 'producto.html', 'tienda.css']);

  const origen = `http://${t.slug}.localhost:${puerto}`;
  for (const pagina of ['portada.html', 'catalogo.html', 'producto.html']) {
    const html = archivos[pagina];
    assert.match(html, /<header class="cabecera"/, pagina);
    assert.match(html, /<footer class="pie"/, pagina);
    assert.match(html, /href="tienda\.css"/, pagina);
    assert.match(html, /<link rel="stylesheet" href="mi-estilo\.css">\n<\/head>/, pagina);
    assert.doesNotMatch(html, /<script/i, `${pagina}: sin scripts`);
    assert.doesNotMatch(html, /pixelCabecera|pixelPie/, `${pagina}: sin los códigos de seguimiento`);
    assert.doesNotMatch(html, /letter-spacing: \.04em/, `${pagina}: el CSS propio va aparte`);
    assert.match(html, /--acento:\s*#9a3412/i, `${pagina}: los colores de la tienda siguen`);
    assert.doesNotMatch(html, /(?:href|src)="\/(?!\/)/, `${pagina}: no quedan direcciones que empiecen con /`);
  }
  assert.match(archivos['portada.html'], /class="[^"]*seccion-destacados/);
  assert.match(archivos['catalogo.html'], /class="[^"]*tarjeta-producto/);
  assert.match(archivos['producto.html'], /class="[^"]*precio-grande/);
  // Las páginas del .zip se enlazan entre sí; lo demás va a la tienda.
  assert.match(archivos['portada.html'], /href="producto\.html"/);
  assert.match(archivos['portada.html'], /href="catalogo\.html"|href="portada\.html"/);
  assert.ok(archivos['portada.html'].includes(`${origen}/`), 'los otros links van a la tienda de verdad');

  assert.equal(archivos['mi-estilo.css'], `${CSS}\n`);
  assert.match(archivos['tienda.css'], /--acento/);
  assert.match(archivos['LEEME.txt'], new RegExp(`PLANTILLA DE CASA ${contador}`));
  assert.match(archivos['LEEME.txt'], /Cargar un archivo \.css/);
  assert.match(archivos['LEEME.txt'], /INSTRUCCIONES-IA\.md/);
  assert.doesNotMatch(archivos['LEEME.txt'], /\.tarjeta-producto/, 'el LEEME es para personas: la guía de clases está en las instrucciones');
});

test('INSTRUCCIONES-IA.md: las reglas, el tope vigente, los datos de ESTA tienda y los archivos subidos', async () => {
  const t = await tienda();
  const recurso = await guardarRecurso(dirSubidas, t.tiendaId, { buffer: Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(40)]), nombreOriginal: 'Mi Letra.woff2' });
  const { archivos } = await descargar(t);
  const md = archivos['INSTRUCCIONES-IA.md'];
  assert.match(md, new RegExp(`^# Instrucciones para la IA: CSS propio de Casa ${contador}`));
  // Reglas duras: las mismas que valida el servidor, con el tope de verdad.
  assert.match(md, new RegExp(`\\*\\*Máximo ${MAX_CSS_PROPIO.toLocaleString('es-AR').replace('.', '\\.')} caracteres\\*\\*`));
  for (const regla of ['@import', '@charset', 'expression(', 'javascript:', 'Ninguna `<`', 'https://', 'Solo CSS']) assert.ok(md.includes(regla), `regla: ${regla}`);
  // El método: poco CSS, variables primero, y no leer tienda.css entero.
  assert.match(md, /poco CSS, bien puesto/);
  assert.match(md, /Primero, variables/);
  assert.match(md, /No la leas entera/);
  assert.match(md, /grep -n "tarjeta-producto" tienda\.css/);
  // Lo que no hay que romper y cómo entregar.
  assert.match(md, /No ocultes/);
  assert.match(md, /prefers-reduced-motion/);
  assert.match(md, /Entrega:\*\* el contenido completo y final de `mi-estilo\.css`/);
  // Datos de esta tienda: su color principal, clases que de verdad existen, puntos de corte de la hoja y el CSS que ya tiene.
  assert.match(md, /`--acento: #9a3412`/);
  assert.match(md, /`--radio: 14px`/);
  assert.match(md, /\*\*En todas las páginas:\*\*[^\n]*`cabecera`/);
  assert.match(md, /\*\*Solo en `catalogo\.html`:\*\*/);
  assert.match(md, /`tarjeta-producto`/);
  assert.match(md, /@media \(max-width: 640px\)/);
  assert.match(md, /Partí de él y no pierdas lo que ya funciona/);
  // Los archivos subidos, con su link y su código.
  assert.ok(md.includes(recurso.url));
  assert.match(md, /@font-face \{/);
});

test('instrucciones-ia: variables, puntos de corte, clases y atributos salen de lo que la tienda tiene', () => {
  const css = '/* x */\n:root {\n  --acento: #18181b; /* c */\n  --fondo: #fff;\n  --e1: 4px; --t-sm: .875rem;\n  --radio: 14px;\n}\n@media (max-width: 640px) { a { b: c } } @media (min-width: 760px) { a { b: c } } @media (hover: hover) { a {} } @media (max-width: 640px) { d {} }';
  const html = '<html><head><style>:root { --acento: #9a3412; --logo-alto: 40px; --fuente-titulos: "Playfair Display", serif; }</style></head><body data-tarjeta="borde" data-x class="js-anima a"><div class="b c">1</div></body></html>';
  const { propias, deSiempre } = leerVariables(css, html);
  assert.deepEqual(propias, [['--acento', '#9a3412'], ['--fuente-titulos', '"Playfair Display", serif']], 'las propias de la tienda, sin el ruido (--logo-alto)');
  assert.deepEqual(deSiempre, [['--fondo', '#fff'], ['--radio', '14px']], 'las de siempre, sin las propias, sin los comentarios y sin la escala de espacios');
  assert.deepEqual(puntosDeCorte(css), [640, 760]);
  assert.deepEqual(atributosDelBody(html), ['data-tarjeta="borde"', 'data-x']);
  assert.deepEqual(atributosDelBody('<body class="x">'), []);
  const { comunes, propias: porPagina } = clasesPorPagina([
    { archivo: 'uno.html', html: '<head class="no"></head><body><p class="a b js-anima"></p><i class="solo-uno"></i></body>' },
    { archivo: 'dos.html', html: '<body><p class="b a"></p><i class="solo-dos"></i></body>' },
  ]);
  assert.deepEqual(comunes, ['a', 'b']);
  assert.deepEqual(porPagina, [{ archivo: 'uno.html', clases: ['solo-uno'] }, { archivo: 'dos.html', clases: ['solo-dos'] }]);
});

test('sin CSS propio, mi-estilo.css viene vacío con una guía; sin productos no hay ficha', async () => {
  const t = await tienda({ css: '', productos: false });
  const { archivos } = await descargar(t);
  assert.deepEqual(Object.keys(archivos).sort(), ['INSTRUCCIONES-IA.md', 'LEEME.txt', 'catalogo.html', 'mi-estilo.css', 'portada.html', 'tienda.css']);
  assert.match(archivos['mi-estilo.css'], /^\/\* Tu CSS propio/);
  assert.match(archivos['LEEME.txt'], /vacío: escribí tu CSS acá/);
});

test('un plan sin CSS propio no baja la plantilla ni ve el botón; sin sesión tampoco', async () => {
  const t = await tienda({ nivel: 'acompanado' });
  const { respuesta } = await descargar(t);
  assert.equal(respuesta.status, 302);
  assert.equal(respuesta.headers.get('location'), '/admin/diseno');
  const pantalla = await (await t.nav.pedir('/admin/diseno')).text();
  assert.match(pantalla, /Tu plan no incluye el CSS propio/);
  assert.doesNotMatch(pantalla, /data-plantilla/);

  const anonimo = crearNavegador(`http://127.0.0.1:${puerto}`);
  const sinSesion = await anonimo.pedir('/admin/diseno/plantilla.zip');
  assert.equal(sinSesion.status, 302);
  assert.match(sinSesion.headers.get('location'), /ingresar/);
});

test('Diseño muestra "Descargar plantilla" al lado de "Cargar un archivo .css"', async () => {
  const t = await tienda();
  const pantalla = await (await t.nav.pedir('/admin/diseno')).text();
  const zona = pantalla.match(/<div class="css-archivo">[\s\S]*?<\/div>/)?.[0] ?? '';
  assert.match(zona, /Cargar un archivo \.css/);
  assert.match(zona, /<a class="boton boton-secundario boton-chico" href="\/admin\/diseno\/plantilla\.zip" download data-plantilla>Descargar plantilla<\/a>/);
});

test('bajar la plantilla no deja rastros: la sesión y el panel siguen andando', async () => {
  const t = await tienda();
  await descargar(t);
  await descargar(t);
  const pantalla = await t.nav.pedir('/admin/diseno');
  assert.equal(pantalla.status, 200);
  assert.match(await pantalla.text(), /Descargar plantilla/);
  assert.equal((await t.nav.pedir('/admin/inicio')).status, 200);
});
