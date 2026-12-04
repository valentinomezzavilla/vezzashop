// Las plantillas de Diseñar: portadas enteras pensadas por rubro (moda, hogar, tecnología...) para empezar con un toque (ver src/plantillas-diseno.js). Cada tarjeta muestra una
// miniatura de cómo queda la tienda: la cabecera, la letra, los colores y los bloques en su orden, cada uno con su dibujo y su fondo.
import { el } from './dom.js';
import { hojasDeFuente, temaDe, temaDeBloque } from './tema.js';

const rayas = (n) => Array.from({ length: n }, () => el('i'));

// El dibujo de cada bloque en la miniatura: unas pocas formas que alcanzan para reconocerlo.
const DIBUJOS = {
  portada: (p) => [el('span', { clase: 'mini-hero-texto' }, el('b'), el('i'), el('u')), p.disposicion === 'dividido' ? el('span', { clase: 'mini-hero-foto' }) : null],
  banners: () => [el('span', { clase: 'mini-hero-foto' })],
  cinta: () => rayas(5),
  coleccion: (p) => [el('b'), el('span', { clase: 'mini-fila' }, ...rayas(p.disposicion === 'carrusel' ? 5 : 4))],
  destacados: () => [el('b'), el('span', { clase: 'mini-fila' }, ...rayas(4))],
  ofertas: () => [el('b'), el('span', { clase: 'mini-fila' }, ...rayas(4))],
  catalogo: () => [el('span', { clase: 'mini-fila' }, ...rayas(4)), el('span', { clase: 'mini-fila' }, ...rayas(4))],
  categorias: (p) => [el('span', { clase: `mini-fila${p.estilo === 'botones' ? ' mini-pildoras' : ' mini-redondas'}` }, ...rayas(4))],
  texto: () => [el('b'), el('i')],
  imagen_texto: (p) => {
    const partes = [el('span', { clase: 'mini-foto' }), el('span', { clase: 'mini-columna' }, el('b'), el('i'), el('i'))];
    return p.lado === 'derecha' ? partes.reverse() : partes;
  },
  valores: (p) => [el('span', { clase: `mini-fila mini-circulos${p.estilo === 'tarjetas' ? ' mini-tarjetas' : ''}` }, ...rayas(4))],
  galeria: () => [el('span', { clase: 'mini-mosaico' }, ...rayas(3))],
  video: () => [el('span', { clase: 'mini-video' })],
  preguntas: () => [el('b'), ...rayas(3)],
  testimonios: () => [el('span', { clase: 'mini-fila mini-tarjetas' }, ...rayas(3))],
  numeros: () => [el('span', { clase: 'mini-fila mini-numeros' }, ...rayas(4))],
  contacto: () => [el('b'), el('span', { clase: 'mini-whatsapp' })],
  cuenta: () => [el('b'), el('span', { clase: 'mini-fila mini-reloj' }, ...rayas(4))],
  espacio: () => [],
};

// Una franja de la miniatura por bloque, con el fondo del bloque si tiene uno (o un degradé).
function franja(bloque, estilo, tema) {
  const p = bloque.props ?? {};
  const nodo = el('span', { clase: `mini mini-${bloque.tipo}` }, ...(DIBUJOS[bloque.tipo]?.(p) ?? []));
  const propio = temaDeBloque(p, estilo, tema);
  if (propio) nodo.style.setProperty('--pv-texto', propio.texto);
  if (propio?.fondo) {
    nodo.classList.add('mini-con-fondo');
    nodo.style.setProperty('--pv-fondo', propio.fondo);
    nodo.style.background = propio.fondo2 ? `linear-gradient(135deg, ${propio.fondo}, ${propio.fondo2})` : propio.fondo;
  }
  return nodo;
}

// Las tarjetas de las plantillas (un botón cada una, con data-plantilla).
export function tarjetasDePlantillas(ctx) {
  const { datos, esquema } = ctx;
  return Object.entries(datos.plantillas ?? {}).map(([clave, plantilla]) => {
    const estilo = { ...plantilla.estilo };
    const tema = temaDe(estilo, esquema);
    const muestra = el('span', { clase: 'plantilla-muestra', 'aria-hidden': 'true' },
      el('span', { clase: 'mini-franja' }),
      el('span', { clase: 'mini-cabecera' }, el('b', { texto: 'Aa' }), el('span', {}, ...rayas(3))),
      ...plantilla.bloques.filter((b) => b.tipo !== 'espacio').slice(0, 8).map((b) => franja(b, estilo, tema)),
    );
    for (const [variable, valor] of Object.entries(tema)) muestra.style.setProperty(variable, valor);
    return el('li', {},
      el('button', { type: 'button', clase: 'plantilla', 'data-plantilla': clave },
        muestra,
        el('span', { clase: 'plantilla-texto' }, el('strong', { texto: plantilla.titulo }), el('span', { clase: 'ayuda', texto: plantilla.ayuda })),
      ),
    );
  });
}

// Las hojas de las tipografías de todas las plantillas, para que cada miniatura se vea con su letra.
export const hojasDePlantillas = (ctx) => Object.values(ctx.datos.plantillas ?? {}).flatMap((plantilla) => hojasDeFuente(plantilla.estilo, ctx.esquema));
