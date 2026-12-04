// La cuenta de los colores de Diseñar: cuánto se lee un texto sobre un fondo y cuál es el que mejor se lee. Son las mismas cuentas que hace el servidor (src/diseno-por-plan.js
// y src/diseno.js): acá solo sirven para avisar en el momento y para dibujar lo que se va armando; lo que vale (y bloquea el guardado) es la validación del servidor.
// test/disenar-cliente.test.js compara los dos lados con muchos colores, para que no se separen.

export const CONTRASTE_MINIMO = 4.5;

export const esColor = (valor) => typeof valor === 'string' && /^#[0-9a-f]{6}$/.test(valor);
const canales = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

// Luminancia relativa (WCAG), de 0 (negro) a 1 (blanco).
export function luminancia(hex) {
  const [r, g, b] = canales(hex).map((valor) => {
    const c = valor / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// Relación de contraste entre dos colores, de 1 a 21. Para leer texto, 4,5 es el mínimo.
export function contraste(a, b) {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

// El casi negro o el blanco, el que mejor se lee sobre `hex`; en los tonos del medio, negro puro.
export function textoLegibleSobre(hex) {
  const oscuro = contraste(hex, '#111111');
  const claro = contraste(hex, '#ffffff');
  if (oscuro >= CONTRASTE_MINIMO && oscuro >= claro) return '#111111';
  if (claro >= CONTRASTE_MINIMO) return '#ffffff';
  return '#000000';
}
export const esOscuro = (hex) => textoLegibleSobre(hex) === '#ffffff';

// El texto que mejor se lee sobre los dos colores de un degradé (el que tiene el peor contraste más alto), como textoLegibleSobreAmbos en src/portada.js.
export function textoLegibleSobreAmbos(a, b) {
  if (a === b) return textoLegibleSobre(a);
  return ['#111111', '#ffffff', '#000000'].reduce((mejor, color) => (Math.min(contraste(color, a), contraste(color, b)) > Math.min(contraste(mejor, a), contraste(mejor, b)) ? color : mejor));
}

// Texto sobre el color principal de la tienda (botones, franja): blanco o casi negro según el brillo, como en la vidriera.
export function colorDeTextoSobre(hex) {
  const [r, g, b] = canales(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#111111' : '#ffffff';
}

// Mezcla dos colores (el porcentaje es de `a`), como color-mix(in srgb, a N%, b). Para los grises que salen del texto y el fondo.
export function mezclar(a, b, porcentaje) {
  const [ca, cb] = [canales(a), canales(b)];
  const k = porcentaje / 100;
  return `#${ca.map((valor, i) => Math.round(valor * k + cb[i] * (1 - k)).toString(16).padStart(2, '0')).join('')}`;
}

// Los colores que se ofrecen para elegir con un toque: unos claros (para fondos) y otros firmes (para textos, botones y detalles). El color principal y la franja
// ofrecen solo los firmes; el resto, todos.
export const PALETA_CLARA = ['#ffffff', '#f5f5f6', '#fef3c7', '#ffe4e6', '#dbeafe', '#dcfce7', '#ede9fe', '#fde68a'];
export const PALETA_FIRME = ['#111111', '#374151', '#9ca3af', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777'];
export const PALETA = [...PALETA_CLARA, ...PALETA_FIRME];
