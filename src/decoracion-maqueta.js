// La imagen decorativa de la portada de una maqueta sin foto: el óvalo de color, el segundo óvalo de la marca y el aro de puntos que la maqueta dibuja del lado de la imagen
// (los .mq-deco y .mq-anillo de publico/tema-maqueta.css), hecha imagen. Así, al pasar la maqueta al diseño dinámico, el bloque "Imagen y texto" de la portada no se
// queda sin su imagen: queda la misma decoración, que se cambia por una foto propia cuando se quiera.
import sharp from 'sharp';
import { coloresDeMaqueta } from './tema-maqueta.js';

export const ANCHO_DECORACION = 1200;
export const ALTO_DECORACION = 1200;

// El dibujo en SVG con los colores de la maqueta: fondo claro (secundario), óvalo grande (acento), óvalo de abajo (principal) y el aro punteado arriba a la derecha.
export function svgDeLaDecoracion(colores) {
  const c = coloresDeMaqueta(colores);
  // La forma de la maqueta: un cuadrado con las esquinas redondeadas como border-radius: 46% 54% 58% 42% / 48% 42% 58% 52% (en tema-maqueta.css).
  const ovalo = (x, y, lado, color) => {
    const h = (porcentaje) => (lado * porcentaje) / 100;
    const [tlh, trh, brh, blh] = [h(46), h(54), h(58), h(42)];
    const [tlv, trv, brv, blv] = [h(48), h(42), h(58), h(52)];
    const d = `M ${x + tlh} ${y} L ${x + lado - trh} ${y} A ${trh} ${trv} 0 0 1 ${x + lado} ${y + trv} L ${x + lado} ${y + lado - brv} A ${brh} ${brv} 0 0 1 ${x + lado - brh} ${y + lado} L ${x + blh} ${y + lado} A ${blh} ${blv} 0 0 1 ${x} ${y + lado - blv} L ${x} ${y + tlv} A ${tlh} ${tlv} 0 0 1 ${x + tlh} ${y} Z`;
    return `<path fill="${color}" d="${d}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO_DECORACION}" height="${ALTO_DECORACION}" viewBox="0 0 ${ANCHO_DECORACION} ${ALTO_DECORACION}">
  <rect width="100%" height="100%" fill="${c.s}"/>
  ${ovalo(72, 120, 768, c.a)}
  ${ovalo(648, 672, 624, c.p)}
  <circle cx="1020" cy="170" r="105" fill="none" stroke="${c.a}" stroke-width="9" stroke-dasharray="3 22" stroke-linecap="round"/>
</svg>`;
}

// La decoración como imagen (PNG), lista para guardarse como cualquier foto del editor.
export const decoracionDeLaPortada = (colores) => sharp(Buffer.from(svgDeLaDecoracion(colores))).png().toBuffer();
