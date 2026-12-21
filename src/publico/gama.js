// La gama de colores de una tienda a partir de UN color principal: el sistema arma el fondo, el texto, las tarjetas, la cabecera, la franja de anuncios y el pie, con el mismo
// tono (matiz) del color elegido y cuidando que todo se lea (el texto siempre pasa el contraste mínimo sobre el fondo y sobre las tarjetas, que es lo que exige el servidor).
// Sin DOM ni Node: lo usan el navegador (Diseñar y Diseño, en vivo) y las pruebas, así lo que se ve al elegir el color es justo lo que queda al guardar.
// Devuelve las mismas claves que una combinación de colores (CLAVES_DE_PALETA en src/plantillas-diseno.js).
import { contraste, esColor, esOscuro } from './disenar/colores.js';

// Tres maneras de vestir el mismo color.
export const MODOS_DE_GAMA = {
  claro: { titulo: 'Claro', ayuda: 'Fondo claro con un toque de tu color: el más fácil de leer.' },
  vivo: { titulo: 'Vivo', ayuda: 'La cabecera y el pie en tu color: se nota la marca.' },
  oscuro: { titulo: 'Oscuro', ayuda: 'Fondo oscuro con tu color como detalle.' },
};
export const MODO_DE_GAMA_POR_DEFECTO = 'claro';

// Mínimo que se le pide al texto de la gama (más exigente que el del servidor, para que sobre).
const CONTRASTE_DEL_TEXTO = 7;

// ---------- Color: de #rrggbb a HSL y de vuelta ----------

function aHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

function aHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const canal = (n) => {
    const k = (n + h / 30) % 12;
    const valor = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(Math.min(1, Math.max(0, valor)) * 255).toString(16).padStart(2, '0');
  };
  return `#${canal(0)}${canal(8)}${canal(4)}`;
}

const acotar = (valor, min, max) => Math.min(max, Math.max(min, valor));

// Aclara o oscurece un color en pasos de 2 % hasta que `lee(color)` sea verdadero (o llegue al blanco o al negro).
function hastaQueSeLea(hex, haciaClaro, lee) {
  const [h, s, l] = aHsl(hex);
  let actual = hex;
  for (let paso = 1; paso <= 50 && !lee(actual); paso++) actual = aHex(h, s, acotar(l + (haciaClaro ? 1 : -1) * paso * 0.02, 0, 1));
  return actual;
}

// ---------- La gama ----------

export function gamaDesdeColor(color, modo = MODO_DE_GAMA_POR_DEFECTO) {
  const base = String(color ?? '').toLowerCase();
  if (!esColor(base)) return null;
  if (!Object.hasOwn(MODOS_DE_GAMA, modo)) modo = MODO_DE_GAMA_POR_DEFECTO;
  const [h, s] = aHsl(base);
  // Un tono del mismo matiz: `suave` es cuánto de la intensidad del color se conserva y `tope`, hasta dónde llega.
  const tono = (suave, tope, luz) => aHex(h, Math.min(s * suave, tope), luz);
  const oscuro = modo === 'oscuro';

  // El principal tiene que ser un color firme: ni tan claro que no se vea sobre el fondo, ni tan oscuro que se pierda en el modo oscuro.
  const principal = aHex(h, s, acotar(aHsl(base)[2], oscuro ? 0.45 : 0.12, oscuro ? 0.8 : 0.65));
  const masFirme = aHex(h, s, acotar(aHsl(principal)[2] - 0.1, 0.12, 0.45));

  let gama;
  if (oscuro) {
    gama = { colorFondo: tono(0.4, 0.3, 0.07), colorTarjetas: tono(0.35, 0.28, 0.12), colorCabecera: tono(0.4, 0.3, 0.07), colorFranja: principal, pieEstilo: 'propio', colorPie: tono(0.35, 0.28, 0.11) };
    gama.colorTexto = tono(0.2, 0.2, 0.95);
  } else if (modo === 'vivo') {
    gama = { colorFondo: tono(0.3, 0.3, 0.97), colorTarjetas: '#ffffff', colorCabecera: principal, colorFranja: masFirme, pieEstilo: 'marca', colorPie: '' };
    gama.colorTexto = tono(0.4, 0.3, 0.1);
  } else {
    gama = { colorFondo: tono(0.3, 0.3, 0.975), colorTarjetas: '#ffffff', colorCabecera: tono(0.3, 0.3, 0.975), colorFranja: masFirme, pieEstilo: 'propio', colorPie: tono(0.4, 0.35, 0.92) };
    gama.colorTexto = tono(0.4, 0.3, 0.1);
  }

  // El texto se lee sobre el fondo y sobre las tarjetas con holgura: si no, se lo lleva hacia el blanco o el negro.
  const lee = (texto) => contraste(texto, gama.colorFondo) >= CONTRASTE_DEL_TEXTO && contraste(texto, gama.colorTarjetas) >= CONTRASTE_DEL_TEXTO;
  gama.colorTexto = hastaQueSeLea(gama.colorTexto, oscuro, lee);

  return {
    colorPrincipal: principal,
    colorFondo: gama.colorFondo,
    colorTexto: gama.colorTexto,
    colorTarjetas: gama.colorTarjetas,
    colorCabecera: gama.colorCabecera,
    colorFranja: gama.colorFranja,
    pieEstilo: gama.pieEstilo,
    colorPie: gama.colorPie,
  };
}

// De qué modo es una combinación de colores (para vestir con otro color una plantilla sin cambiarle el carácter).
export function modoDeGama(paleta) {
  if (esColor(paleta.colorFondo) && esOscuro(paleta.colorFondo)) return 'oscuro';
  return paleta.pieEstilo === 'marca' ? 'vivo' : 'claro';
}

// Cuando una plantilla se viste con otro color, sus bloques que traen uno de los colores de su combinación (un fondo crema, la cinta negra...) pasan al color que ocupa
// ese lugar en la gama nueva. Los demás colores (los de un blanco o un negro sueltos, o "marca") no se tocan. Devuelve bloques nuevos; los de entrada quedan igual.
export function recolorearBloques(bloques, de, a) {
  const cambios = new Map();
  for (const clave of ['colorPrincipal', 'colorFondo', 'colorTexto', 'colorTarjetas', 'colorCabecera', 'colorFranja', 'colorPie']) {
    if (esColor(de[clave]) && esColor(a[clave]) && !cambios.has(de[clave])) cambios.set(de[clave], a[clave]);
  }
  return bloques.map((bloque) => ({
    ...bloque,
    props: Object.fromEntries(Object.entries(bloque.props ?? {}).map(([campo, valor]) => [campo, typeof valor === 'string' && cambios.has(valor.toLowerCase()) ? cambios.get(valor.toLowerCase()) : valor])),
  }));
}

