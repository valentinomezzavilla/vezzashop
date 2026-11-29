// Ayudas para armar el DOM del editor (Diseñar) sin plantillas: un elemento con sus atributos y sus hijos, y los textos que se repiten.

// Un elemento. `atributos`: clase (la clase), texto (su contenido, siempre como texto: nunca HTML) y el resto como atributos; false, null y undefined se saltean, true es un atributo sin valor.
export function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor === false || valor === null || valor === undefined) continue;
    if (nombre === 'clase') nodo.className = valor;
    else if (nombre === 'texto') nodo.textContent = valor;
    else nodo.setAttribute(nombre, valor === true ? '' : valor);
  }
  nodo.append(...hijos.flat().filter((hijo) => hijo !== null && hijo !== undefined && hijo !== false));
  return nodo;
}

// Los íconos los arma el servidor (SVG de la propia plataforma): se pueden poner tal cual. Devuelve una función icono(nombre, { tamano }).
export function crearIcono(iconos) {
  return (nombre, { tamano = null } = {}) => {
    const nodo = el('span', { 'aria-hidden': 'true', clase: 'icono-caja' });
    nodo.innerHTML = iconos[nombre] ?? '';
    if (tamano) {
      nodo.firstElementChild?.setAttribute('width', tamano);
      nodo.firstElementChild?.setAttribute('height', tamano);
    }
    return nodo;
  };
}

export const recortar = (texto, largo = 70) => {
  const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
};

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Las comas de los números: "7,2" y no "7.2".
export const decimal = (numero, decimales = 1) => numero.toFixed(decimales).replace('.', ',');

// Para no repetir un trabajo en cada movimiento del puntero: lo hace una sola vez por cuadro de pantalla.
export function unaVezPorCuadro(funcion) {
  let pendiente = false;
  return (...argumentos) => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      funcion(...argumentos);
    });
  };
}

// Pide una hoja de estilos (las tipografías de Google Fonts) una sola vez, aunque se pida muchas.
const hojasPedidas = new Set();
export function cargarHojas(urls) {
  for (const url of urls) {
    if (hojasPedidas.has(url)) continue;
    hojasPedidas.add(url);
    document.head.append(el('link', { rel: 'stylesheet', href: url }));
  }
}
