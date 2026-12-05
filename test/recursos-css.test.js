// Archivos para el CSS propio (recursos-css.js y las rutas de Diseño): imágenes y tipografías que sube la tienda y que su CSS usa por link.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { funcionesDePreset, validarAvanzados } from '../src/diseno-por-plan.js';
import {
  MAX_RECURSOS, TAMANO_MAXIMO_FUENTE, ErrorDeRecurso, borrarRecurso, carpetaDeRecursos, ejemploDeUso, esNombreDeRecurso, guardarRecurso, listarRecursos, nombreLegible, tipoDeFuente,
} from '../src/recursos-css.js';
import { crearNavegador, otraFoto } from './ayudantes.js';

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

// Una tipografía "de mentira": tiene la firma de cada formato, que es lo único que se mira.
const fuente = (firma, largo = 64) => Buffer.concat([Buffer.from(firma, 'latin1'), Buffer.alloc(largo)]);
const WOFF2 = fuente('wOF2');
const TTF = fuente('\u0000\u0001\u0000\u0000');

async function tienda(nivel = 'a_medida') {
  contador++;
  const slug = `recursos-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: funcionesDePreset(nivel) });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id };
}
const subir = (t, contenido, nombre) => t.nav.enviarArchivos('/admin/diseno/recursos', { archivo: { contenido, nombre } }, { desde: '/admin/diseno' });

// ---------- El módulo ----------

test('tipoDeFuente: se reconoce por los primeros bytes, no por el nombre', () => {
  assert.equal(tipoDeFuente(WOFF2), 'woff2');
  assert.equal(tipoDeFuente(fuente('wOFF')), 'woff');
  assert.equal(tipoDeFuente(fuente('OTTO')), 'otf');
  assert.equal(tipoDeFuente(TTF), 'ttf');
  assert.equal(tipoDeFuente(fuente('true')), 'ttf');
  for (const malo of [Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), Buffer.from('body { color: red }'), Buffer.from('wOF2'), Buffer.alloc(0)]) {
    assert.equal(tipoDeFuente(malo), null);
  }
});

test('nombreLegible: sin tildes, espacios, signos ni carpetas; siempre algo', () => {
  assert.equal(nombreLegible('Mi Logo (final).PNG'), 'mi-logo-final');
  assert.equal(nombreLegible('Tipografía Ñandú.woff2'), 'tipografia-nandu');
  assert.equal(nombreLegible('../../etc/passwd'), 'passwd');
  assert.equal(nombreLegible('???.png'), 'archivo');
  assert.equal(nombreLegible(undefined), 'archivo');
  assert.ok(nombreLegible('a'.repeat(100)).length <= 40);
});

test('esNombreDeRecurso: solo los nombres que se guardan, nunca una ruta', () => {
  assert.equal(esNombreDeRecurso('fondo-a1b2c3.webp'), true);
  assert.equal(esNombreDeRecurso('mi-fuente-0f0f0f.woff2'), true);
  for (const malo of ['../fondo-a1b2c3.webp', 'a/b-a1b2c3.webp', 'fondo.webp', 'fondo-a1b2c3.svg', 'fondo-a1b2c3.css', 'fondo-a1b2c3.webp/', '', null, undefined, 3]) {
    assert.equal(esNombreDeRecurso(malo), false, String(malo));
  }
});

test('ejemploDeUso: un fondo para las imágenes y un @font-face para las tipografías', () => {
  assert.equal(ejemploDeUso(7, 'fondo-a1b2c3.webp'), 'background-image: url(/subidas/7/recursos/fondo-a1b2c3.webp);');
  const ejemplo = ejemploDeUso(7, 'mi-fuente-a1b2c3.woff2');
  assert.match(ejemplo, /@font-face \{/);
  assert.match(ejemplo, /font-family: "mi fuente";/);
  assert.match(ejemplo, /src: url\(\/subidas\/7\/recursos\/mi-fuente-a1b2c3\.woff2\) format\("woff2"\);/);
  assert.match(ejemploDeUso(7, 'x-a1b2c3.ttf'), /format\("truetype"\)/);
  assert.match(ejemploDeUso(7, 'x-a1b2c3.otf'), /format\("opentype"\)/);
});

test('guardarRecurso: la imagen se convierte a WebP, la tipografía queda igual y las dos se listan', async () => {
  const id = 9001;
  const imagen = await guardarRecurso(dirSubidas, id, { buffer: otraFoto(1), nombreOriginal: 'Textura Linda.PNG' });
  assert.equal(imagen.tipo, 'imagen');
  assert.match(imagen.archivo, /^textura-linda-[a-z0-9]{6}\.webp$/);
  assert.equal(imagen.url, `/subidas/${id}/recursos/${imagen.archivo}`);
  assert.equal(readFileSync(path.join(carpetaDeRecursos(dirSubidas, id), imagen.archivo)).toString('latin1', 8, 12), 'WEBP');

  const letra = await guardarRecurso(dirSubidas, id, { buffer: WOFF2, nombreOriginal: 'Mi Fuente.woff2' });
  assert.equal(letra.tipo, 'fuente');
  assert.equal(letra.extension, 'woff2');
  assert.deepEqual(readFileSync(path.join(carpetaDeRecursos(dirSubidas, id), letra.archivo)), WOFF2, 'la tipografía no se toca');

  assert.deepEqual((await listarRecursos(dirSubidas, id)).map((r) => r.archivo).sort(), [imagen.archivo, letra.archivo].sort());
  assert.deepEqual(await listarRecursos(dirSubidas, 424242), [], 'una tienda sin archivos tiene la lista vacía');
});

test('guardarRecurso: no acepta SVG, CSS, HTML ni archivos vacíos o vencidos de tamaño', async () => {
  const id = 9002;
  const rechazados = [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    Buffer.from('body { background: url(/x.png) }'),
    Buffer.from('<!doctype html><script>alert(1)</script>'),
    Buffer.alloc(0),
    Buffer.concat([WOFF2, Buffer.alloc(TAMANO_MAXIMO_FUENTE)]),
  ];
  for (const buffer of rechazados) {
    await assert.rejects(guardarRecurso(dirSubidas, id, { buffer, nombreOriginal: 'x.svg' }), ErrorDeRecurso);
  }
  assert.deepEqual(await listarRecursos(dirSubidas, id), []);
});

test('guardarRecurso: hay un máximo de archivos por tienda', async () => {
  const id = 9003;
  for (let i = 0; i < MAX_RECURSOS; i++) await guardarRecurso(dirSubidas, id, { buffer: WOFF2, nombreOriginal: `f${i}.woff2` });
  await assert.rejects(guardarRecurso(dirSubidas, id, { buffer: WOFF2, nombreOriginal: 'uno-mas.woff2' }), /máximo de 20/);
  assert.equal((await listarRecursos(dirSubidas, id)).length, MAX_RECURSOS);
});

test('borrarRecurso: borra solo un archivo de la tienda; un nombre raro no sale de la carpeta', async () => {
  const id = 9004;
  const { archivo } = await guardarRecurso(dirSubidas, id, { buffer: TTF, nombreOriginal: 'a.ttf' });
  const otro = await guardarRecurso(dirSubidas, 9005, { buffer: TTF, nombreOriginal: 'b.ttf' });
  assert.equal(await borrarRecurso(dirSubidas, id, '../../9005/recursos/' + otro.archivo), false);
  assert.equal(await borrarRecurso(dirSubidas, id, otro.archivo), false, 'el archivo de otra tienda no está en esta carpeta');
  assert.equal(await borrarRecurso(dirSubidas, id, archivo), true);
  assert.equal(await borrarRecurso(dirSubidas, id, archivo), false, 'ya no estaba');
  assert.ok(existsSync(path.join(carpetaDeRecursos(dirSubidas, 9005), otro.archivo)));
});

test('el CSS propio puede usar los links de los archivos subidos (rutas de la tienda que empiezan con /)', async () => {
  const { archivo } = await guardarRecurso(dirSubidas, 9006, { buffer: WOFF2, nombreOriginal: 'letra.woff2' });
  const css = `${ejemploDeUso(9006, archivo)}\nbody { font-family: "letra"; background: url(/subidas/9006/recursos/fondo-a1b2c3.webp); }`;
  const { ajustes, errores } = validarAvanzados({ cssPropio: css }, funcionesDePreset('a_medida'), {});
  assert.deepEqual(errores, {});
  assert.equal(ajustes.cssPropio, css);
});

// ---------- Las rutas ----------

test('subir: una imagen y una tipografía quedan listadas en Diseño y se sirven desde su link', async () => {
  const t = await tienda();
  const antes = await (await t.nav.pedir('/admin/diseno')).text();
  assert.match(antes, /data-recursos-lista/);
  assert.match(antes, /Todavía no subiste archivos/);
  assert.match(antes, /data-css-archivo-entrada/);

  const respuestaImagen = await subir(t, otraFoto(2), 'Fondo Rosa.png');
  assert.equal(respuestaImagen.status, 201);
  const { recurso: imagen } = await respuestaImagen.json();
  assert.equal(imagen.tipo, 'imagen');
  assert.match(imagen.url, new RegExp(`^/subidas/${t.tiendaId}/recursos/fondo-rosa-[a-z0-9]{6}\\.webp$`));
  const { recurso: letra } = await (await subir(t, WOFF2, 'Mi Letra.woff2')).json();
  assert.equal(letra.tipo, 'fuente');

  const servida = await t.nav.pedir(imagen.url);
  assert.equal(servida.status, 200);
  assert.equal(servida.headers.get('content-type'), 'image/webp');
  const servidaLetra = await t.nav.pedir(letra.url);
  assert.equal(servidaLetra.status, 200);
  assert.match(servidaLetra.headers.get('content-type'), /woff2/);

  const despues = await (await t.nav.pedir('/admin/diseno')).text();
  assert.ok(despues.includes(`data-archivo="${imagen.archivo}"`));
  assert.ok(despues.includes(`data-archivo="${letra.archivo}"`));
  assert.match(despues, /data-recurso-copiar="background-image: url\(\/subidas\/\d+\/recursos\/fondo-rosa-[a-z0-9]{6}\.webp\);"/);
  assert.match(despues, /Copiar @font-face/);
  assert.match(despues, /data-recursos-vacio hidden>/, 'con archivos, el aviso de lista vacía va oculto');
});

test('subir: lo que no es una imagen o una tipografía vuelve con un mensaje y no deja nada guardado', async () => {
  const t = await tienda();
  for (const [contenido, nombre] of [[Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'), 'a.svg'], [Buffer.from('a { color: red }'), 'estilo.css'], [Buffer.from('MZ'), 'virus.exe']]) {
    const respuesta = await subir(t, contenido, nombre);
    assert.equal(respuesta.status, 400, nombre);
    assert.match((await respuesta.json()).error, /imágenes|tipografías/);
  }
  assert.deepEqual(await listarRecursos(dirSubidas, t.tiendaId), []);
  const sinArchivo = await t.nav.enviarArchivos('/admin/diseno/recursos', {}, { desde: '/admin/diseno' });
  assert.equal(sinArchivo.status, 400);
});

test('subir: un archivo muy grande se rechaza con un mensaje, no con un error', async () => {
  const t = await tienda();
  const respuesta = await subir(t, Buffer.concat([WOFF2, Buffer.alloc(6 * 1024 * 1024)]), 'enorme.woff2');
  assert.equal(respuesta.status, 400);
  assert.match((await respuesta.json()).error, /pesa demasiado/);
});

test('un plan sin CSS propio no sube ni borra archivos; sin el token de seguridad tampoco', async () => {
  const sin = await tienda('acompanado');
  const respuesta = await subir(sin, otraFoto(3), 'f.png');
  assert.equal(respuesta.status, 403);
  assert.match((await respuesta.json()).error, /no incluye el CSS propio/);
  assert.deepEqual(await listarRecursos(dirSubidas, sin.tiendaId), []);

  const t = await tienda();
  const formulario = new FormData();
  formulario.set('archivo', new Blob([otraFoto(4)]), 'f.png');
  assert.equal((await t.nav.pedir('/admin/diseno/recursos', { method: 'POST', body: formulario })).status, 403, 'sin _csrf');
  assert.deepEqual(await listarRecursos(dirSubidas, t.tiendaId), []);

  const anonimo = crearNavegador(`http://127.0.0.1:${puerto}`);
  const desconocido = await anonimo.pedir('/admin/diseno/recursos', { method: 'POST', body: formulario });
  assert.equal(desconocido.status, 302);
  assert.match(desconocido.headers.get('location'), /ingresar/);
});

test('borrar: saca el archivo; repetirlo avisa que ya no está; no se puede borrar el de otra tienda', async () => {
  const t = await tienda();
  const otra = await tienda();
  const { recurso } = await (await subir(t, WOFF2, 'a.woff2')).json();
  const ajeno = await guardarRecurso(dirSubidas, otra.tiendaId, { buffer: WOFF2, nombreOriginal: 'b.woff2' });

  const borrar = (nav, archivo) => nav.enviar(`/admin/diseno/recursos/${encodeURIComponent(archivo)}/borrar`, {}, { desde: '/admin/diseno' });
  assert.equal((await borrar(t.nav, ajeno.archivo)).status, 404, 'ese archivo es de otra tienda');
  assert.ok(existsSync(path.join(carpetaDeRecursos(dirSubidas, otra.tiendaId), ajeno.archivo)));
  assert.equal((await borrar(t.nav, '..%2F..%2Fx')).status, 404);

  const respuesta = await borrar(t.nav, recurso.archivo);
  assert.equal(respuesta.status, 200);
  assert.deepEqual(await respuesta.json(), { ok: true });
  assert.equal((await t.nav.pedir(recurso.url)).status, 404);
  assert.equal((await borrar(t.nav, recurso.archivo)).status, 404);
});

test('Diseño: un plan sin CSS propio ve el campo bloqueado y los archivos no se ofrecen', async () => {
  const t = await tienda('acompanado');
  const html = await (await t.nav.pedir('/admin/diseno')).text();
  const bloque = html.match(/id="funcion-css"[\s\S]*?<\/fieldset>\s*<\/div>/)?.[0] ?? '';
  assert.match(bloque, /<fieldset class="bloqueable" disabled>/);
  assert.match(bloque, /data-recursos/);
});
