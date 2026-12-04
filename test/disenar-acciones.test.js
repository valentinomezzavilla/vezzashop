// Lo que hace el editor Diseñar con un toque (publico/disenar/acciones.js): duplicar, ocultar, copiar y pegar el diseño, los estilos rápidos, los bloques ya diseñados, las plantillas,
// las combinaciones de colores, deshacer y rehacer. Son cuentas puras (sin la página), así que se prueban acá. Lo importante: lo que el editor arma con un toque se tiene que poder
// guardar tal cual (el servidor lo vuelve a validar con src/portada.js) y lo que el editor avisa (programado, vencido, link de video) tiene que decir lo mismo que el servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOQUES, RECETAS, datosDeVideo, estadoDeBloque as estadoEnElServidor, estiloDeBloque, normalizarBloques, propsPorDefecto, validarColoresDeBloques } from '../src/portada.js';
import { PALETAS, PLANTILLAS, paletasParaElEditor, plantillasParaElEditor } from '../src/plantillas-diseno.js';
import { ELEMENTOS } from '../src/diseno-editor.js';
import { CLAVES_DE_FUNCIONES } from '../src/diseno-por-plan.js';
import {
  CLAVES_DE_PALETA,
  aplicarAjustes,
  arreglarColores,
  avisosDeBloque,
  bloqueDeReceta,
  cambiosDePaleta,
  coloresDeLaMarca,
  coloresQueSeLeen,
  copiarDiseno,
  crearHistorial,
  duplicarBloque,
  estadoDeBloque,
  estiloRapidoActual,
  estilosRapidos,
  fechaCorta,
  instanteDe,
  miniaturaDeVideo,
  paletaActual,
  pegarDiseno,
  portadaDePlantilla,
  propsNuevas,
  proveedorDeVideo,
  segundoColorDeDegrade,
  seMuestra,
} from '../src/publico/disenar/acciones.js';
import { temaDe, temaDeBloque } from '../src/publico/disenar/tema.js';
import { CLAVES_DE_PALETA as CLAVES_DEL_SERVIDOR } from '../src/plantillas-diseno.js';

// El catálogo tal como lo recibe el editor (sin funciones: viaja como JSON).
const catalogo = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(BLOQUES).map(([tipo, b]) => [tipo, { titulo: b.titulo, ayuda: b.ayuda, icono: b.icono, seccion: b.seccion, maximo: b.maximo, obligatorio: Boolean(b.obligatorio), campos: b.campos }]))));
const bloque = (tipo, props = {}, id = `b-${tipo}`) => ({ id, tipo, props: { ...propsNuevas(catalogo, tipo), ...props } });
const todosLosPermisos = Object.fromEntries(CLAVES_DE_FUNCIONES.map((clave) => [clave, true]));
// Fechas en la hora de la Argentina, como las escribe el campo de fecha (AAAA-MM-DDTHH:MM).
const AHORA = Date.parse('2026-06-15T12:00:00-03:00');
const PRINCIPALES = ['#1a1a1a', '#9a3412', '#2563eb', '#fde68a', '#ffffff', '#16a34a', '#7c3aed', '#db2777', '#0891b2', '#ca8a04'];

test('el bloque nuevo del editor es igual al que arma el servidor por defecto (sin texto de relleno)', () => {
  for (const tipo of Object.keys(BLOQUES)) assert.deepEqual(propsNuevas(catalogo, tipo), propsPorDefecto(tipo), tipo);
});

test('cuándo se ve un bloque: el editor y el servidor dicen lo mismo, y los avisos de la tarjeta lo explican', () => {
  const casos = [
    bloque('texto'),
    bloque('texto', { oculto: true }),
    bloque('texto', { desde: '2026-06-20T09:00' }),
    bloque('texto', { desde: '2026-06-10T09:00' }),
    bloque('texto', { hasta: '2026-06-14T23:59' }),
    bloque('texto', { hasta: '2026-07-01T00:00' }),
    bloque('texto', { desde: '2026-06-01T00:00', hasta: '2026-06-30T00:00' }),
    bloque('texto', { hasta: 'cualquier cosa' }),
    bloque('cuenta', { fin: '2026-06-20T00:00' }),
    bloque('cuenta', { fin: '2026-06-15T11:59' }),
    bloque('cuenta'),
    bloque('catalogo', { oculto: true }),
    bloque('portada', { mostrarEn: 'celular' }),
  ];
  for (const caso of casos) assert.equal(estadoDeBloque(caso, catalogo, AHORA), estadoEnElServidor(caso, AHORA), JSON.stringify(caso.props));
  const textos = (b) => avisosDeBloque(b, catalogo, AHORA).map((a) => a.texto);
  assert.deepEqual(textos(casos[0]), []);
  assert.deepEqual(textos(casos[1]), ['Oculto']);
  assert.deepEqual(textos(casos[2]), ['Aparece el 20/06 09:00']);
  assert.deepEqual(textos(casos[4]), ['Ya no se ve: venció']);
  assert.deepEqual(textos(casos[5]), ['Hasta el 01/07 00:00']);
  assert.deepEqual(textos(casos[9]), ['La cuenta ya terminó']);
  assert.deepEqual(textos(casos[10]), ['Falta la fecha de cierre']);
  assert.deepEqual(textos(casos[12]), ['Solo en celular']);
  // La hora es la de la Argentina, esté donde esté la computadora; el año se muestra solo si no es este.
  assert.equal(instanteDe('2026-06-15T12:00'), AHORA);
  assert.ok(Number.isNaN(instanteDe('15/06/2026')));
  assert.equal(fechaCorta('2027-01-02T08:05', AHORA), '02/01/2027 08:05');
});

test('los campos que dependen de otro se muestran solo cuando corresponde', () => {
  const campo = (mostrarSi) => ({ clave: 'x', mostrarSi });
  assert.ok(seMuestra({ clave: 'x' }, {}));
  assert.ok(seMuestra(campo({ disposicion: 'sobre' }), { disposicion: 'sobre' }));
  assert.ok(!seMuestra(campo({ disposicion: 'sobre' }), { disposicion: 'dividido' }));
  assert.ok(seMuestra(campo({ imagen: true }), { imagen: 'foto.webp' }));
  assert.ok(!seMuestra(campo({ imagen: true }), { imagen: '' }));
  assert.ok(seMuestra(campo({ estilo: ['iconos', 'tarjetas'] }), { estilo: 'tarjetas' }));
  assert.ok(!seMuestra(campo({ estilo: ['iconos', 'tarjetas'] }), { estilo: 'numeros' }));
  // El velo de la portada solo tiene sentido con la foto de fondo.
  const velo = BLOQUES.portada.campos.find((c) => c.clave === 'velo');
  assert.ok(seMuestra(velo, { disposicion: 'sobre', imagen: 'a.webp' }));
  assert.ok(!seMuestra(velo, { disposicion: 'dividido', imagen: 'a.webp' }));
});

test('duplicar copia todo con otro id; copiar y pegar el diseño lleva solo los colores, el aire, la forma y el movimiento', () => {
  const original = bloque('texto', { titulo: 'Hola', colorFondo: 'marca', ancho: 'completo', forma: 'ola', animacion: 'subir', espaciado: 'amplio', oculto: true, hasta: '2026-07-01T00:00' });
  const copia = duplicarBloque(original, 'nuevo');
  assert.equal(copia.id, 'nuevo');
  assert.deepEqual(copia.props, original.props);
  copia.props.titulo = 'Otro';
  assert.equal(original.props.titulo, 'Hola', 'la copia no comparte nada con el original');

  const diseno = copiarDiseno(original, catalogo);
  assert.deepEqual(Object.keys(diseno).sort(), ['animacion', 'ancho', 'colorFondo', 'colorFondo2', 'colorTexto', 'espaciado', 'forma'].sort());
  const destino = bloque('testimonios', { titulo: 'Opiniones', texto1: 'Muy lindo' });
  assert.equal(pegarDiseno(destino, diseno, catalogo), 5);
  assert.equal(destino.props.colorFondo, 'marca');
  assert.equal(destino.props.forma, 'ola');
  assert.equal(destino.props.titulo, 'Opiniones', 'el contenido no cambia');
  assert.equal(destino.props.oculto, false, 'cuándo se ve tampoco');
  assert.equal(pegarDiseno(destino, diseno, catalogo), 0, 'pegar dos veces no cambia nada');
  // Un espacio no tiene colores ni movimiento: no toma nada.
  const espacio = bloque('espacio');
  assert.equal(pegarDiseno(espacio, diseno, catalogo), 0);
  assert.deepEqual(espacio.props, propsNuevas(catalogo, 'espacio'));
  // Lo pegado sigue siendo un bloque válido.
  assert.deepEqual(normalizarBloques([destino]).errores, []);
});

test('el editor revisa los colores igual que el servidor, y arreglarColores deja todo listo para guardar', () => {
  const fondos = ['', 'marca', '#111111', '#ffffff', '#fde68a', '#2563eb', '#16a34a'];
  const segundos = ['', 'marca', '#111111', '#ffffff', '#7c3aed', '#fef3c7'];
  const textos = ['', '#ffffff', '#111111', '#9a3412'];
  for (const colorPrincipal of PRINCIPALES) {
    for (const colorFondoPagina of ['#ffffff', '#18181b', '#f5efe6']) {
      const opciones = { colorPrincipal, colorFondoPagina };
      const bloques = [];
      for (const colorFondo of fondos) for (const colorFondo2 of segundos) for (const colorTexto of textos) bloques.push(bloque('texto', { colorFondo, colorFondo2, colorTexto }, `b${bloques.length}`));
      const conError = new Set(validarColoresDeBloques(bloques, opciones).map((e) => e.id));
      for (const b of bloques) assert.equal(coloresQueSeLeen(b.props, opciones), !conError.has(b.id), JSON.stringify({ opciones, props: b.props }));
      const arreglados = arreglarColores(bloques, opciones);
      assert.equal(arreglados, conError.size);
      assert.deepEqual(validarColoresDeBloques(bloques, opciones), [], JSON.stringify(opciones));
    }
  }
});

test('el segundo color de un degradé siempre se lee con un mismo texto, y el boceto pinta el degradé como la tienda', () => {
  for (const color of [...PRINCIPALES, '#808080', '#ff0000', '#00ffff', '#777777']) {
    const otro = segundoColorDeDegrade(color);
    if (!otro) continue;
    assert.deepEqual(validarColoresDeBloques([bloque('texto', { colorFondo: color, colorFondo2: otro })], { colorPrincipal: color }), [], color);
  }
  assert.equal(segundoColorDeDegrade('nada'), null);
  // El boceto del editor usa los mismos dos colores y el mismo texto que la tienda.
  let comparados = 0;
  for (const colorPrincipal of PRINCIPALES) {
    const ajustes = { colorPrincipal };
    const tema = temaDe(ajustes, ELEMENTOS);
    const props = { colorFondo: 'marca', colorFondo2: segundoColorDeDegrade(colorPrincipal) ?? '#111111' };
    const servidor = estiloDeBloque(props, ajustes);
    const [, uno, dos] = servidor.estilo.match(/linear-gradient\(135deg, (#[0-9a-f]{6}), (#[0-9a-f]{6})\)/) ?? [];
    const texto = servidor.estilo.match(/; color: (#[0-9a-f]{6});/)?.[1];
    const propio = temaDeBloque(props, ajustes, tema);
    if (uno === dos || !dos) continue;
    assert.deepEqual(propio, { fondo: uno, fondo2: dos, texto, completo: false }, colorPrincipal);
    comparados++;
  }
  assert.ok(comparados >= 8, `se compararon ${comparados} degradés`);
});

test('los estilos rápidos se pueden guardar con cualquier combinación de colores, y el editor marca el que está puesto', () => {
  for (const [clave, paleta] of Object.entries(PALETAS)) {
    const estilo = cambiosDePaleta(paleta);
    const opciones = { colorPrincipal: estilo.colorPrincipal, colorFondoPagina: estilo.colorFondo };
    const lista = estilosRapidos(estilo);
    assert.ok(lista.length >= 5, clave);
    assert.deepEqual(lista.slice(0, 5).map((e) => e.clave), ['nada', 'suave', 'recuadro', 'marca', 'contraste']);
    for (const opcion of lista) {
      const b = bloque('texto', { titulo: 'Hola', ...opcion.props });
      assert.deepEqual(normalizarBloques([b]).errores, [], `${clave}/${opcion.clave}`);
      // "Tu marca" con un color principal que no deja leer nada en degradé se arregla; el resto ya viene bien.
      arreglarColores([b], opciones);
      assert.deepEqual(validarColoresDeBloques([b], opciones), [], `${clave}/${opcion.clave}`);
      if (b.props.colorFondo2 === opcion.props.colorFondo2) assert.equal(estiloRapidoActual(b.props, estilo), opcion.clave, `${clave}/${opcion.clave}`);
    }
  }
  assert.equal(estiloRapidoActual(bloque('texto', { colorFondo: '#123456' }).props, { colorPrincipal: '#1a1a1a' }), '');
});

test('los bloques ya diseñados (recetas) se agregan válidos y legibles con cualquier color de marca', () => {
  assert.ok(RECETAS.length >= 6);
  for (const receta of RECETAS) {
    for (const colorPrincipal of PRINCIPALES) {
      const opciones = { colorPrincipal, colorFondoPagina: '#ffffff' };
      const b = bloqueDeReceta(receta, catalogo, 'nuevo', opciones);
      assert.equal(b.id, 'nuevo');
      assert.equal(b.tipo, receta.tipo);
      const { errores } = normalizarBloques([b]);
      assert.deepEqual(errores, [], `${receta.clave} con ${colorPrincipal}`);
      assert.deepEqual(validarColoresDeBloques([b], opciones), [], `${receta.clave} con ${colorPrincipal}`);
    }
  }
});

test('una plantilla arma la portada entera y conserva lo que la tienda ya había cargado', () => {
  const plantillas = plantillasParaElEditor();
  let n = 0;
  const crearId = () => `p${++n}`;
  const actuales = [
    bloque('portada', { titulo: 'Mi título', imagen: 'foto.webp', botonTexto: 'Comprar', botonEnlace: '/#catalogo', colorFondo: '#111111' }, 'a'),
    bloque('texto', { titulo: 'Quiénes somos', texto: 'Una tienda de barrio.' }, 'b'),
    bloque('cuenta', { titulo: 'Promo', fin: '2026-12-31T23:59' }, 'c'),
    bloque('catalogo', {}, 'd'),
  ];
  for (const [clave, plantilla] of Object.entries(plantillas)) {
    const { bloques, quitados } = portadaDePlantilla(plantilla, actuales, catalogo, crearId);
    assert.equal(bloques.filter((b) => b.tipo === 'catalogo').length, 1, `${clave}: un solo catálogo`);
    assert.equal(new Set(bloques.map((b) => b.id)).size, bloques.length, `${clave}: ids únicos`);
    assert.deepEqual(normalizarBloques(bloques).errores, [], clave);
    const portada = bloques.find((b) => b.tipo === 'portada');
    if (portada) {
      // El contenido pasa; el diseño lo pone la plantilla.
      assert.equal(portada.props.titulo, 'Mi título', clave);
      assert.equal(portada.props.imagen, 'foto.webp', clave);
      assert.equal(portada.props.botonEnlace, '/#catalogo', clave);
      const deLaPlantilla = PLANTILLAS[clave].bloques.find((b) => b.tipo === 'portada').props ?? {};
      assert.equal(portada.props.colorFondo, deLaPlantilla.colorFondo ?? '', clave);
    } else {
      assert.ok(quitados.includes(BLOQUES.portada.titulo), `${clave}: avisa que la portada queda afuera`);
    }
    if (!bloques.some((b) => b.tipo === 'cuenta')) assert.ok(quitados.includes(BLOQUES.cuenta.titulo), `${clave}: avisa que la cuenta regresiva queda afuera`);
    // Con los colores de la plantilla, todo se lee.
    const opciones = { colorPrincipal: plantilla.estilo.colorPrincipal, colorFondoPagina: plantilla.estilo.colorFondo };
    arreglarColores(bloques, opciones);
    assert.deepEqual(validarColoresDeBloques(bloques, opciones), [], clave);
  }
  // Una portada vacía también funciona (y no avisa nada).
  const vacia = portadaDePlantilla(plantillas.minimal, [], catalogo, crearId);
  assert.deepEqual(vacia.quitados, []);
  assert.ok(vacia.bloques.length > 1);
});

test('las combinaciones de colores respetan el plan y se reconocen cuando están puestas', () => {
  assert.deepEqual(CLAVES_DE_PALETA, CLAVES_DEL_SERVIDOR);
  const paletas = paletasParaElEditor();
  const estilo = { colorPrincipal: '#000000', colorFondo: '', pieEstilo: 'claro' };
  assert.deepEqual(aplicarAjustes(estilo, cambiosDePaleta(paletas.clasica), ELEMENTOS, todosLosPermisos), []);
  assert.equal(paletaActual(estilo, paletas), 'clasica');
  // Sin la función de colores, solo cambia lo que el plan deja (y se dice qué quedó afuera).
  const limitado = { colorPrincipal: '#000000' };
  const faltan = aplicarAjustes(limitado, cambiosDePaleta(paletas.terracota ?? Object.values(paletas)[1]), ELEMENTOS, { ...todosLosPermisos, colores: false });
  assert.ok(faltan.includes('colores'));
  assert.equal(limitado.colorFondo, undefined, 'el fondo es de la función de colores');
  // Lo que ya está igual no cuenta como "quedó afuera".
  const igual = { fuenteTitulos: '' };
  assert.deepEqual(aplicarAjustes(igual, { fuenteTitulos: '' }, ELEMENTOS, { ...todosLosPermisos, fuentes: false }), []);
  // Lo que no es un ajuste de la tienda se ignora.
  const otro = {};
  aplicarAjustes(otro, { inventado: 'x' }, ELEMENTOS, todosLosPermisos);
  assert.deepEqual(otro, {});
});

test('deshacer y rehacer: cada cambio vuelve atrás, lo escrito seguido cuenta como uno y un cambio nuevo borra lo que se podía rehacer', () => {
  let reloj = 0;
  const historial = crearHistorial({ limite: 3, agrupar: 1000, ahora: () => reloj });
  assert.ok(!historial.puedeDeshacer && !historial.puedeRehacer);
  assert.equal(historial.deshacer('A'), null);
  historial.antes('A');
  assert.equal(historial.deshacer('B'), 'A');
  assert.equal(historial.rehacer('A'), 'B');
  assert.ok(!historial.puedeRehacer);
  // Escribir letra por letra en el mismo campo: un solo paso.
  historial.antes('B', 'titulo');
  reloj = 300;
  historial.antes('B1', 'titulo');
  reloj = 600;
  historial.antes('B12', 'titulo');
  assert.equal(historial.deshacer('B123'), 'B');
  // Pasado un rato, sí es otro paso.
  historial.antes('B', 'titulo');
  reloj = 5000;
  historial.antes('C', 'titulo');
  assert.equal(historial.deshacer('D'), 'C');
  assert.ok(historial.puedeRehacer);
  historial.antes('C', null);
  assert.ok(!historial.puedeRehacer, 'un cambio nuevo borra lo que se podía rehacer');
  // Hasta `limite` pasos.
  const corto = crearHistorial({ limite: 3 });
  for (const foto of ['1', '2', '3', '4', '5']) corto.antes(foto);
  assert.equal(corto.deshacer('6'), '5');
  assert.equal(corto.deshacer('5'), '4');
  assert.equal(corto.deshacer('4'), '3');
  assert.equal(corto.deshacer('3'), null);
});

test('el link de un video: el editor avisa lo mismo que acepta el servidor, y muestra la foto de los de YouTube', () => {
  const links = [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ?t=10',
    'https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x',
    'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://vimeo.com/76979871',
    'https://player.vimeo.com/video/76979871',
    'https://www.youtube.com/watch?v=corto',
    'https://example.com/video.mp4',
    'javascript:alert(1)',
    'no es un link',
    '',
  ];
  for (const link of links) {
    const servidor = datosDeVideo(link);
    const proveedor = proveedorDeVideo(link);
    assert.equal(Boolean(proveedor), Boolean(servidor), link);
    if (servidor) assert.equal(proveedor.toLowerCase(), servidor.proveedor, link);
  }
  assert.equal(miniaturaDeVideo('https://youtu.be/dQw4w9WgXcQ'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
  assert.equal(miniaturaDeVideo('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
  assert.equal(miniaturaDeVideo('https://vimeo.com/76979871'), null);
  assert.equal(miniaturaDeVideo('nada'), null);
});

test('los colores de la marca y los ya usados van a mano en cada selector: sin repetirse y solo colores válidos', () => {
  const bloques = [
    { id: 'a', tipo: 'texto', props: { colorFondo: 'marca', colorFondo2: '#111111', colorTexto: '#FFFFFF' } },
    { id: 'b', tipo: 'texto', props: { colorFondo: '#ABCDEF', colorTexto: 'rojo' } },
  ];
  const marca = { colorPrincipal: '#4300c9', colorSecundario: '#ede9fe', colorAcento: '#ff8800' };
  const estilo = { colorPrincipal: '#4300c9', colorFondo: '#ffffff', colorTexto: '', colorFranja: '#111111', colorPie: 'no-es-color' };
  const { marca: deLaMarca, usados } = coloresDeLaMarca({ marca, estilo, bloques });
  assert.deepEqual(deLaMarca.map((c) => [c.color, c.nombre]), [['#4300c9', 'Principal'], ['#ede9fe', 'Secundario'], ['#ff8800', 'Acento']]);
  // Los de la página primero, después los de los bloques; el #111111 de la franja no se repite en el degradé del bloque y el blanco escrito en mayúsculas ya estaba.
  assert.deepEqual(usados.map((c) => [c.color, c.nombre]), [['#ffffff', 'Fondo de la página'], ['#111111', 'Franja de arriba'], ['#abcdef', '#abcdef']]);
  // El principal de la página manda sobre el del kit; si son distintos, el del kit también queda a mano.
  assert.deepEqual(coloresDeLaMarca({ marca, estilo: { colorPrincipal: '#123456' } }).marca.map((c) => c.color), ['#123456', '#ede9fe', '#ff8800', '#4300c9']);
  // Sin nada cargado, no hay nada que mostrar (y no se rompe).
  assert.deepEqual(coloresDeLaMarca(), { marca: [], usados: [] });
  assert.equal(coloresDeLaMarca({ estilo: Object.fromEntries(['colorFondo', 'colorTexto', 'colorTarjetas', 'colorCabecera', 'colorFranja', 'colorPie'].map((k, i) => [k, `#00000${i}`])) }, { maxUsados: 3 }).usados.length, 3);
});
