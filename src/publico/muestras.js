// Las miniaturas que acompañan a las barras de forma de Diseño y de Diseñar (esquinas, productos por fila, ancho de la página y proporción de la foto). Se dibujan con las mismas cuentas que
// la tienda (rangos.js) y siguen a la barra mientras se la arrastra. Son solo para mirar: van escondidas de los lectores de pantalla (lo elegido se lee escrito, junto a la barra).
// Los estilos son los `.forma-*` de admin.css: cada miniatura recibe sus medidas como variables CSS (--m-*).
import { el } from './disenar/dom.js';
import { ANCHO_PAGINA, radios } from './rangos.js';

const cosas = (cantidad, etiqueta = 'i') => Array.from({ length: cantidad }, () => el(etiqueta));

const MUESTRAS = {
  // Una foto, una tarjeta y un botón con el redondeo elegido.
  esquinas: {
    nodo: () => el('span', { clase: 'forma forma-esquinas', 'aria-hidden': 'true' }, el('i', { clase: 'forma-foto' }), el('i', { clase: 'forma-tarjeta' }), el('b', { clase: 'forma-boton', texto: 'Comprar' })),
    pintar(nodo, valor) {
      const r = radios(valor);
      nodo.style.setProperty('--m-radio-foto', `${r.foto}px`);
      nodo.style.setProperty('--m-radio-tarjeta', `${r.grande}px`);
      nodo.style.setProperty('--m-radio-boton', `${r.boton}px`);
    },
  },
  // Dos filas de tarjetas con las columnas elegidas. Todas del mismo alto: lo que cambia al mover la barra es cuántas entran, y la miniatura no salta de alto.
  columnas: {
    nodo: () => el('span', { clase: 'forma forma-columnas', 'aria-hidden': 'true' }),
    pintar(nodo, valor) {
      nodo.style.setProperty('--m-columnas', valor);
      nodo.replaceChildren(...cosas(valor * 2));
    },
  },
  // Una pantalla y el contenido, que ocupa el ancho elegido del ancho más grande que se puede elegir (a fondo, toda la pantalla).
  ancho: {
    nodo: () => el('span', { clase: 'forma forma-ancho', 'aria-hidden': 'true' }, el('span', { clase: 'forma-pagina' }, cosas(4))),
    pintar: (nodo, valor) => nodo.style.setProperty('--m-ancho', `${Math.round((100 * Math.min(valor, ANCHO_PAGINA.max)) / ANCHO_PAGINA.max)}%`),
  },
  // Una fila de productos, cada uno con su foto (del alto elegido), su nombre y su precio.
  foto: {
    nodo: () => el('span', { clase: 'forma forma-producto', 'aria-hidden': 'true' }, Array.from({ length: 3 }, () => el('span', { clase: 'forma-tarjeta-producto' }, el('i', { clase: 'forma-imagen' }), el('i', { clase: 'forma-linea' }), el('i', { clase: 'forma-linea forma-corta' })))),
    pintar: (nodo, valor) => nodo.style.setProperty('--m-foto-alto', valor),
  },
};

// Una miniatura: { nodo, actualizar(valor) }, o null si no hay de ese tipo. `tipo` es el `muestra` de la barra (RANGOS en rangos.js).
export function crearMuestra(tipo, valor) {
  const muestra = MUESTRAS[tipo];
  if (!muestra) return null;
  const nodo = muestra.nodo();
  const actualizar = (nuevo) => muestra.pintar(nodo, nuevo);
  actualizar(valor);
  return { nodo, actualizar };
}
