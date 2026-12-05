// Las barras de Diseño (tamaño del logo, esquinas, productos por fila, ancho de la página y proporción de la foto): hasta dónde llega cada una, cómo se lee lo elegido y las cuentas que lo
// llevan a medidas. Sin DOM ni Node: lo usan el servidor (la hoja de estilos de la tienda, ver diseno.js y diseno-por-plan.js) y el navegador (las vistas previas de Diseño y de Diseñar), así
// lo que se ve al mover una barra es justo lo que queda en la tienda.

// `defecto` es lo de siempre (lo que dice tienda.css): con ese valor la hoja de estilos de la tienda no agrega nada.
// El alto del logo en la cabecera, en px (antes eran tres nombres: 32, 40 y 56 px). 56 queda justo a la mitad de lo que puede medir.
export const LOGO_ALTO = { min: 32, max: 112, paso: 2, defecto: 40 };
// Cuánto se redondean los botones, las tarjetas y las fotos, en %: al 100 son las de siempre (los botones, en píldora) y al 0 todo va en ángulo recto.
export const REDONDEO = { min: 0, max: 100, paso: 5, defecto: 100 };
// Cuántas tarjetas de producto entran por fila en la computadora.
export const POR_FILA = { min: 2, max: 6, paso: 1, defecto: 4 };
// El ancho máximo del contenido, en px. Lo último de la barra es "todo el ancho de la pantalla", sin tope.
export const ANCHO_PAGINA = { min: 800, max: 1680, paso: 40, defecto: 1240 };
// El alto de la foto de las tarjetas, en % de su ancho: 100 es la cuadrada de los mosaicos, 125 la vertical (4:5) y 75 la apaisada (4:3).
export const FOTO_ALTO = { min: 65, max: 150, paso: 5, defecto: 100 };

// Todas juntas, por el nombre del ajuste. `muestra`: la miniatura que la acompaña (ver muestras.js; el logo se ve en la cabecera de la vista previa).
export const RANGOS = {
  logoTamano: { ...LOGO_ALTO, etiqueta: 'Tamaño del logo', extremos: ['Chico', 'Grande'], ayuda: 'En el celular no pasa de 44 px.' },
  esquinas: { ...REDONDEO, etiqueta: 'Esquinas', extremos: ['Rectas', 'Redondeadas'], ayuda: 'Se aplica a los botones, las tarjetas, las fotos y los campos.', muestra: 'esquinas' },
  tarjetas: { ...POR_FILA, etiqueta: 'Productos por fila', extremos: ['Menos', 'Más'], ayuda: 'En la tableta entra una menos y en el celular se ven siempre de a dos.', muestra: 'columnas' },
  anchoPagina: { ...ANCHO_PAGINA, etiqueta: 'Ancho de la página', extremos: ['Angosto', 'Todo el ancho'], ayuda: 'Hasta dónde se estira el contenido en las pantallas grandes.', muestra: 'ancho' },
  tarjetaFoto: { ...FOTO_ALTO, etiqueta: 'Proporción de la foto', extremos: ['Apaisada', 'Vertical'], ayuda: 'La foto de cada producto en las listas. En la página del producto no cambia.', muestra: 'foto' },
};

// Un valor que llegó de un formulario (o de donde sea): el número entero si está dentro de la barra, o null.
export function valorDeRango(clave, entrada) {
  const { min, max } = RANGOS[clave];
  const texto = String(entrada ?? '').trim();
  const numero = /^\d{1,4}$/.test(texto) ? Number(texto) : NaN;
  return numero >= min && numero <= max ? numero : null;
}
export const mensajeDeRango = (clave) => `Elegí un valor entre ${RANGOS[clave].min} y ${RANGOS[clave].max}`;

// Lo elegido, escrito: lo que se lee junto a la barra y cambia mientras se la arrastra.
export function lectura(clave, valor) {
  switch (clave) {
    case 'logoTamano':
      return `${valor} px de alto`;
    case 'esquinas':
      if (valor >= REDONDEO.max) return 'Redondeadas: botones en forma de píldora';
      return valor <= REDONDEO.min ? 'Rectas: todo en ángulo recto' : `${valor} % de redondeo`;
    case 'tarjetas':
      return `${valor} por fila en la computadora`;
    case 'anchoPagina':
      return valor >= ANCHO_PAGINA.max ? 'Todo el ancho de la pantalla' : `${valor} px como máximo`;
    case 'tarjetaFoto':
      return valor === 100 ? 'Cuadrada: tan alta como ancha' : `${valor > 100 ? 'Vertical' : 'Apaisada'}: el alto es el ${valor} % del ancho`;
    default:
      return String(valor);
  }
}

// Un valor que no es de la barra (a mano en la base, o de una versión vieja) se lleva adentro de ella, y uno que no es un número vuelve a lo de siempre: lo que sale de acá siempre se puede imprimir en CSS.
const acotar = ({ min, max, defecto }, valor) => {
  // Number(null) y Number('') son 0: se descartan antes, para que un valor que falta no pase por "todo recto".
  const numero = typeof valor === 'number' || (typeof valor === 'string' && valor.trim() !== '') ? Number(valor) : NaN;
  return Number.isFinite(numero) ? Math.min(max, Math.max(min, numero)) : defecto;
};

// Los radios en px de los botones, las tarjetas y las fotos para un redondeo de 0 a 100 %. Al 100 son los de tienda.css, y al 60, los de las "Suaves" de antes.
// El botón sigue al radio de las tarjetas y es una píldora recién del todo redondeado (en tienda.css es un valor aparte: 999 px).
export function radios(redondeo) {
  const t = acotar(REDONDEO, redondeo) / REDONDEO.max;
  const grande = Math.round(20 * t);
  return { chico: Math.round(10 * t), medio: Math.round(14 * t), grande, foto: Math.round(12 * t), boton: t === 1 ? 999 : Math.round((grande * 5) / 6) };
}

// Las columnas de la grilla de productos: `ancha` en la computadora y `media` en la tableta (una menos, entre 2 y 4). En el celular son siempre 2.
export function columnas(porFila) {
  const ancha = Math.round(acotar(POR_FILA, porFila));
  return { media: Math.max(2, Math.min(4, ancha - 1)), ancha };
}

// El ancho máximo del contenido en px, o null si no tiene tope (la barra a fondo).
export function anchoMaximo(px) {
  const ancho = Math.round(acotar(ANCHO_PAGINA, px));
  return ancho >= ANCHO_PAGINA.max ? null : ancho;
}

// El alto de la foto en % de su ancho, ya dentro de la barra.
export const altoDeFoto = (alto) => Math.round(acotar(FOTO_ALTO, alto));
