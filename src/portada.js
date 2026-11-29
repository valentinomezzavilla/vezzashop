// La portada de la tienda (la página de inicio) como una lista de bloques: el cliente los ordena, los agrega y los completa desde Diseñar
// (/admin/disenar) y la vidriera los dibuja en ese orden (rutas/tienda.js y vistas/tienda/portada-*.ejs).
//
//  - Cada bloque es { id, tipo, props }. Los tipos (BLOQUES) son un catálogo cerrado, y las props de cada uno se limpian y se recortan con las
//    reglas de sus campos: lo que llega del navegador nunca se imprime tal cual (las vistas lo escapan, los links se validan, las imágenes son
//    archivos propios de la tienda).
//  - Lo que no se mueve de lugar no es un bloque: la cabecera va siempre arriba y el pie siempre abajo (son del diseño de la tienda y no se guardan
//    acá). El catálogo sí es un bloque, siempre uno y uno solo: se puede poner antes o después de los demás.
//  - Un tipo puede pedir un lugar fijo (`posicion: 'arriba' | 'abajo'`): la lista siempre lo deja primero o último, pase lo que pase.
//  - Sin nada guardado la portada es la de siempre (banners, destacados y el catálogo). Las tiendas que habían ordenado sus secciones con el ajuste
//    viejo (portada_secciones) siguen viéndose igual: ese orden se lee como bloques hasta que guarden la portada por primera vez.
//  - Como el resto del diseño por plan, se aplica al leer: si el plan no incluye "Portada personalizable", se ve la de siempre (diseno-por-plan.js).
import { validarEnlace } from './diseno.js';
import { COLORES, CONTRASTE_MINIMO, contraste, textoLegibleSobre, variablesDerivadas } from './diseno-por-plan.js';

export const MAX_BLOQUES = 20;

const ID = /^[a-z0-9_-]{1,20}$/;
// Los archivos que guarda imagenes.js: "<uuid>.webp".
const ARCHIVO_DE_IMAGEN = /^[\w-]{1,80}\.webp$/;

const OPCIONES = {
  alineacion: { izquierda: 'A la izquierda', centro: 'Centrado' },
  fondo: { claro: 'Claro', marca: 'Color de tu marca' },
  lado: { izquierda: 'Imagen a la izquierda', derecha: 'Imagen a la derecha' },
  ancho: { contenedor: 'Dentro de la página', completo: 'De punta a punta' },
};

// Los campos más repetidos. tipo: 'texto' (una línea), 'parrafo', 'opciones', 'enlace' o 'imagen'.
const campoTitulo = (etiqueta = 'Título', max = 80, ayuda = '') => ({ clave: 'titulo', tipo: 'texto', etiqueta, max, ayuda, defecto: '' });
const campoTexto = { clave: 'texto', tipo: 'parrafo', etiqueta: 'Texto', max: 600, ayuda: '', defecto: '' };
const campoBoton = [
  { clave: 'botonTexto', tipo: 'texto', etiqueta: 'Texto del botón', max: 30, ayuda: 'Opcional. El botón aparece cuando están el texto y el link.', defecto: '' },
  { clave: 'botonEnlace', tipo: 'enlace', etiqueta: 'A dónde lleva el botón', max: 300, ayuda: 'Una página de tu tienda (por ejemplo /categoria/ofertas) o un link que empiece con https://', defecto: '' },
];
const opciones = (clave, etiqueta, defecto) => ({ clave, tipo: 'opciones', etiqueta, opciones: OPCIONES[clave], defecto });
// Un color: vacío (el de siempre), #rrggbb y, si `marca`, la palabra "marca" (el color principal de la tienda, que sigue al que ella elija).
const campoColor = (clave, etiqueta, ayuda, { marca = false } = {}) => ({ clave, tipo: 'color', etiqueta, ayuda, marca, grupo: 'estilo', defecto: '' });
// Lo que se puede cambiar del aspecto de casi todos los bloques: el fondo, el color del texto y si el fondo llega de punta a punta.
const camposDeEstilo = [
  campoColor('colorFondo', 'Color de fondo', 'Opcional. Sin elegir, el bloque usa el fondo de tu página.', { marca: true }),
  campoColor('colorTexto', 'Color del texto', 'Opcional. Sin elegir, se usa el que mejor se lee sobre el fondo.'),
  { ...opciones('ancho', 'Ancho del fondo', 'contenedor'), ayuda: 'Solo se nota si el bloque tiene color de fondo.', grupo: 'estilo' },
];

// El catálogo de bloques, en el orden en que se ofrecen. `maximo`: cuántos puede haber. `obligatorio`: tiene que estar siempre (se agrega solo).
// `posicion`: 'arriba' o 'abajo' si tiene que ir siempre primero o último; sin eso, va donde el cliente lo ponga.
export const BLOQUES = {
  banners: {
    titulo: 'Banners de bienvenida',
    ayuda: 'El carrusel con tus imágenes. Las imágenes se cargan en Diseño, en Banners de bienvenida.',
    maximo: 1,
    campos: [],
  },
  destacados: {
    titulo: 'Productos destacados',
    ayuda: 'Los productos que marcaste como destacados.',
    maximo: 1,
    campos: [campoTitulo('Título', 60, 'Si lo dejás vacío se usa el que elegiste en Diseño.'), ...camposDeEstilo],
  },
  ofertas: {
    titulo: 'Ofertas',
    ayuda: 'Los productos que tienen precio promocional.',
    maximo: 1,
    campos: [campoTitulo('Título', 60, 'Si lo dejás vacío dice "Ofertas".'), ...camposDeEstilo],
  },
  texto: {
    titulo: 'Texto',
    ayuda: 'Un título y un párrafo, con un botón si querés.',
    maximo: 6,
    campos: [campoTitulo(), campoTexto, opciones('alineacion', 'Alineación', 'izquierda'), ...campoBoton, ...camposDeEstilo],
  },
  imagen_texto: {
    titulo: 'Imagen y texto',
    ayuda: 'Una imagen al lado de un título y un párrafo.',
    maximo: 6,
    campos: [{ clave: 'imagen', tipo: 'imagen', etiqueta: 'Imagen', ayuda: 'JPG, PNG o WEBP de hasta 5 MB.', defecto: '' }, opciones('lado', 'Dónde va la imagen', 'izquierda'), campoTitulo(), campoTexto, ...campoBoton, ...camposDeEstilo],
  },
  valores: {
    titulo: 'Tres puntos fuertes',
    ayuda: 'Tres frases cortas con lo que te hace distinta: envíos, garantía, atención...',
    maximo: 3,
    campos: [
      campoTitulo('Título de la sección', 60, 'Opcional.'),
      ...[1, 2, 3].flatMap((n) => [
        { clave: `titulo${n}`, tipo: 'texto', etiqueta: `Punto ${n}: título`, max: 40, ayuda: '', defecto: '' },
        { clave: `texto${n}`, tipo: 'texto', etiqueta: `Punto ${n}: texto`, max: 120, ayuda: '', defecto: '' },
      ]),
      ...camposDeEstilo,
    ],
  },
  catalogo: {
    titulo: 'Catálogo de productos',
    ayuda: 'Todos tus productos, con buscador, filtros y categorías. Siempre está, una sola vez: lo podés poner antes o después de los demás.',
    maximo: 1,
    obligatorio: true,
    campos: [],
  },
};
export const TIPOS_DE_BLOQUE = Object.keys(BLOQUES);
export const esTipoDeBloque = (valor) => typeof valor === 'string' && Object.hasOwn(BLOQUES, valor);

// ---------- Limpieza de cada campo ----------

const unaLinea = (valor) => String(valor ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
// Un párrafo conserva sus saltos de línea (hasta un renglón en blanco entre párrafos) y pierde los caracteres de control.
const parrafo = (valor) =>
  String(valor ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, '')
    .split('\n')
    .map((linea) => linea.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// Devuelve { valor, error }: el valor ya limpio (recortado si se pasaba de largo) y, si no era válido, qué decirle al cliente.
function limpiarCampo(campo, entrada) {
  switch (campo.tipo) {
    case 'texto':
    case 'parrafo': {
      // Solo valen los textos: un número, una lista o un objeto en su lugar se ignoran.
      const texto = typeof entrada === 'string' ? entrada : '';
      const limpio = campo.tipo === 'texto' ? unaLinea(texto) : parrafo(texto);
      if (limpio.length > campo.max) return { valor: limpio.slice(0, campo.max).trimEnd(), error: `Máximo ${campo.max} caracteres (tiene ${limpio.length})` };
      return { valor: limpio };
    }
    case 'opciones': {
      const elegida = String(entrada ?? '');
      return Object.hasOwn(campo.opciones, elegida) ? { valor: elegida } : { valor: campo.defecto, error: entrada === undefined || entrada === '' ? undefined : 'Elegí una de las opciones' };
    }
    case 'enlace': {
      const resultado = validarEnlace(typeof entrada === 'string' ? entrada.trim() : '');
      if (resultado.error) return { valor: '', error: resultado.error };
      return resultado.valor.length > campo.max ? { valor: '', error: `El link puede tener hasta ${campo.max} caracteres` } : { valor: resultado.valor };
    }
    case 'color': {
      const elegido = typeof entrada === 'string' ? entrada.trim().toLowerCase() : '';
      if (elegido === '') return { valor: '' };
      if (elegido === 'marca' && campo.marca) return { valor: 'marca' };
      return /^#[0-9a-f]{6}$/.test(elegido) ? { valor: elegido } : { valor: '', error: 'Elegí un color' };
    }
    case 'imagen': {
      if (entrada === undefined || entrada === null || entrada === '') return { valor: '' };
      return typeof entrada === 'string' && ARCHIVO_DE_IMAGEN.test(entrada) ? { valor: entrada } : { valor: '', error: 'La imagen no es válida: subila de nuevo' };
    }
    default:
      return { valor: campo.defecto ?? '' };
  }
}

// Lo guardado con campos que ya no existen: el "Fondo" de un bloque de Texto (claro o del color de la marca) pasó a ser su color de fondo.
function migrar(tipo, crudo) {
  if (tipo === 'texto' && crudo.fondo === 'marca' && !crudo.colorFondo) return { ...crudo, colorFondo: 'marca' };
  return crudo;
}

// Las props de un bloque, completas y limpias. Devuelve { props, errores: [{ campo, mensaje }] }.
function limpiarProps(tipo, entrada) {
  const props = {};
  const errores = [];
  const crudo = migrar(tipo, entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : {});
  for (const campo of BLOQUES[tipo].campos) {
    const { valor, error } = limpiarCampo(campo, crudo[campo.clave]);
    props[campo.clave] = valor;
    if (error) errores.push({ campo: campo.clave, mensaje: error });
  }
  return { props, errores };
}

// Las props de un bloque recién agregado: todo vacío (un bloque sin contenido no se ve en la tienda: nunca se publica texto de relleno).
export const propsPorDefecto = (tipo) => limpiarProps(tipo, {}).props;

// ---------- La lista de bloques ----------

const CATALOGO = { id: 'catalogo', tipo: 'catalogo', props: {} };
export const PORTADA_POR_DEFECTO = [
  { id: 'banners', tipo: 'banners', props: {} },
  { id: 'destacados', tipo: 'destacados', props: {} },
  CATALOGO,
];
export const portadaPorDefecto = () => PORTADA_POR_DEFECTO.map((bloque) => ({ ...bloque, props: { ...bloque.props } }));

// Limpia una lista de bloques que llegó de afuera (la base o el editor): descarta lo que no es un bloque, repone lo que falta (el catálogo), respeta el
// máximo de cada tipo y los lugares fijos, y limpia las props de cada uno. Devuelve { bloques, errores: [{ id, tipo, campo, mensaje }] }: los errores son
// lo que se descartó o se recortó; quien guarda decide si con errores no guarda (el editor) o sigue con lo que quedó (la lectura de la base).
export function normalizarBloques(entrada) {
  const errores = [];
  const lista = Array.isArray(entrada) ? entrada : [];
  const bloques = [];
  const usados = new Set();
  const cuantos = {};
  let contador = 0;
  const idNuevo = (preferido) => {
    if (typeof preferido === 'string' && ID.test(preferido) && !usados.has(preferido)) return preferido;
    let id;
    do id = `b${(contador += 1)}`;
    while (usados.has(id));
    return id;
  };
  for (const crudo of lista) {
    if (!crudo || typeof crudo !== 'object') continue;
    if (!esTipoDeBloque(crudo.tipo)) {
      errores.push({ id: String(crudo.id ?? ''), tipo: String(crudo.tipo ?? ''), campo: null, mensaje: 'Ese tipo de bloque no existe' });
      continue;
    }
    const definicion = BLOQUES[crudo.tipo];
    cuantos[crudo.tipo] = (cuantos[crudo.tipo] ?? 0) + 1;
    if (cuantos[crudo.tipo] > definicion.maximo) {
      errores.push({ id: String(crudo.id ?? ''), tipo: crudo.tipo, campo: null, mensaje: `Solo puede haber ${definicion.maximo === 1 ? 'uno' : definicion.maximo} de "${definicion.titulo}"` });
      continue;
    }
    if (bloques.length >= MAX_BLOQUES) {
      errores.push({ id: String(crudo.id ?? ''), tipo: crudo.tipo, campo: null, mensaje: `Una portada puede tener hasta ${MAX_BLOQUES} bloques` });
      continue;
    }
    const id = idNuevo(crudo.id);
    usados.add(id);
    const { props, errores: delBloque } = limpiarProps(crudo.tipo, crudo.props);
    for (const e of delBloque) errores.push({ id, tipo: crudo.tipo, ...e });
    bloques.push({ id, tipo: crudo.tipo, props });
  }
  // Lo obligatorio (el catálogo) se repone solo, al final.
  for (const [tipo, definicion] of Object.entries(BLOQUES)) {
    if (definicion.obligatorio && !bloques.some((b) => b.tipo === tipo)) bloques.push({ id: idNuevo(tipo), tipo, props: limpiarProps(tipo, {}).props });
  }
  // Los de lugar fijo, primero o último (sin alterar el orden de los demás).
  const lugar = (bloque) => BLOQUES[bloque.tipo].posicion ?? 'libre';
  const ordenados = [...bloques.filter((b) => lugar(b) === 'arriba'), ...bloques.filter((b) => lugar(b) === 'libre'), ...bloques.filter((b) => lugar(b) === 'abajo')];
  return { bloques: ordenados, errores };
}

// Lo que se guarda en la base: la lista ya limpia, como texto. Vacío es "la de siempre".
export const textoDeBloques = (bloques) => JSON.stringify(normalizarBloques(bloques).bloques);

// Lo guardado como lista de bloques, o null si no hay nada (o no se entiende): ahí manda el orden viejo o el de siempre.
export function leerBloques(texto) {
  if (typeof texto !== 'string' || texto.trim() === '') return null;
  try {
    const lista = JSON.parse(texto);
    return Array.isArray(lista) ? normalizarBloques(lista).bloques : null;
  } catch {
    return null;
  }
}

// El orden que se elegía con el ajuste anterior (portada_secciones: "ofertas,banners"), como bloques. Solo existen los tres tipos de entonces.
const SECCIONES_DE_ANTES = ['banners', 'ofertas', 'destacados'];
function bloquesDeSecciones(texto) {
  const secciones = [...new Set(String(texto ?? '').split(',').map((s) => s.trim()))].filter((s) => SECCIONES_DE_ANTES.includes(s));
  return normalizarBloques([...secciones.map((tipo) => ({ id: tipo, tipo, props: {} })), CATALOGO]).bloques;
}

// La portada que ve la vidriera para estos ajustes (ya con lo que incluye el plan: ver aplicarFunciones): la guardada, y si no hay, el orden de antes.
export function bloquesDeAjustes(ajustes) {
  return leerBloques(ajustes?.portadaBloques) ?? bloquesDeSecciones(ajustes?.portadaSecciones ?? 'banners,destacados');
}

// ---------- Colores de cada bloque ----------

const esColor = (valor) => typeof valor === 'string' && /^#[0-9a-f]{6}$/.test(valor);
// El color elegido para un bloque, ya resuelto: "marca" es el color principal de la tienda. Vacío si no hay (o no es válido).
export const resolverColorDeBloque = (valor, colorPrincipal) => (valor === 'marca' ? (esColor(colorPrincipal) ? colorPrincipal : '') : esColor(valor) ? valor : '');

// Cómo se pinta un bloque en la vidriera según sus colores: { clase, estilo }, para <section class="bloque ${clase}" style="${estilo}">. Sin colores, nada.
// Con fondo se redefinen las variables de texto y de bordes de ese bloque (como en el pie), así todo lo que lleva adentro se lee: las tarjetas de producto
// de unos destacados, un botón... Sin texto elegido, el que mejor se lee sobre el fondo. Todo sale de colores ya validados (#rrggbb), así que se imprime tal cual.
export function estiloDeBloque(props, ajustes = {}) {
  const fondo = resolverColorDeBloque(props?.colorFondo, ajustes.colorPrincipal);
  const letraElegida = esColor(props?.colorTexto) ? props.colorTexto : '';
  if (!fondo && !letraElegida) return { clase: '', estilo: '' };
  const base = fondo || (esColor(ajustes.colorFondo) ? ajustes.colorFondo : COLORES.colorFondo.defecto);
  const letra = letraElegida || textoLegibleSobre(base);
  const clases = [fondo ? 'bloque-con-fondo' : 'bloque-con-color'];
  if (fondo && props.ancho === 'completo') clases.push('bloque-completo');
  return { clase: clases.join(' '), estilo: `${fondo ? `background: ${fondo}; ` : ''}color: ${letra}; ${variablesDerivadas(base, letra)}` };
}

// Los colores de los bloques tienen que leerse: el texto elegido sobre su fondo (o sobre el de la página, si el bloque no tiene). Devuelve errores como los de
// normalizarBloques. Se revisa de más a más: un texto sin fondo elegido usa el fondo de la página que se vaya a guardar (`colorFondoPagina`).
export function validarColoresDeBloques(bloques, { colorPrincipal, colorFondoPagina } = {}) {
  const errores = [];
  for (const bloque of bloques) {
    const letra = bloque.props?.colorTexto;
    if (!esColor(letra)) continue;
    const fondo = resolverColorDeBloque(bloque.props.colorFondo, colorPrincipal) || (esColor(colorFondoPagina) ? colorFondoPagina : COLORES.colorFondo.defecto);
    if (contraste(letra, fondo) < CONTRASTE_MINIMO) {
      errores.push({ id: bloque.id, tipo: bloque.tipo, campo: 'colorTexto', mensaje: 'El texto no se lee bien sobre ese fondo. Elegí colores más distintos entre sí (contraste mínimo 4,5 a 1).' });
    }
  }
  return errores;
}

// Los archivos de imagen que usan estos bloques (para saber cuáles se pueden borrar).
export const imagenesDeBloques = (bloques) => new Set(bloques.map((b) => b.props?.imagen).filter(Boolean));

// ¿Dos listas son la misma portada? (para no guardar una versión anterior idéntica a la actual)
export const mismaPortada = (a, b) => JSON.stringify(a) === JSON.stringify(b);
