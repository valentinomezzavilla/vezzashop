// La portada de la tienda como bloques (src/portada.js): el catálogo de bloques, cómo se limpia lo que llega de afuera, la portada de siempre y la de antes
// (el orden que se elegía con portada_secciones), y cómo la dibuja la vidriera, en su orden y sin dejar pasar nada raro.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { crearPlan } from '../src/plataforma.js';
import { actualizarAjustes, agregarBanner } from '../src/diseno.js';
import { funcionesDePreset } from '../src/diseno-por-plan.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import {
  BLOQUES,
  MAX_BLOQUES,
  PORTADA_POR_DEFECTO,
  SECCIONES,
  TIPOS_DE_BLOQUE,
  bloquesDeAjustes,
  estiloDeBloque,
  imagenesDeBloques,
  leerBloques,
  normalizarBloques,
  portadaPorDefecto,
  propsPorDefecto,
  resolverColorDeBloque,
  textoDeBloques,
  validarColoresDeBloques,
} from '../src/portada.js';
import { pedirConHost } from './ayudantes.js';

const tipos = (bloques) => bloques.map((b) => b.tipo);
const IMAGEN = '0a1b2c3d-0000-4000-8000-0123456789ab.webp';

// ---------- El catálogo de bloques ----------

test('el catálogo: cada bloque tiene su título, su ayuda y su máximo, y el catálogo de productos es el único obligatorio', () => {
  assert.deepEqual(TIPOS_DE_BLOQUE, [
    'portada', 'banners', 'imagen_texto', 'galeria', 'video', 'destacados', 'ofertas', 'coleccion', 'categorias', 'texto', 'valores',
    'preguntas', 'testimonios', 'numeros', 'contacto', 'cuenta', 'cinta', 'espacio', 'catalogo',
  ]);
  for (const [tipo, bloque] of Object.entries(BLOQUES)) {
    assert.ok(bloque.titulo && bloque.ayuda && bloque.icono, tipo);
    assert.ok(Object.hasOwn(SECCIONES, bloque.seccion), `${tipo}: su sección de la paleta existe`);
    assert.ok(Number.isInteger(bloque.maximo) && bloque.maximo >= 1, tipo);
    const claves = bloque.campos.map((c) => c.clave);
    assert.equal(new Set(claves).size, claves.length, `${tipo}: campos repetidos`);
    for (const campo of bloque.campos) {
      assert.ok(['texto', 'parrafo', 'opciones', 'enlace', 'imagen', 'color', 'interruptor', 'fecha', 'categoria', 'video'].includes(campo.tipo) && campo.etiqueta, `${tipo}.${campo.clave}`);
      assert.ok(['contenido', 'estilo', 'diseno', 'visibilidad'].includes(campo.grupo ?? 'contenido'), `${tipo}.${campo.clave}: grupo del panel`);
      // Lo que se muestra según otro campo depende de uno que existe en el mismo bloque.
      for (const otro of Object.keys(campo.mostrarSi ?? {})) assert.ok(claves.includes(otro), `${tipo}.${campo.clave}: mostrarSi ${otro}`);
      if (campo.tipo === 'opciones') assert.ok(Object.hasOwn(campo.opciones, campo.defecto), `${tipo}.${campo.clave}: el valor por defecto es una opción`);
      if (campo.tipo === 'texto' || campo.tipo === 'parrafo') assert.ok(campo.max > 0, `${tipo}.${campo.clave}`);
    }
  }
  assert.deepEqual(Object.entries(BLOQUES).filter(([, b]) => b.obligatorio).map(([tipo]) => tipo), ['catalogo']);
  // Un bloque recién agregado no trae texto de relleno: todo vacío (o la primera opción).
  assert.deepEqual(propsPorDefecto('texto'), {
    antetitulo: '', titulo: '', texto: '', alineacion: 'izquierda', tamano: 'normal', botonTexto: '', botonEnlace: '',
    colorFondo: '', colorFondo2: '', colorTexto: '', ancho: 'contenedor',
    espaciado: 'normal', forma: 'recta', animacion: 'ninguna',
    mostrarEn: 'todos', desde: '', hasta: '', oculto: false,
  });
  assert.deepEqual(propsPorDefecto('banners'), { mostrarEn: 'todos', desde: '', hasta: '', oculto: false }, 'los banners solo eligen cuándo y dónde se ven');
  assert.deepEqual(propsPorDefecto('catalogo'), {});
});

test('la portada de siempre: banners, destacados y el catálogo; cada pedido recibe una copia', () => {
  assert.deepEqual(tipos(PORTADA_POR_DEFECTO), ['banners', 'destacados', 'catalogo']);
  const a = portadaPorDefecto();
  a[0].props.mutado = true;
  assert.equal(portadaPorDefecto()[0].props.mutado, undefined);
});

// ---------- Limpiar lo que llega de afuera ----------

test('normalizarBloques: lo que no es un bloque se descarta con su aviso, y el catálogo se repone solo, al final', () => {
  const { bloques, errores } = normalizarBloques([null, 'texto', 42, { tipo: 'hackeo', id: 'x' }, { tipo: 'texto', id: 'uno', props: { titulo: 'Hola' } }]);
  assert.deepEqual(tipos(bloques), ['texto', 'catalogo']);
  assert.deepEqual(errores.map((e) => [e.tipo, e.mensaje]), [['hackeo', 'Ese tipo de bloque no existe']]);
  assert.equal(bloques[0].props.titulo, 'Hola');
  // Sin lista, o con algo que no es una lista, queda solo el catálogo.
  for (const nada of [undefined, null, 'x', 7, {}, []]) assert.deepEqual(tipos(normalizarBloques(nada).bloques), ['catalogo']);
});

test('normalizarBloques: respeta el máximo de cada tipo y el total, sin dejar de lado el catálogo', () => {
  const { bloques, errores } = normalizarBloques([
    { tipo: 'banners' }, { tipo: 'banners' }, { tipo: 'catalogo' }, { tipo: 'catalogo' }, { tipo: 'destacados' }, { tipo: 'destacados' }, { tipo: 'ofertas' }, { tipo: 'ofertas' },
  ]);
  assert.deepEqual(tipos(bloques), ['banners', 'catalogo', 'destacados', 'ofertas']);
  assert.equal(errores.length, 4);
  assert.match(errores[0].mensaje, /Solo puede haber uno de "Banners de bienvenida"/);
  const seis = normalizarBloques(Array.from({ length: 9 }, () => ({ tipo: 'texto' })));
  assert.equal(seis.bloques.filter((b) => b.tipo === 'texto').length, BLOQUES.texto.maximo);
  assert.match(seis.errores[0].mensaje, /Solo puede haber 8 de "Texto"/);

  // Aunque los tipos sumen más, no pasa del máximo de bloques y el catálogo no se pierde (se repone aunque haya que pasarse en uno).
  const muchos = [];
  for (const tipo of ['texto', 'imagen_texto', 'valores']) for (let i = 0; i < BLOQUES[tipo].maximo; i++) muchos.push({ tipo });
  const de15 = normalizarBloques([...muchos, ...muchos, { tipo: 'banners' }, { tipo: 'destacados' }, { tipo: 'ofertas' }]).bloques;
  assert.ok(de15.length <= MAX_BLOQUES + 1);
  assert.ok(tipos(de15).includes('catalogo'));
});

test('normalizarBloques: los ids son los que mandó el cliente si sirven (y no se repiten); si no, se generan', () => {
  const { bloques } = normalizarBloques([{ id: 'bueno', tipo: 'texto' }, { id: 'bueno', tipo: 'texto' }, { id: 'Con Espacios!', tipo: 'texto' }, { id: '<script>', tipo: 'valores' }, { tipo: 'ofertas' }]);
  const ids = bloques.map((b) => b.id);
  assert.equal(new Set(ids).size, ids.length, 'ninguno repetido');
  assert.ok(ids.every((id) => /^[a-z0-9_-]{1,20}$/.test(id)), ids.join());
  assert.equal(ids[0], 'bueno');
});

test('normalizarBloques: las props se limpian y se recortan, y cada error dice de qué campo es', () => {
  const { bloques, errores } = normalizarBloques([
    {
      id: 't1',
      tipo: 'texto',
      props: {
        titulo: '  Un   título\n con\tsaltos\u0000  ',
        texto: 'Primer párrafo.\r\n\r\n\r\n\r\nSegundo   párrafo.\u0007\n   fin   ',
        alineacion: 'volando',
        fondo: 'marca',
        botonTexto: 'x'.repeat(40),
        botonEnlace: 'javascript:alert(1)',
        intruso: 'no es un campo',
      },
    },
  ]);
  const texto = bloques[0].props;
  assert.equal(texto.titulo, 'Un título con saltos');
  assert.equal(texto.texto, 'Primer párrafo.\n\nSegundo párrafo.\nfin', 'se conservan los párrafos, sin más de un renglón en blanco ni caracteres de control');
  assert.equal(texto.alineacion, 'izquierda', 'una opción que no existe vuelve a la de siempre');
  assert.equal(texto.colorFondo, 'marca', 'el "fondo" de antes (del color de la marca) pasó a ser el color de fondo');
  assert.equal(texto.fondo, undefined);
  assert.equal(texto.botonTexto, 'x'.repeat(30), 'se recorta a su largo');
  assert.equal(texto.botonEnlace, '', 'un link que no sirve no se guarda');
  assert.equal(texto.intruso, undefined);
  assert.deepEqual(errores.map((e) => e.campo).sort(), ['alineacion', 'botonEnlace', 'botonTexto']);
  assert.ok(errores.every((e) => e.id === 't1' && e.tipo === 'texto' && e.mensaje));
  assert.match(errores.find((e) => e.campo === 'botonTexto').mensaje, /Máximo 30 caracteres \(tiene 40\)/);

  // Los links que sí valen: una página de la tienda o un https://; los vacíos también.
  const links = (valor) => normalizarBloques([{ tipo: 'texto', props: { botonEnlace: valor } }]).bloques[0].props.botonEnlace;
  assert.equal(links('/categoria/ofertas'), '/categoria/ofertas');
  assert.equal(links(' https://ejemplo.com/a?b=1 '), 'https://ejemplo.com/a?b=1');
  for (const malo of ['javascript:alert(1)', '//otro.com', 'http-no://x', 'data:text/html,x', 'ftp://x.com', 'sin-barra']) assert.equal(links(malo), '', malo);
});

test('normalizarBloques: la imagen es solo un archivo propio (<uuid>.webp), y las listas y objetos donde va un texto se ignoran', () => {
  const imagen = (valor) => normalizarBloques([{ tipo: 'imagen_texto', props: { imagen: valor } }]).bloques[0].props.imagen;
  assert.equal(imagen(IMAGEN), IMAGEN);
  for (const mala of ['../../etc/passwd', 'foto.png', 'https://evil.com/a.webp', '/subidas/1/a.webp', 'a b.webp', '<img>.webp', '', null, 7, ['x.webp'], { a: 1 }]) assert.equal(imagen(mala), '', JSON.stringify(mala));
  const raro = normalizarBloques([{ tipo: 'texto', props: { titulo: ['lista'], texto: { a: 1 }, botonTexto: 12, botonEnlace: ['/x'] } }]).bloques[0].props;
  assert.deepEqual([raro.titulo, raro.texto, raro.botonTexto, raro.botonEnlace], ['', '', '', ''], 'solo valen los textos: lo demás se ignora, nunca se imprime como objeto');
});

test('normalizarBloques: un tipo con lugar fijo va siempre primero o último, sin alterar el orden de los demás', () => {
  BLOQUES.__arriba = { titulo: 'Arriba', ayuda: 'Prueba', maximo: 1, posicion: 'arriba', campos: [] };
  BLOQUES.__abajo = { titulo: 'Abajo', ayuda: 'Prueba', maximo: 1, posicion: 'abajo', campos: [] };
  try {
    const { bloques } = normalizarBloques([{ tipo: 'texto', id: 'a' }, { tipo: '__abajo' }, { tipo: 'ofertas' }, { tipo: '__arriba' }, { tipo: 'valores', id: 'b' }]);
    assert.deepEqual(tipos(bloques), ['__arriba', 'texto', 'ofertas', 'valores', 'catalogo', '__abajo']);
  } finally {
    delete BLOQUES.__arriba;
    delete BLOQUES.__abajo;
  }
});

// ---------- Guardar y leer ----------

test('textoDeBloques y leerBloques: lo guardado vuelve igual, y lo que no se entiende es "nada guardado"', () => {
  const lista = [{ id: 't1', tipo: 'texto', props: { titulo: 'Hola', fondo: 'marca' } }, { id: 'catalogo', tipo: 'catalogo', props: {} }, { id: 'o1', tipo: 'ofertas', props: { titulo: '' } }];
  const texto = textoDeBloques(lista);
  assert.deepEqual(tipos(leerBloques(texto)), ['texto', 'catalogo', 'ofertas']);
  assert.equal(leerBloques(texto)[0].props.colorFondo, 'marca');
  assert.equal(textoDeBloques(leerBloques(texto)), texto, 'es estable: leer y volver a guardar no cambia nada');
  for (const nada of ['', '   ', undefined, null, 'no es json', '{"a":1}', '"texto"', '42']) assert.equal(leerBloques(nada), null, String(nada));
  assert.deepEqual(tipos(leerBloques('[]')), ['catalogo'], 'una lista vacía es solo el catálogo (guardar la portada sin nada es válido)');
  // Lo guardado a mano en la base también se limpia al leerlo.
  const hostil = JSON.stringify([{ id: 'x', tipo: 'texto', props: { titulo: '<script>alert(1)</script>', botonEnlace: 'javascript:alert(1)', botonTexto: 'ir' } }, { tipo: 'catalogo' }]);
  const leido = leerBloques(hostil);
  assert.equal(leido[0].props.botonEnlace, '');
  assert.equal(leido[0].props.titulo, '<script>alert(1)</script>', 'el texto se conserva tal cual: lo escapan las vistas, no se "limpia" quitándole letras');
});

test('bloquesDeAjustes: lo guardado manda; si no, el orden de antes (portada_secciones); y si no, la portada de siempre', () => {
  assert.deepEqual(tipos(bloquesDeAjustes({})), ['banners', 'destacados', 'catalogo']);
  assert.deepEqual(tipos(bloquesDeAjustes({ portadaSecciones: 'banners,destacados', portadaBloques: '' })), ['banners', 'destacados', 'catalogo']);
  assert.deepEqual(tipos(bloquesDeAjustes({ portadaSecciones: 'ofertas, banners,hackeo,ofertas' })), ['ofertas', 'banners', 'catalogo'], 'el orden de antes, sin repetidos ni nombres que no existan');
  assert.deepEqual(tipos(bloquesDeAjustes({ portadaSecciones: '' })), ['catalogo'], 'una portada que se había dejado sin secciones');
  assert.deepEqual(tipos(bloquesDeAjustes({ portadaSecciones: 'ofertas', portadaBloques: textoDeBloques([{ tipo: 'texto' }, { tipo: 'catalogo' }]) })), ['texto', 'catalogo'], 'lo nuevo gana');
  assert.deepEqual(tipos(bloquesDeAjustes({ portadaBloques: 'basura' })), ['banners', 'destacados', 'catalogo'], 'lo que no se entiende, la de siempre');
});

test('imagenesDeBloques: los archivos que usa una portada', () => {
  const bloques = normalizarBloques([{ tipo: 'imagen_texto', props: { imagen: IMAGEN } }, { tipo: 'imagen_texto', props: { imagen: '' } }, { tipo: 'texto' }]).bloques;
  assert.deepEqual([...imagenesDeBloques(bloques)], [IMAGEN]);
});

// ---------- La vidriera ----------

let db;
let servidor;
let puerto;
let contador = 0;

before(() => {});
after(() => {
  servidor?.closeAllConnections();
  servidor?.close();
});
beforeEach(async () => {
  servidor?.closeAllConnections();
  servidor?.close();
  db = await abrirBase(':memory:');
  const config = { produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirImportaciones: '.', dirSubidas: '.' };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

// Una tienda con productos, en un plan con las funciones dadas (por defecto, las del Acompañado: con "Diseño dinámico").
async function tienda(funciones = funcionesDePreset('acompanado')) {
  contador++;
  const slug = `portada-${contador}`;
  const { tienda: creada } = await crearTienda(db, { nombre: `Casa ${contador}`, email: `${slug}@ejemplo.com`, slug });
  const planId = await crearPlan(db, { nombre: `Plan ${contador}`, precioCentavos: 1000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(planId, creada.id);
  const { productos } = interpretarHoja([['ID', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 10], ['MATE', 'Mate', 2500, 10]]);
  await aplicarImportacion(db, creada.id, productos);
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Taza'").run(creada.id);
  return { tiendaId: creada.id, slug };
}
const guardar = (t, bloques) => actualizarAjustes(db, t.tiendaId, { portadaBloques: textoDeBloques(bloques) });
const portada = async (t, ruta = '/') => (await pedirConHost(puerto, `${t.slug}.localhost`, ruta)).cuerpo;
const lugar = (html, marca) => html.indexOf(marca);

test('sin tocar nada, la portada se ve como siempre: los destacados y el catálogo', async () => {
  const t = await tienda();
  const html = await portada(t);
  assert.ok(lugar(html, 'id="titulo-destacados"') > 0 && lugar(html, 'data-grilla') > lugar(html, 'id="titulo-destacados"'));
  assert.ok(!html.includes('class="bloque ') && !html.includes('id="titulo-ofertas"'));
  assert.ok(html.includes('<h1>Todos los productos</h1>'));
});

test('los bloques salen en el orden que se eligió: antes y después del catálogo', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'a', tipo: 'texto', props: { titulo: 'Bienvenida arriba', texto: 'Primer párrafo.\nSegundo.' } },
    { id: 'd', tipo: 'destacados', props: { titulo: 'Lo mejor de lo mejor' } },
    { id: 'c', tipo: 'catalogo' },
    { id: 'b', tipo: 'texto', props: { titulo: 'Después del catálogo', fondo: 'marca', alineacion: 'centro' } },
  ]);
  const html = await portada(t);
  const orden = ['Bienvenida arriba', 'Lo mejor de lo mejor', 'data-grilla', 'Después del catálogo'].map((marca) => lugar(html, marca));
  assert.ok(orden.every((n) => n > 0), JSON.stringify(orden));
  assert.deepEqual([...orden].sort((x, y) => x - y), orden, 'en ese orden');
  assert.ok(html.includes('class="bloque bloque-texto bloque-con-fondo"') && html.includes('bloque-interior bloque-contenido bloque-alinea-centro'), 'el fondo de antes (marca) sigue viéndose como fondo de color');
  assert.ok(html.includes('bloque-interior bloque-contenido bloque-alinea-izquierda'));
  assert.ok(html.includes('Primer párrafo.\nSegundo.'), 'los saltos de línea del párrafo llegan (el CSS los muestra)');
  assert.ok(html.includes('aria-labelledby="titulo-a"') && html.includes('id="titulo-a"'));
  assert.equal(lugar(html, '<h1>'), lugar(html, '<h1>Todos los productos</h1>'), 'el título de la página sigue siendo el del catálogo');
});

test('con el catálogo primero, lo demás va abajo; y si se guarda sin catálogo, se repone solo', async () => {
  const t = await tienda();
  await guardar(t, [{ tipo: 'catalogo' }, { tipo: 'texto', props: { titulo: 'Abajo de todo' } }]);
  let html = await portada(t);
  assert.ok(lugar(html, 'data-grilla') > 0 && lugar(html, 'Abajo de todo') > lugar(html, 'data-grilla'));
  await actualizarAjustes(db, t.tiendaId, { portadaBloques: JSON.stringify([{ id: 'x', tipo: 'texto', props: { titulo: 'Sin catálogo guardado' } }]) });
  html = await portada(t);
  assert.ok(lugar(html, 'Sin catálogo guardado') > 0 && lugar(html, 'data-grilla') > lugar(html, 'Sin catálogo guardado'), 'el catálogo está, al final');
});

test('los bloques solo van en la primera vista de la portada: con filtros, con orden, en otra página, en una categoría o en la búsqueda, solo el catálogo', async () => {
  const t = await tienda();
  await guardar(t, [{ tipo: 'texto', props: { titulo: 'Solo en la portada' } }, { tipo: 'catalogo' }]);
  assert.ok((await portada(t)).includes('Solo en la portada'));
  for (const ruta of ['/?stock=1', '/?oferta=1', '/?orden=nombre', '/buscar?q=taza', '/buscar']) {
    const html = await portada(t, ruta);
    assert.ok(!html.includes('Solo en la portada'), ruta);
    assert.ok(html.includes('class="encabezado-catalogo"'), `${ruta}: el catálogo sigue`);
  }
});

test('en la segunda página del catálogo tampoco van los bloques', async () => {
  const t = await tienda();
  const filas = [['ID', 'Nombre', 'Precio', 'Stock'], ...Array.from({ length: 40 }, (_, i) => [`P${i}`, `Producto ${i}`, 1000 + i, 5])];
  await aplicarImportacion(db, t.tiendaId, interpretarHoja(filas).productos);
  await guardar(t, [{ tipo: 'texto', props: { titulo: 'Solo en la primera página' } }, { tipo: 'catalogo' }]);
  assert.ok((await portada(t)).includes('Solo en la primera página'));
  const segunda = await portada(t, '/?pagina=2');
  assert.ok(!segunda.includes('Solo en la primera página') && segunda.includes('data-grilla'));
});

test('el orden que se elegía con el ajuste anterior se sigue viendo igual hasta que se guarda la portada', async () => {
  const t = await tienda();
  await db.prepare("UPDATE productos SET destacado = 1 WHERE tienda_id = ? AND nombre = 'Mate'").run(t.tiendaId);
  await db.prepare("UPDATE variantes SET precio_promocional_centavos = 100000 WHERE tienda_id = ? AND id_producto = 'MATE'").run(t.tiendaId);
  await actualizarAjustes(db, t.tiendaId, { portadaSecciones: 'ofertas,destacados' });
  let html = await portada(t);
  assert.ok(lugar(html, 'id="titulo-ofertas"') > 0 && lugar(html, 'id="titulo-destacados"') > lugar(html, 'id="titulo-ofertas"'), 'primero las ofertas');
  await guardar(t, [{ tipo: 'destacados' }, { tipo: 'ofertas' }, { tipo: 'catalogo' }]);
  html = await portada(t);
  assert.ok(lugar(html, 'id="titulo-destacados"') > 0 && lugar(html, 'id="titulo-ofertas"') > lugar(html, 'id="titulo-destacados"'), 'y lo nuevo gana');
});

test('los títulos de los bloques de productos son los del bloque o, sin uno, los de siempre', async () => {
  const t = await tienda();
  await db.prepare("UPDATE variantes SET precio_promocional_centavos = 100000 WHERE tienda_id = ? AND id_producto = 'MATE'").run(t.tiendaId);
  await actualizarAjustes(db, t.tiendaId, { tituloDestacados: 'Los elegidos' });
  await guardar(t, [{ tipo: 'destacados' }, { tipo: 'ofertas' }, { tipo: 'catalogo' }]);
  let html = await portada(t);
  assert.match(html, /id="titulo-destacados"[^>]*>Los elegidos</);
  assert.match(html, /id="titulo-ofertas"[^>]*>Ofertas</);
  await guardar(t, [{ tipo: 'destacados', props: { titulo: 'Favoritos' } }, { tipo: 'ofertas', props: { titulo: 'Liquidación' } }, { tipo: 'catalogo' }]);
  html = await portada(t);
  assert.match(html, /id="titulo-destacados"[^>]*>Favoritos</);
  assert.match(html, /id="titulo-ofertas"[^>]*>Liquidación</);
});

test('sin el banner, el bloque no ocupa lugar; con banners, el carrusel va donde se puso', async () => {
  const t = await tienda();
  await guardar(t, [{ tipo: 'texto', props: { titulo: 'Antes del banner' } }, { tipo: 'banners' }, { tipo: 'catalogo' }]);
  assert.ok(!(await portada(t)).includes('data-carrusel'));
  await agregarBanner(db, t.tiendaId, { imagen: 'b.webp', imagenMovil: null, enlace: '', textoAlternativo: 'Un banner' });
  const html = await portada(t);
  assert.ok(lugar(html, 'Antes del banner') > 0 && lugar(html, 'data-carrusel') > lugar(html, 'Antes del banner'));
  // Sin el bloque de banners en la portada, no se ven aunque haya.
  await guardar(t, [{ tipo: 'catalogo' }]);
  assert.ok(!(await portada(t)).includes('data-carrusel'));
});

test('la imagen del primer banner carga con prioridad solo si el banner abre la portada; si va más abajo, carga cuando se acerca', async () => {
  const t = await tienda();
  await agregarBanner(db, t.tiendaId, { imagen: 'b.webp', imagenMovil: null, enlace: '', textoAlternativo: 'Un banner' });
  await guardar(t, [{ tipo: 'banners' }, { tipo: 'catalogo' }]);
  let html = await portada(t);
  assert.ok(html.includes('fetchpriority="high"') && !/<img[^>]*b\.webp[^>]*loading="lazy"/.test(html), 'arriba de todo: sin lazy y con prioridad');
  await guardar(t, [{ tipo: 'texto', props: { titulo: 'Antes' } }, { tipo: 'banners' }, { tipo: 'catalogo' }]);
  html = await portada(t);
  assert.ok(html.includes('data-carrusel') && !html.includes('fetchpriority="high"') && /<img[^>]*b\.webp[^>]*loading="lazy"/.test(html), 'más abajo: lazy y sin prioridad');
});

test('un bloque vacío no se ve; "Imagen y texto" usa la imagen de la tienda; "Tres puntos fuertes" muestra los que se completaron', async () => {
  const t = await tienda();
  await guardar(t, [
    { id: 'vacio', tipo: 'texto', props: {} },
    { id: 'it', tipo: 'imagen_texto', props: { imagen: IMAGEN, lado: 'derecha', titulo: 'Hecho a mano', texto: 'Cada pieza es única.', botonTexto: 'Ver más', botonEnlace: '/categoria/ofertas' } },
    { id: 'sin', tipo: 'imagen_texto', props: {} },
    { id: 'v', tipo: 'valores', props: { titulo: 'Por qué elegirnos', titulo1: 'Envíos', texto1: 'A todo el país', titulo3: 'Garantía' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  assert.ok(!html.includes('aria-labelledby="titulo-vacio"') && !html.includes('id="titulo-sin"'));
  assert.equal([...html.matchAll(/class="bloque-interior bloque-imagen-texto/g)].length, 1, 'el vacío no sale');
  assert.ok(html.includes('bloque-lado-derecha') && html.includes(`/subidas/${t.tiendaId}/${IMAGEN.replace('.webp', '-m.webp')}`) && html.includes(`/subidas/${t.tiendaId}/${IMAGEN} 1600w`));
  assert.ok(html.includes('<a class="boton" href="/categoria/ofertas">Ver más</a>'));
  assert.equal([...html.matchAll(/<li class="valor">/g)].length, 2, 'solo los puntos que tienen algo');
  assert.ok(html.includes('Por qué elegirnos') && html.includes('<h3>Envíos</h3>') && html.includes('<h3>Garantía</h3>'));
});

test('lo que escribe el cliente se escapa, y lo guardado a mano en la base también se limpia', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { portadaBloques: JSON.stringify([
    { id: 'h', tipo: 'texto', props: { titulo: '<img src=x onerror=alert(1)>', texto: '"><script>alert(2)</script>', botonTexto: 'Ir <b>ya</b>', botonEnlace: 'javascript:alert(3)' } },
    { id: 'i', tipo: 'imagen_texto', props: { imagen: '../../etc/passwd', titulo: 'x', botonTexto: 'ir', botonEnlace: '//evil.com' } },
    { tipo: 'catalogo' },
  ]) });
  const html = await portada(t);
  assert.ok(!/<script>alert|<img src=x|<[^>]*onerror=|href="javascript|href="\/\/evil|etc\/passwd/.test(html), 'nada de lo hostil llega como código');
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;') && html.includes('&lt;script&gt;alert(2)&lt;/script&gt;'), 'se muestra como texto');
  assert.ok(!html.includes('<a class="boton" href="javascript') && !html.includes('Ir <b>ya</b>'), 'el botón con un link inválido no sale');
});

test('sin la función "Diseño dinámico" en el plan, se ve la de siempre aunque haya bloques guardados', async () => {
  const t = await tienda(funcionesDePreset('esencial'));
  await db.prepare("UPDATE variantes SET precio_promocional_centavos = 100000 WHERE tienda_id = ? AND id_producto = 'MATE'").run(t.tiendaId);
  await guardar(t, [{ tipo: 'texto', props: { titulo: 'Un bloque del plan anterior' } }, { tipo: 'ofertas' }, { tipo: 'catalogo' }]);
  await actualizarAjustes(db, t.tiendaId, { portadaSecciones: 'ofertas' });
  const html = await portada(t);
  assert.ok(!html.includes('Un bloque del plan anterior') && !html.includes('id="titulo-ofertas"'));
  assert.ok(html.includes('id="titulo-destacados"'));
  // Con otro plan que sí la incluye, vuelve lo guardado.
  const plan = await crearPlan(db, { nombre: 'Con portada', precioCentavos: 2000, maxProductos: null, maxFotos: null, maxBanners: null, activo: true, funciones: ['portada'] });
  await db.prepare('UPDATE tiendas SET plan_id = ? WHERE id = ?').run(plan, t.tiendaId);
  assert.ok((await portada(t)).includes('Un bloque del plan anterior'));
});

// ---------- Colores de cada bloque ----------

test('colores de un bloque: vacío, #rrggbb o "marca" (solo en el fondo); lo demás se descarta con su error y nunca llega como código', () => {
  const color = (campo, valor, tipo = 'texto') => {
    const { bloques, errores } = normalizarBloques([{ tipo, props: { [campo]: valor } }]);
    return { valor: bloques[0].props[campo], errores };
  };
  assert.deepEqual(color('colorFondo', ' #AABBCC '), { valor: '#aabbcc', errores: [] }, 'se pasa a minúsculas y sin espacios');
  assert.deepEqual(color('colorFondo', 'marca'), { valor: 'marca', errores: [] });
  assert.deepEqual(color('colorFondo', ''), { valor: '', errores: [] });
  assert.deepEqual(color('colorFondo', undefined), { valor: '', errores: [] });
  assert.equal(color('colorTexto', 'marca').valor, '', 'el texto no puede ser "marca"');
  assert.equal(color('colorTexto', 'marca').errores[0].campo, 'colorTexto');
  for (const malo of ['red', '#abc', '#gggggg', '#aabbccdd', 'rgb(1,2,3)', 'red; background: url(javascript:alert(1))', '#aabbcc"><script>', 7, {}, ['#aabbcc']]) {
    const { valor, errores } = color('colorFondo', malo);
    assert.equal(valor, '', String(malo));
    assert.ok(errores.length <= 1 && (typeof malo !== 'string' || errores[0]?.campo === 'colorFondo'), `${String(malo)}: ${JSON.stringify(errores)}`);
  }
  // Todos los bloques de contenido pueden tener colores (con un segundo color para un degradé); los banners, el espacio y el catálogo, no.
  for (const tipo of TIPOS_DE_BLOQUE.filter((t) => !['banners', 'espacio', 'catalogo'].includes(t))) {
    assert.deepEqual(BLOQUES[tipo].campos.filter((c) => c.grupo === 'estilo').map((c) => c.clave), ['colorFondo', 'colorFondo2', 'colorTexto', 'ancho'], tipo);
  }
  for (const tipo of ['banners', 'espacio', 'catalogo']) assert.equal(BLOQUES[tipo].campos.filter((c) => c.grupo === 'estilo').length, 0, tipo);
  assert.deepEqual(color('colorFondo2', 'marca'), { valor: '', errores: [] }, 'sin primer color no hay degradé: el segundo se descarta');
  assert.equal(color('ancho', 'completo').valor, 'completo');
  assert.equal(color('ancho', 'gigante').valor, 'contenedor', 'una opción que no existe vuelve a la de siempre');
});

test('resolverColorDeBloque y estiloDeBloque: "marca" sigue al color principal, y el texto se elige solo si no se eligió', () => {
  assert.equal(resolverColorDeBloque('marca', '#aa3300'), '#aa3300');
  assert.equal(resolverColorDeBloque('marca', 'no-es-color'), '');
  assert.equal(resolverColorDeBloque('#112233', '#aa3300'), '#112233');
  assert.equal(resolverColorDeBloque('', '#aa3300'), '');

  assert.deepEqual(estiloDeBloque({}, { colorPrincipal: '#aa3300' }), { clase: '', estilo: '' }, 'sin colores, no agrega nada');
  assert.deepEqual(estiloDeBloque({ colorFondo: '', colorTexto: '', ancho: 'completo' }, {}), { clase: '', estilo: '' }, 'el ancho solo cuenta con fondo');

  const oscuro = estiloDeBloque({ colorFondo: '#111111' }, {});
  assert.equal(oscuro.clase, 'bloque-con-fondo');
  assert.match(oscuro.estilo, /^background: #111111; color: #ffffff; --fondo: #111111; --texto: #ffffff;/, 'sobre fondo oscuro, texto blanco');
  const claro = estiloDeBloque({ colorFondo: '#fef3c7' }, {});
  assert.match(claro.estilo, /color: #111111;/, 'sobre fondo claro, texto oscuro');
  const marca = estiloDeBloque({ colorFondo: 'marca', ancho: 'completo' }, { colorPrincipal: '#aa3300' });
  assert.equal(marca.clase, 'bloque-con-fondo bloque-completo');
  assert.match(marca.estilo, /^background: #aa3300;/);
  const elegido = estiloDeBloque({ colorFondo: '#111111', colorTexto: '#ffe08a' }, {});
  assert.match(elegido.estilo, /color: #ffe08a; --fondo: #111111; --texto: #ffe08a;/, 'el texto elegido manda');
  // Solo texto: sin fondo de bloque, se lee sobre el de la página.
  const soloTexto = estiloDeBloque({ colorTexto: '#7a1f1f' }, { colorFondo: '#ffffff' });
  assert.equal(soloTexto.clase, 'bloque-con-color');
  assert.ok(!soloTexto.estilo.includes('background:') && soloTexto.estilo.startsWith('color: #7a1f1f;'));
  // Lo que no es un color no se imprime.
  assert.deepEqual(estiloDeBloque({ colorFondo: 'red; x: y', colorTexto: '"><script>' }, {}), { clase: '', estilo: '' });
});

test('validarColoresDeBloques: el texto elegido se tiene que leer sobre el fondo del bloque, o sobre el de la página si no tiene', () => {
  const bloque = (props, id = 'b') => ({ id, tipo: 'texto', props });
  const revisar = (bloques, paginaFondo = '') => validarColoresDeBloques(bloques, { colorPrincipal: '#aa3300', colorFondoPagina: paginaFondo });
  assert.deepEqual(revisar([bloque({ colorFondo: '#111111', colorTexto: '#ffffff' })]), []);
  assert.deepEqual(revisar([bloque({ colorFondo: '#ffffff' })]), [], 'sin texto elegido no hay nada que revisar');
  const malos = revisar([bloque({ colorFondo: '#111111', colorTexto: '#222222' }, 'x'), bloque({ colorFondo: 'marca', colorTexto: '#b34000' }, 'y')]);
  assert.deepEqual(malos.map((e) => [e.id, e.campo]), [['x', 'colorTexto'], ['y', 'colorTexto']]);
  assert.match(malos[0].mensaje, /no se lee bien/);
  // Sin fondo de bloque: se compara con el de la página (blanco si no tiene uno elegido).
  assert.deepEqual(revisar([bloque({ colorTexto: '#f0f0f0' })]).map((e) => e.campo), ['colorTexto']);
  assert.deepEqual(revisar([bloque({ colorTexto: '#f0f0f0' })], '#111111'), [], 'sobre una página oscura, un texto claro se lee');
  assert.deepEqual(revisar([bloque({ colorTexto: '#111111' })], '#111111').map((e) => e.campo), ['colorTexto']);
});

test('en la tienda: un bloque con color de fondo se pinta con ese color, de punta a punta si se pidió, y los textos se leen', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { colorPrincipal: '#aa3300' });
  await guardar(t, [
    { id: 'a', tipo: 'texto', props: { titulo: 'Con fondo oscuro', texto: 'Se lee.', colorFondo: '#111111', botonTexto: 'Ver', botonEnlace: '/categoria/ofertas' } },
    { id: 'b', tipo: 'valores', props: { titulo1: 'Envíos', colorFondo: 'marca', ancho: 'completo' } },
    { id: 'c', tipo: 'texto', props: { titulo: 'Solo texto de color', colorTexto: '#7a1f1f' } },
    { id: 'd', tipo: 'destacados', props: { titulo: 'Destacados con fondo', colorFondo: '#fef3c7' } },
    { id: 'e', tipo: 'texto', props: { titulo: 'Sin colores' } },
    { tipo: 'catalogo' },
  ]);
  const html = await portada(t);
  const seccion = (id) => html.match(new RegExp(`<section[^>]*aria-labelledby="titulo-${id}"[^>]*>|<section[^>]*id-${id}[^>]*>`))?.[0] ?? '';
  const a = seccion('a');
  assert.ok(a.includes('class="bloque bloque-texto bloque-con-fondo"') && a.includes('style="background: #111111; color: #ffffff;'), a);
  const b = html.match(/<section class="bloque bloque-valores[^"]*"[^>]*>/)[0];
  assert.ok(b.includes('bloque-con-fondo bloque-completo') && b.includes('background: #aa3300;'), 'el color de la marca es el principal de la tienda: ' + b);
  const c = seccion('c');
  assert.ok(c.includes('bloque-con-color') && c.includes('style="color: #7a1f1f;') && !c.includes('background'), c);
  assert.equal(seccion('e').includes('style='), false, 'sin colores no hay style');
  const d = html.match(/<section class="seccion-destacados[^"]*"[^>]*>/)[0];
  assert.ok(d.includes('bloque-con-fondo') && d.includes('background: #fef3c7; color: #111111;'), d);
  // El contenido de un bloque queda en un contenedor propio (para poder alinearlo cuando el fondo llega de punta a punta).
  assert.ok(html.includes('<div class="bloque-interior bloque-contenido'));
  // Si el color principal cambia, el bloque "marca" lo sigue.
  await actualizarAjustes(db, t.tiendaId, { colorPrincipal: '#0044aa' });
  assert.ok((await portada(t)).includes('background: #0044aa;'));
});

test('en la tienda: un color raro guardado a mano en la base no llega como código', async () => {
  const t = await tienda();
  await actualizarAjustes(db, t.tiendaId, { portadaBloques: JSON.stringify([
    { id: 'h', tipo: 'texto', props: { titulo: 'Hostil', colorFondo: 'red; background: url(//evil.com/x)', colorTexto: '"><script>alert(1)</script>', ancho: 'completo' } },
    { tipo: 'catalogo' },
  ]) });
  const html = await portada(t);
  assert.ok(html.includes('Hostil'));
  assert.ok(!/evil\.com|<script>alert|style="[^"]*(url|script)/.test(html), 'nada hostil en el style');
  assert.ok(!html.includes('bloque-con-fondo') && !html.includes('bloque-completo'));
});
