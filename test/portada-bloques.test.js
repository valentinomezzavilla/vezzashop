// Los bloques de la portada que se sumaron a Diseñar: la portada con foto, la galería, el video, los productos de una categoría, las categorías,
// las preguntas, las opiniones, los números, WhatsApp, la cuenta regresiva, la cinta y el espacio. Y lo que comparten todos: el degradé, el aire,
// la forma del borde, la animación, en qué pantalla se ven y cuándo (programar, vencer, ocultar). Primero el modelo (src/portada.js), después
// cómo se ven en la tienda y, al final, lo que revisa el servidor al guardar.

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
import { contraste, funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import {
  BLOQUES,
  ICONOS_DE_PUNTO,
  RECETAS,
  SECCIONES,
  bloqueVisible,
  bloquesDeAjustes,
  categoriasDeBloques,
  datosDeVideo,
  esFecha,
  estadoDeBloque,
  estiloDeBloque,
  imagenesDeBloque,
  imagenesDeBloques,
  instanteDe,
  mezclarColores,
  normalizarBloques,
  textoDeBloques,
  textoLegibleSobreAmbos,
  validarColoresDeBloques,
} from '../src/portada.js';
import { icono } from '../src/util/iconos.js';
import { crearNavegador, otraFoto, pedirConHost } from './ayudantes.js';

const IMAGEN = (n) => `0a1b2c3d-0000-4000-8000-0123456789a${n}.webp`;
const uno = (tipo, props = {}) => normalizarBloques([{ id: 'b', tipo, props }]);
const existeIcono = (nombre) => {
  try {
    return Boolean(icono(nombre));
  } catch {
    return false;
  }
};

// ---------- El modelo ----------

test('cada bloque y cada receta usan íconos que existen y secciones de la paleta que existen', () => {
  for (const [tipo, bloque] of Object.entries(BLOQUES)) {
    assert.ok(existeIcono(bloque.icono), `${tipo}: ícono ${bloque.icono}`);
    assert.ok(Object.hasOwn(SECCIONES, bloque.seccion), `${tipo}: sección ${bloque.seccion}`);
  }
  for (const nombre of Object.keys(ICONOS_DE_PUNTO)) assert.ok(existeIcono(nombre), `punto: ${nombre}`);
  for (const receta of RECETAS) {
    assert.ok(receta.titulo && receta.ayuda && existeIcono(receta.icono) && Object.hasOwn(SECCIONES, receta.seccion), receta.clave);
    assert.ok(Object.hasOwn(BLOQUES, receta.tipo), `${receta.clave}: ${receta.tipo}`);
    // Lo que trae una receta es válido tal cual: el servidor no le cambia nada ni le encuentra errores.
    const { bloques, errores } = normalizarBloques([{ id: 'r', tipo: receta.tipo, props: receta.props }]);
    assert.deepEqual(errores, [], receta.clave);
    for (const [clave, valor] of Object.entries(receta.props)) assert.equal(bloques[0].props[clave], valor, `${receta.clave}.${clave}`);
  }
  const claves = RECETAS.map((r) => r.clave);
  assert.equal(new Set(claves).size, claves.length, 'claves de receta repetidas');
});

test('un bloque nuevo no trae texto de relleno: lo sugerido va de ejemplo (placeholder) y nunca se publica', () => {
  for (const tipo of Object.keys(BLOQUES)) {
    const { bloques } = uno(tipo);
    for (const campo of BLOQUES[tipo].campos) {
      if (['texto', 'parrafo', 'enlace', 'imagen', 'video', 'fecha', 'categoria'].includes(campo.tipo)) assert.equal(bloques[0].props[campo.clave], '', `${tipo}.${campo.clave}`);
    }
  }
  assert.ok(BLOQUES.portada.campos.find((c) => c.clave === 'titulo').ejemplo, 'el título de la portada sugiere un ejemplo');
});

test('fechas: "AAAA-MM-DDTHH:MM" en hora de Argentina; lo demás se descarta con su error', () => {
  assert.ok(esFecha('2026-12-24T20:30'));
  for (const mala of ['2026-02-30T10:00', '2026-12-24 20:30', '2026-12-24T24:00', '1999-01-01T00:00', '', null, 7, '2026-12-24T20:30:00Z']) assert.equal(esFecha(mala), false, String(mala));
  assert.equal(new Date(instanteDe('2026-12-24T20:30')).toISOString(), '2026-12-24T23:30:00.000Z', 'son las 20:30 de Buenos Aires');
  const { bloques, errores } = uno('texto', { desde: 'mañana', hasta: '2026-12-24T20:30' });
  assert.equal(bloques[0].props.desde, '');
  assert.equal(bloques[0].props.hasta, '2026-12-24T20:30');
  assert.deepEqual(errores.map((e) => e.campo), ['desde']);
  // "Hasta" tiene que ser después de "Desde".
  const alReves = uno('texto', { desde: '2026-12-24T20:30', hasta: '2026-12-24T20:30' });
  assert.deepEqual(alReves.errores.map((e) => e.campo), ['hasta']);
  assert.match(alReves.errores[0].mensaje, /después de "Mostrar desde"/);
});

test('cuándo se ve un bloque: oculto, programado, vencido, terminado (la cuenta regresiva) o visible; el catálogo siempre', () => {
  const ahora = instanteDe('2026-12-04T12:00');
  const estado = (tipo, props) => estadoDeBloque({ tipo, props }, ahora);
  assert.equal(estado('texto', {}), 'visible');
  assert.equal(estado('texto', { oculto: true }), 'oculto');
  assert.equal(estado('texto', { desde: '2026-12-05T00:00' }), 'programado');
  assert.equal(estado('texto', { desde: '2026-12-01T00:00', hasta: '2026-12-10T00:00' }), 'visible');
  assert.equal(estado('texto', { hasta: '2026-12-04T12:00' }), 'vencido', 'a la hora justa ya no se ve');
  assert.equal(estado('cuenta', { fin: '2026-12-04T11:59' }), 'terminado');
  assert.equal(estado('cuenta', {}), 'terminado', 'sin fecha de cierre no hay nada que contar');
  assert.equal(estado('cuenta', { fin: '2026-12-06T00:00' }), 'visible');
  assert.equal(estado('catalogo', { oculto: true }), 'visible');
  assert.equal(bloqueVisible({ tipo: 'texto', props: { oculto: true } }, ahora), false);
  // "Oculto" es un sí o un no: lo que no es true no oculta.
  assert.equal(uno('texto', { oculto: 'true' }).bloques[0].props.oculto, false);
  assert.equal(uno('texto', { oculto: true }).bloques[0].props.oculto, true);
});

test('video: los links de YouTube y de Vimeo se reconocen y se guardan en su forma de siempre; lo demás, con su error', () => {
  const id = 'dQw4w9WgXcQ';
  for (const link of [`https://www.youtube.com/watch?v=${id}&t=30s`, `https://youtu.be/${id}?si=abc`, `https://m.youtube.com/watch?v=${id}`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/embed/${id}`, `  https://youtube.com/live/${id}  `]) {
    const v = datosDeVideo(link);
    assert.equal(v?.id, id, link);
    assert.equal(v.url, `https://www.youtube.com/watch?v=${id}`);
    assert.ok(v.embed.startsWith(`https://www.youtube-nocookie.com/embed/${id}?`), 'sin cookies de YouTube hasta que se reproduce');
    assert.equal(v.miniatura, `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
  }
  assert.deepEqual(datosDeVideo('https://vimeo.com/76979871'), { proveedor: 'vimeo', id: '76979871', url: 'https://vimeo.com/76979871', embed: 'https://player.vimeo.com/video/76979871?autoplay=1&dnt=1', miniatura: null });
  assert.equal(datosDeVideo('https://player.vimeo.com/video/76979871')?.id, '76979871');
  for (const malo of ['javascript:alert(1)', 'https://evil.com/watch?v=dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=corto', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ"><script>', 'https://vimeo.com/abc', 'ftp://youtu.be/dQw4w9WgXcQ', '', null]) {
    assert.equal(datosDeVideo(malo), null, String(malo));
  }
  const bien = uno('video', { video: `https://youtu.be/${id}` });
  assert.equal(bien.bloques[0].props.video, `https://www.youtube.com/watch?v=${id}`);
  const mal = uno('video', { video: 'https://otro-sitio.com/video' });
  assert.equal(mal.bloques[0].props.video, '');
  assert.match(mal.errores[0].mensaje, /YouTube o de Vimeo/);
});

test('los campos nuevos: categoría (un número), interruptor (sí o no) y opciones cerradas (lo que no es una opción vuelve al valor por defecto)', () => {
  assert.equal(uno('coleccion', { categoria: '12' }).bloques[0].props.categoria, '12');
  for (const malo of ['0', '-3', '1.5', 'abc', '1; DROP TABLE', 12]) assert.equal(uno('coleccion', { categoria: malo }).bloques[0].props.categoria, typeof malo === 'number' ? '12' : '', String(malo));
  assert.equal(uno('testimonios').bloques[0].props.estrellas, true, 'las estrellas vienen prendidas');
  assert.equal(uno('testimonios', { estrellas: false }).bloques[0].props.estrellas, false);
  const raro = uno('texto', { espaciado: 'gigante', forma: '<svg>', animacion: 'explotar', mostrarEn: 'tele', tamano: 'xxl' }).bloques[0].props;
  assert.deepEqual([raro.espaciado, raro.forma, raro.animacion, raro.mostrarEn, raro.tamano], ['normal', 'recta', 'ninguna', 'todos', 'normal']);
  assert.equal(uno('valores', { icono1: 'calavera' }).bloques[0].props.icono1, 'check');
  assert.equal(uno('valores', { icono1: 'regalo' }).bloques[0].props.icono1, 'regalo');
});

test('las imágenes y las categorías que usan los bloques (para validarlas y para no borrar las que están en uso)', () => {
  const { bloques } = normalizarBloques([
    { id: 'p', tipo: 'portada', props: { imagen: IMAGEN(1) } },
    { id: 'g', tipo: 'galeria', props: { imagen1: IMAGEN(2), imagen3: IMAGEN(3) } },
    { id: 'c', tipo: 'coleccion', props: { categoria: '7' } },
    { id: 'd', tipo: 'coleccion', props: { categoria: '' } },
  ]);
  assert.deepEqual(imagenesDeBloque(bloques[1]), [['imagen1', IMAGEN(2)], ['imagen3', IMAGEN(3)]]);
  assert.deepEqual([...imagenesDeBloques(bloques)].sort(), [IMAGEN(1), IMAGEN(2), IMAGEN(3)]);
  assert.deepEqual([...categoriasDeBloques(bloques)], [7]);
});

test('degradé: el fondo pasa de un color al otro y el texto automático se lee sobre los dos; si ninguno se lee, error en el segundo color', () => {
  const ajustes = { colorPrincipal: '#1d4ed8', colorFondo: '#ffffff' };
  const { clase, estilo } = estiloDeBloque({ colorFondo: 'marca', colorFondo2: '#111111' }, ajustes);
  assert.ok(clase.split(' ').includes('bloque-con-fondo'));
  assert.ok(estilo.startsWith('background: linear-gradient(135deg, #1d4ed8, #111111); color: #ffffff;'), estilo);
  assert.ok(estilo.includes(`--fondo: ${mezclarColores('#1d4ed8', '#111111')}`), 'las variables del bloque salen del color del medio');
  const letra = textoLegibleSobreAmbos('#1d4ed8', '#111111');
  assert.ok(contraste(letra, '#1d4ed8') >= 4.5 && contraste(letra, '#111111') >= 4.5);
  // Blanco y negro: ningún texto se lee en todo el fondo.
  const bloques = [{ id: 'x', tipo: 'texto', props: { colorFondo: '#ffffff', colorFondo2: '#000000' } }];
  assert.deepEqual(validarColoresDeBloques(bloques, ajustes).map((e) => e.campo), ['colorFondo2']);
  // Un texto elegido tiene que leerse sobre las dos puntas.
  const elegido = [{ id: 'y', tipo: 'texto', props: { colorFondo: '#111111', colorFondo2: '#fde68a', colorTexto: '#ffffff' } }];
  assert.deepEqual(validarColoresDeBloques(elegido, ajustes).map((e) => e.campo), ['colorTexto']);
  // El mismo color dos veces no es un degradé.
  assert.ok(!estiloDeBloque({ colorFondo: '#111111', colorFondo2: '#111111' }, ajustes).estilo.includes('gradient'));
});

test('el diseño de cada bloque llega como clases cerradas: aire, forma (solo con fondo), animación y en qué pantalla se ve', () => {
  const clases = (props) => estiloDeBloque(props, {}).clase.split(' ').filter(Boolean);
  assert.deepEqual(clases({}), []);
  assert.deepEqual(clases({ espaciado: 'amplio', animacion: 'subir', mostrarEn: 'celular' }), ['bloque-aire-amplio', 'anima', 'anima-subir', 'solo-celular']);
  assert.deepEqual(clases({ espaciado: 'compacto', mostrarEn: 'computadora' }), ['bloque-aire-compacto', 'solo-computadora']);
  assert.deepEqual(clases({ forma: 'ola' }), [], 'sin fondo no hay borde que recortar');
  assert.deepEqual(clases({ colorFondo: '#111111', forma: 'ola', ancho: 'completo' }), ['bloque-con-fondo', 'bloque-completo', 'bloque-forma-ola']);
  assert.deepEqual(clases({ colorFondo: '#111111', forma: 'recta' }), ['bloque-con-fondo']);
  assert.deepEqual(clases({ animacion: 'ninguna', espaciado: 'normal' }), []);
  assert.deepEqual(clases({ animacion: 'x" onload="alert(1)' }), [], 'lo que no es una opción no llega a la página');
});

// ---------- En la tienda ----------

let db;
let servidor;
let puerto;
let dirSubidas;
let contador = 0;

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'bloques-'));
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

// Una tienda con productos en dos categorías (Tazas y Mates), WhatsApp y el plan Acompañado (con "Diseño dinámico"). Con `entrar`, además, la sesión del panel.
async function tienda({ entrar = false } = {}) {
  contador++;
  const slug = `bloques-${contador}`;
  const { tienda: creada, clave } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: funcionesDePreset('acompanado') });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  await actualizarAjustes(db, creada.id, { disenoActivo: 'dinamico', whatsapp: '5491122334455' });
  const { productos } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Stock', 'Categorías'],
    ['TAZA', 'Taza de cerámica', 1500, 10, 'Tazas'],
    ['TAZA2', 'Taza grande', 1800, 10, 'Tazas'],
    ['MATE', 'Mate de calabaza', 2500, 10, 'Mates'],
  ]);
  await aplicarImportacion(db, creada.id, productos);
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND id_producto = 'TAZA'").run(creada.id).catch(() => {});
  const categorias = Object.fromEntries((await db.prepare('SELECT id, nombre FROM categorias WHERE tienda_id = ?').all(creada.id)).map((c) => [c.nombre, String(c.id)]));
  let nav = null;
  if (entrar) {
    nav = crearNavegador(`http://127.0.0.1:${puerto}`);
    assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  }
  return { tiendaId: creada.id, slug, categorias, nav };
}
const guardar = (t, bloques) => actualizarAjustes(db, t.tiendaId, { portadaBloques: textoDeBloques(bloques) });
const portada = async (t) => (await pedirConHost(puerto, `${t.slug}.localhost`, '/')).cuerpo;
const seccionDe = (html, id) => {
  const inicio = html.search(new RegExp(`<section[^>]*aria-labelledby="titulo-${id}"`));
  return inicio < 0 ? '' : html.slice(inicio, html.indexOf('</section>', inicio) + 10);
};
const dentroDeUnAnio = () => {
  const d = new Date(Date.now() + 365 * 86400000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}T12:00`;
};

test('la portada con foto: el texto sobre la foto con su capa, o la foto al costado; la primera foto de la página carga con prioridad', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'h1', tipo: 'portada', props: { imagen: IMAGEN(1), titulo: 'Nueva temporada', antetitulo: 'Otoño 2027', texto: 'Piezas hechas a mano.', botonTexto: 'Ver todo', botonEnlace: '/#catalogo', boton2Texto: 'Escribinos', boton2Enlace: 'https://wa.me/5491122334455', alto: 'pantalla', velo: 'marca', ancho: 'completo', alineacion: 'izquierda' } },
    { id: 'h2', tipo: 'portada', props: { imagen: IMAGEN(2), disposicion: 'dividido', titulo: 'Al costado', colorFondo: '#f5f5f6', ancho: 'completo' } },
    { id: 'h3', tipo: 'portada', props: { titulo: 'Solo texto', colorFondo: '#111111' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  const sobre = seccionDe(html, 'h1');
  assert.match(sobre, /class="bloque hero hero-sobre hero-alto-pantalla hero-alinea-izquierda hero-velo-marca hero-completo"/);
  assert.ok(sobre.includes('fetchpriority="high"') && !sobre.includes('loading="lazy"'), 'es lo primero que se ve: sin esperar');
  assert.ok(sobre.includes('<p class="antetitulo">Otoño 2027</p>') && sobre.includes('<h2 id="titulo-h1" class="hero-titulo">Nueva temporada</h2>'));
  assert.ok(sobre.includes('class="boton boton-grande hero-boton" href="/#catalogo"') && sobre.includes('hero-boton-secundario" href="https://wa.me/5491122334455"'));
  assert.ok(!sobre.includes('style='), 'sobre la foto, el color lo pone la capa');
  const dividido = seccionDe(html, 'h2');
  assert.ok(dividido.includes('hero-dividido') && dividido.includes('bloque-con-fondo bloque-completo') && dividido.includes('background: #f5f5f6;'), dividido.slice(0, 300));
  assert.ok(dividido.includes('loading="lazy"'), 'la segunda foto espera');
  const soloTexto = seccionDe(html, 'h3');
  assert.ok(soloTexto.includes('hero-solo-texto') && soloTexto.includes('color: #ffffff;'));
  // La foto de la portada es también la que se comparte en redes si la tienda no tiene banners.
  assert.ok(html.includes(`<meta property="og:image" content="`) && html.includes(IMAGEN(1)));
});

test('galería, video, preguntas, opiniones, números, WhatsApp, cuenta regresiva, cinta y espacio se ven en la tienda', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'g', tipo: 'galeria', props: { titulo: 'Así quedan', imagen1: IMAGEN(1), imagen2: IMAGEN(2), imagen3: IMAGEN(3), disposicion: 'mosaico' } },
    { id: 'gt', tipo: 'galeria', props: { titulo: 'En tira', imagen1: IMAGEN(1), imagen2: IMAGEN(2), disposicion: 'tira' } },
    { id: 'v', tipo: 'video', props: { titulo: 'Cómo lo hacemos', video: 'https://youtu.be/dQw4w9WgXcQ', texto: 'Un minuto en el taller.' } },
    { id: 'q', tipo: 'preguntas', props: { titulo: 'Dudas', pregunta1: '¿Hacen envíos?', respuesta1: 'Sí, a todo el país.', pregunta2: '¿Y </script><script>alert(1)</script>?', respuesta2: 'Nunca.', pregunta3: 'Sin respuesta' } },
    { id: 'o', tipo: 'testimonios', props: { titulo: 'Lo que dicen', texto1: 'Llegó rapidísimo.', nombre1: 'Ana', texto2: 'Hermoso todo.' } },
    { id: 'n', tipo: 'numeros', props: { titulo: 'En números', numero1: '+1.500', etiqueta1: 'clientes', numero2: '24 hs', etiqueta2: 'para despachar' } },
    { id: 'w', tipo: 'contacto', props: { titulo: '¿Dudas?', mensaje: 'Hola! Quiero consultar & saber más' } },
    { id: 'c', tipo: 'cuenta', props: { titulo: 'Termina la promo', fin: dentroDeUnAnio(), botonTexto: 'Ver ofertas', botonEnlace: '/categoria/ofertas' } },
    { id: 'ci', tipo: 'cinta', props: { frase1: 'Envíos a todo el país', frase2: '3 cuotas sin interés', velocidad: 'rapida', separador: 'punto' } },
    { id: 'e', tipo: 'espacio', props: { alto: 'grande', linea: 'puntos' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);

  const galeria = seccionDe(html, 'g');
  assert.ok(galeria.includes('class="collage collage-mosaico collage-3"') && (galeria.match(/class="collage-foto"/g) ?? []).length === 3);
  const tira = seccionDe(html, 'gt');
  assert.ok(tira.includes('data-deslizable') && tira.includes('class="collage collage-tira" data-pista') && tira.includes('data-siguiente'));

  // El video: la portada y el botón; el reproductor recién al tocar (la página no carga nada de YouTube).
  const video = seccionDe(html, 'v');
  assert.ok(video.includes('data-video="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&amp;rel=0"'), video);
  assert.ok(video.includes('href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"') && video.includes('i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'));
  assert.ok(!html.includes('<iframe'), 'ningún reproductor hasta que se toca');

  // Las preguntas: solo las que tienen respuesta, con sus datos para los buscadores (y nada se escapa del <script>).
  const preguntas = seccionDe(html, 'q');
  assert.equal((preguntas.match(/<details class="pregunta">/g) ?? []).length, 2);
  assert.ok(!preguntas.includes('Sin respuesta'));
  assert.ok(preguntas.includes('"@type":"FAQPage"') && preguntas.includes('"name":"¿Hacen envíos?"'));
  assert.ok(!preguntas.includes('</script><script>alert(1)'), 'lo que escribe la tienda no cierra el <script>');
  const ld = JSON.parse(preguntas.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(ld.mainEntity[1].name, '¿Y </script><script>alert(1)</script>?', 'pero el dato llega entero');

  const opiniones = seccionDe(html, 'o');
  assert.ok(opiniones.includes('testimonios testimonios-2') && opiniones.includes('aria-label="Cinco estrellas"') && opiniones.includes('<figcaption>Ana</figcaption>'));

  const numeros = seccionDe(html, 'n');
  assert.ok(numeros.includes('<span class="numero-cifra" data-cifra>+1.500</span>') && numeros.includes('numeros numeros-2'));

  // WhatsApp: el número de la tienda y el mensaje que eligió, codificado.
  const whatsapp = seccionDe(html, 'w');
  assert.ok(whatsapp.includes('href="https://wa.me/5491122334455?text=Hola!%20Quiero%20consultar%20%26%20saber%20m%C3%A1s"'), whatsapp);
  assert.ok(whatsapp.includes('Escribinos por WhatsApp'), 'sin texto elegido, el botón dice lo que hace');

  const cuenta = seccionDe(html, 'c');
  assert.match(cuenta, /data-cuenta="\d{4}-\d\d-\d\dT\d\d:\d\d:00\.000Z"/);
  assert.ok(cuenta.includes('class="visualmente-oculto">Termina el ') && cuenta.includes('data-dias') && cuenta.includes('data-segundos'));

  const cinta = html.slice(html.indexOf('bloque-cinta'), html.indexOf('</section>', html.indexOf('bloque-cinta')));
  assert.ok(cinta.includes('cinta-rapida') && cinta.includes('<ul class="cinta-grupo" aria-hidden="true">') && cinta.includes('•'));
  assert.ok(cinta.includes('<li>Envíos a todo el país</li>'), 'la primera vuelta se lee; las copias, no');

  assert.ok(html.includes('class="bloque-espacio espacio-grande espacio-puntos" aria-hidden="true"><i></i><i></i><i></i></div>'));
});

test('productos de una categoría y categorías: los de esa categoría con "Ver todo", y las categorías con foto o como botones', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'col', tipo: 'coleccion', props: { categoria: t.categorias.Tazas, orden: 'precio-mayor', cantidad: '4', disposicion: 'carrusel' } },
    { id: 'todo', tipo: 'coleccion', props: { titulo: 'Lo último', cantidad: '4' } },
    { id: 'cat', tipo: 'categorias', props: { titulo: 'Elegí', estilo: 'fotos' } },
    { id: 'bot', tipo: 'categorias', props: { titulo: 'Rápido', estilo: 'botones' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  const coleccion = seccionDe(html, 'col');
  assert.ok(coleccion.includes('>Tazas</h2>'), 'sin título, el de la categoría');
  assert.ok(coleccion.includes('>Ver todo</a>') && coleccion.includes('data-deslizable'));
  assert.ok(coleccion.indexOf('Taza grande') > 0 && coleccion.indexOf('Taza grande') < coleccion.indexOf('Taza de cerámica'), 'de mayor a menor precio');
  assert.ok(!coleccion.includes('Mate de calabaza'), 'solo los de la categoría');
  const todo = seccionDe(html, 'todo');
  assert.ok(todo.includes('Mate de calabaza') && todo.includes('Taza grande') && !todo.includes('Ver todo'));
  const fotos = seccionDe(html, 'cat');
  assert.ok(fotos.includes('categorias-fotos categorias-2') && fotos.includes('class="categoria-inicial">M</span>'), fotos);
  const botones = seccionDe(html, 'bot');
  assert.ok(botones.includes('class="categorias-botones"') && botones.includes('class="categoria-boton" href="/categoria/'));
});

test('cuándo y dónde se ve: lo oculto, lo programado, lo vencido y la cuenta terminada no se dibujan; "solo en celular" es una clase', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'oculto', tipo: 'texto', props: { titulo: 'Bloque oculto', oculto: true } },
    { id: 'futuro', tipo: 'texto', props: { titulo: 'Bloque del futuro', desde: dentroDeUnAnio() } },
    { id: 'viejo', tipo: 'texto', props: { titulo: 'Bloque vencido', hasta: '2020-01-01T00:00' } },
    { id: 'fin', tipo: 'cuenta', props: { titulo: 'Promo terminada', fin: '2020-01-01T00:00' } },
    { id: 'cel', tipo: 'texto', props: { titulo: 'Para el celular', mostrarEn: 'celular', animacion: 'subir', espaciado: 'amplio' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  for (const titulo of ['Bloque oculto', 'Bloque del futuro', 'Bloque vencido', 'Promo terminada']) assert.ok(!html.includes(titulo), titulo);
  assert.ok(seccionDe(html, 'cel').startsWith('<section class="bloque bloque-texto bloque-aire-amplio anima anima-subir solo-celular"'));
  // La página trae lo que hace aparecer los bloques animados (y lo saca solo si tienda.js no llega).
  assert.ok(html.includes("document.documentElement.classList.add('js-anima')"));
});

test('sin contenido no se ve nada: ni la portada vacía, ni la galería sin fotos, ni un video roto, ni WhatsApp sin número', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { whatsapp: '' });
  await guardar(t, [
    { id: 'p', tipo: 'portada', props: {} },
    { id: 'g', tipo: 'galeria', props: { titulo: 'Galería vacía' } },
    { id: 'v', tipo: 'video', props: { titulo: 'Video roto', video: 'https://otro.com/x' } },
    { id: 'w', tipo: 'contacto', props: { titulo: 'WhatsApp sin número' } },
    { id: 'n', tipo: 'numeros', props: { titulo: 'Números vacíos' } },
    { id: 'col', tipo: 'coleccion', props: { titulo: 'Categoría borrada', categoria: '999999' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  for (const marca of ['class="bloque hero', 'Galería vacía', 'Video roto', 'WhatsApp sin número', 'Números vacíos', 'Categoría borrada']) assert.ok(!html.includes(marca), marca);
});

test('lo que escribe la tienda se muestra como texto, nunca como código', async () => {
  const t = await tienda();
  const ataque = '<img src=x onerror=alert(1)>';
  await guardar(t, [
    { id: 'h', tipo: 'portada', props: { titulo: ataque, antetitulo: ataque, texto: ataque } },
    { id: 'o', tipo: 'testimonios', props: { titulo: ataque, texto1: ataque, nombre1: ataque } },
    { id: 'ci', tipo: 'cinta', props: { frase1: ataque } },
    { id: 'n', tipo: 'numeros', props: { titulo: 'N', numero1: '<b>1', etiqueta1: ataque } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

// ---------- Al guardar desde Diseñar ----------

const guardarDesdeElPanel = (t, bloques) => t.nav.enviar('/admin/disenar', { bloques: JSON.stringify(bloques) }, { desde: '/admin/disenar' });
const subirImagen = async (t, n) => {
  const respuesta = await t.nav.enviarArchivos('/admin/disenar/imagen', { imagen: { contenido: otraFoto(n), nombre: 'foto.png' } }, { desde: '/admin/disenar' });
  assert.equal(respuesta.status, 200);
  return (await respuesta.json()).archivo;
};

test('al guardar: la categoría tiene que ser de la tienda, y cada foto de la galería tiene que ser una de las subidas', async () => {
  const t = await tienda({ entrar: true });
  const otra = await tienda();
  const propia = await subirImagen(t, 41);

  let respuesta = await guardarDesdeElPanel(t, [{ id: 'col', tipo: 'coleccion', props: { categoria: otra.categorias.Tazas } }, { id: 'catalogo', tipo: 'catalogo', props: {} }]);
  assert.equal(respuesta.status, 400);
  let html = await respuesta.text();
  assert.ok(html.includes('Esa categoría ya no existe: elegí otra'));

  respuesta = await guardarDesdeElPanel(t, [{ id: 'g', tipo: 'galeria', props: { imagen1: propia, imagen2: IMAGEN(9) } }, { id: 'catalogo', tipo: 'catalogo', props: {} }]);
  assert.equal(respuesta.status, 400);
  html = await respuesta.text();
  const datos = JSON.parse(html.match(/<script type="application\/json" id="datos-disenar">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(datos.errores.map((e) => [e.id, e.campo]), [['g', 'imagen2']]);

  respuesta = await guardarDesdeElPanel(t, [
    { id: 'g', tipo: 'galeria', props: { imagen1: propia, disposicion: 'tira' } },
    { id: 'col', tipo: 'coleccion', props: { categoria: t.categorias.Mates } },
    { id: 'catalogo', tipo: 'catalogo', props: {} },
  ]);
  assert.equal(respuesta.status, 302);
  const guardados = bloquesDeAjustes(await leerAjustes(db, t.tiendaId));
  assert.equal(guardados.find((b) => b.id === 'g').props.imagen1, propia);
  assert.equal(guardados.find((b) => b.id === 'col').props.categoria, t.categorias.Mates);
});

test('el editor recibe lo que necesita para los bloques nuevos: secciones, recetas, plantillas, combinaciones de colores y las categorías', async () => {
  const t = await tienda({ entrar: true });
  const html = await (await t.nav.pedir('/admin/disenar')).text();
  const datos = JSON.parse(html.match(/<script type="application\/json" id="datos-disenar">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(datos.secciones), Object.keys(SECCIONES));
  assert.equal(datos.recetas.length, RECETAS.length);
  assert.ok(Object.keys(datos.plantillas).length >= 6 && Object.keys(datos.paletas).length >= 10);
  assert.deepEqual(datos.categorias.map((c) => c.nombre).sort(), ['Mates', 'Tazas']);
  assert.ok(datos.categorias.every((c) => /^\d+$/.test(c.id) && c.productos >= 1));
  assert.equal(datos.zonaHoraria, '-03:00');
  assert.ok(datos.catalogo.portada.icono && datos.catalogo.portada.seccion === 'portada');
});
