// La vista previa de Diseñar (POST /admin/disenar/vista): la tienda de verdad, dibujada con lo que el cliente está armando y sin guardarlo. Tiene que ser igual a lo que va a ver el
// visitante al guardar, no puede cambiar nada de la tienda ni dejarse manejar desde afuera, y lo que no sirve (un color roto, una imagen ajena) no la rompe.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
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
import { crearNavegador, otraFoto, pedirConHost } from './ayudantes.js';

let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'disenar-vista-'));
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

async function tienda(funciones = funcionesDePreset('acompanado')) {
  contador++;
  const slug = `vista-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  // Diseñar solo edita con el diseño dinámico en uso (ver diseno-activo.js).
  await actualizarAjustes(db, creada.id, { disenoActivo: 'dinamico' });
  const { productos } = interpretarHoja([['SKU', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 10], ['MATE', 'Mate', 2500, 10]]);
  await aplicarImportacion(db, creada.id, productos);
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Taza'").run(creada.id);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id, slug };
}

const CATALOGO = { id: 'catalogo', tipo: 'catalogo', props: {} };
const BLOQUES = [{ id: 'a', tipo: 'texto', props: { titulo: 'Hecho a mano', texto: 'Tandas chicas.', colorFondo: 'marca', ancho: 'completo' } }, { id: 'd', tipo: 'destacados', props: {} }, CATALOGO];
const ESTILO = { colorPrincipal: '#aa3300', colorFondo: '#111111', colorTexto: '#ffffff', franjaTexto: 'Envíos gratis', pieEstilo: 'oscuro', fuente: 'elegante' };
// Pide la vista previa como lo hace el editor (formulario con el token, el estilo y los bloques en JSON).
const vista = (t, { bloques = BLOQUES, estilo = ESTILO } = {}) => t.nav.enviar('/admin/disenar/vista', { bloques: JSON.stringify(bloques), estilo: JSON.stringify(estilo) }, { desde: '/admin/disenar' });
const guardar = (t, estilo = ESTILO, bloques = BLOQUES) => t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(bloques), estilo: JSON.stringify(estilo) }, { desde: '/admin/disenar' });
const vidriera = async (t, ruta = '/') => (await pedirConHost(puerto, `${t.slug}.localhost`, ruta)).cuerpo;
// Lo que de verdad se ve de una página de la tienda: sus hojas de estilo propias y el contenido (sin la cabecera del documento, que cambia con la dirección).
const hojas = (html) => [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const contenido = (html) => html.match(/<main[\s\S]*<\/main>/)[0];

test('vista previa: la tienda dibujada con lo que se está armando, sin guardar nada', async () => {
  const t = await tienda();
  const respuesta = await vista(t);
  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers.get('content-type'), /text\/html/);
  const html = await respuesta.text();
  assert.ok(html.includes('--acento: #aa3300') && html.includes('--fondo: #111111') && html.includes('--texto: #ffffff'), 'los colores de lo armado');
  assert.ok(html.includes('Envíos gratis') && html.includes('Hecho a mano') && html.includes('bloque-con-fondo bloque-completo'), 'la franja y los bloques');
  assert.ok(html.includes('Playfair'), 'la tipografía');
  assert.ok(html.includes('Taza'), 'y los productos de la tienda');
  // Nada se guardó, y la tienda pública sigue como estaba.
  const guardado = await leerAjustes(db, t.tiendaId);
  assert.deepEqual([guardado.colorPrincipal, guardado.colorFondo, guardado.franjaTexto, guardado.portadaBloques], ['#1a1a1a', '', '', '']);
  const publica = await vidriera(t);
  assert.ok(!publica.includes('#aa3300') && !publica.includes('Envíos gratis') && !publica.includes('Hecho a mano'));
});

test('vista previa: es igual a lo que ve el visitante después de guardar', async () => {
  const t = await tienda(funcionesDePreset('a_medida'));
  const estilo = { ...ESTILO, anchoPagina: 960, tarjetaFoto: 100, tarjetas: 3, esquinas: 40, tarjetaEstilo: 'borde', cabeceraFija: false, logoPosicion: 'centro', colorCabecera: '#222222', colorFranja: '#ca8a04', tituloCatalogo: 'Nuestras velas' };
  const previa = await (await vista(t, { estilo })).text();
  assert.equal((await guardar(t, estilo)).status, 302);
  const real = await vidriera(t);
  assert.equal(hojas(previa), hojas(real), 'las mismas hojas de estilo (colores, tipografías, ancho...)');
  assert.equal(contenido(previa).replaceAll(/\s+/g, ' '), contenido(real).replaceAll(/\s+/g, ' '), 'el mismo contenido');
  assert.ok(real.includes('data-logo="centro"') && previa.includes('data-logo="centro"'), 'y los mismos atributos de la página');
});

test('vista previa: no se indexa, no se guarda en ningún lado y no tiene links vivos', async () => {
  const t = await tienda();
  const respuesta = await vista(t);
  assert.equal(respuesta.headers.get('cache-control'), 'no-store');
  assert.equal(respuesta.headers.get('x-robots-tag'), 'noindex');
  const html = await respuesta.text();
  assert.ok(html.includes('<meta name="robots" content="noindex">') && !html.includes('rel="canonical"'));
  assert.ok(html.includes("e.target.closest('a[href],form button,form input[type=submit]')"), 'el script que apaga los links');
  assert.equal(html.split("e.target.closest('a[href]").length, 2, 'una sola vez');
});

test('vista previa: lo que no sirve no la rompe: un color roto o una imagen ajena quedan como estaban', async () => {
  const t = await tienda();
  const otra = await tienda();
  const ajena = (await (await otra.nav.enviarArchivos('/admin/disenar/imagen', { uso: 'bloque', imagen: { contenido: otraFoto(9), nombre: 'f.png' } }, { desde: '/admin/disenar' })).json()).archivo;
  const bloques = [{ id: 'i', tipo: 'imagen_texto', props: { imagen: ajena, titulo: 'Con imagen ajena' } }, { id: 't', tipo: 'texto', props: { titulo: 'Con link malo', botonTexto: 'Ir', botonEnlace: 'javascript:alert(1)' } }, CATALOGO];
  const respuesta = await vista(t, { bloques, estilo: { colorFondo: 'rojo', colorPrincipal: '#336699', franjaTexto: 'Esto sí', logo: ajena, cssPropio: '</style><script>x</script>' } });
  assert.equal(respuesta.status, 200);
  const html = await respuesta.text();
  assert.ok(html.includes('--acento: #336699') && html.includes('Esto sí'), 'lo válido se ve');
  assert.ok(!html.includes('rojo') && !html.includes(ajena) && !html.includes('javascript:alert') && !/<script>x<\/script>/.test(html), 'lo inválido, no');
  assert.ok(html.includes('Con imagen ajena'));
});

test('vista previa: pide el token, el plan y la sesión; y no se puede manejar desde la tienda pública', async () => {
  const t = await tienda();
  const sinToken = await t.nav.pedir('/admin/disenar/vista', { method: 'POST', body: new URLSearchParams({ bloques: JSON.stringify(BLOQUES), estilo: '{}' }) });
  assert.equal(sinToken.status, 403);
  assert.ok((await sinToken.json()).error.length > 0, 'responde JSON');

  const sinPlan = await tienda('esencial');
  const rechazada = await sinPlan.nav.enviar('/admin/disenar/vista', { bloques: '[]', estilo: '{}' }, { desde: '/admin/diseno' });
  assert.equal(rechazada.status, 403);

  const anonima = await fetch(`http://127.0.0.1:${puerto}/admin/disenar/vista`, { method: 'POST', body: new URLSearchParams({ bloques: '[]' }), redirect: 'manual' });
  assert.equal(anonima.status, 302);

  // Pedidos rotos: se dice, sin romper.
  for (const roto of [{ bloques: '{no', estilo: '{}' }, { bloques: 'null', estilo: '{}' }, { bloques: '[]', estilo: 'null' }, { bloques: '[]', estilo: '[1]' }]) {
    const respuesta = await t.nav.enviar('/admin/disenar/vista', roto, { desde: '/admin/disenar' });
    assert.equal(respuesta.status, 400, JSON.stringify(roto));
  }
  // La tienda pública no tiene manera de dibujarse con un estilo de prueba: lo que venga en la dirección se ignora.
  const normal = await vidriera(t);
  const intento = await vidriera(t, '/?vistaPrevia[ajustes][colorPrincipal]=%23ff0000&vistaPrevia[bloques]=x');
  assert.equal(hojas(intento), hojas(normal));
  assert.ok(!intento.includes('#ff0000'));
});

test('vista previa: sin estilo (un pedido de antes) dibuja la tienda guardada con esos bloques', async () => {
  const t = await tienda();
  const respuesta = await t.nav.enviar('/admin/disenar/vista', { bloques: JSON.stringify(BLOQUES) }, { desde: '/admin/disenar' });
  assert.equal(respuesta.status, 200);
  const html = await respuesta.text();
  assert.ok(html.includes('Hecho a mano') && html.includes('background: #1a1a1a'), 'los bloques que se mandaron, con el color principal de la tienda');
  assert.ok(html.includes('--acento: #1a1a1a'));
});
