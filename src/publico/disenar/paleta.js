// La lista de bloques para agregar (a la izquierda de Diseñar): agrupados por sección (portada e imágenes, productos, textos, confianza, promociones, estructura), con los
// "ya diseñados" primero (las recetas de src/portada.js: un bloque con sus colores, su fondo y su movimiento ya pensados) y un buscador arriba.
// Cada fila se arrastra desde su ícono hasta la portada, o se suma con el +. Lo que llegó a su máximo queda apagado y dice por qué.
import { el } from './dom.js';

// Para buscar sin que importen las tildes ni las mayúsculas: "Galeria" encuentra "Galería".
export const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function dibujarPaleta(contenedor, ctx) {
  const { bloques } = ctx.estado();
  const { catalogo, datos, icono } = ctx;
  const llena = bloques.length >= datos.maxBloques;
  const cuantos = (tipo) => bloques.filter((b) => b.tipo === tipo).length;

  const fila = ({ tipo, receta = null, titulo, ayuda, nombreIcono }) => {
    const def = catalogo[tipo];
    const completo = cuantos(tipo) >= def.maximo || llena;
    const motivo = llena ? `Llegaste al máximo de ${datos.maxBloques} bloques` : def.maximo === 1 ? 'Ya está en tu portada' : `Ya tenés ${def.maximo}, el máximo`;
    return el('li', {
      clase: `paleta-item${receta ? ' paleta-receta' : ''}${completo ? ' paleta-completo' : ''}`,
      'data-tipo': tipo,
      'data-receta': receta,
      'data-buscar': normalizar(`${titulo} ${ayuda} ${def.titulo}`),
    },
    // El ícono del bloque es también el asa para arrastrarlo (con el teclado se usa el +).
    el('button', { type: 'button', clase: 'paleta-asa', 'data-asa-paleta': true, 'aria-hidden': 'true', tabindex: '-1', disabled: completo, title: 'Arrastrá a tu portada' }, icono(nombreIcono ?? def.icono ?? 'mas')),
    el('strong', { clase: 'paleta-titulo' }, titulo, receta ? el('span', { clase: 'paleta-listo', texto: 'Diseñado' }) : null),
    el('button', { type: 'button', clase: 'boton-icono paleta-agregar', 'data-agregar': true, disabled: completo, 'aria-label': `Agregar «${titulo}»`, title: 'Agregar a tu portada' }, icono('mas')),
    el('span', { clase: 'ayuda paleta-ayuda', texto: completo ? motivo : ayuda }),
    );
  };

  const recetas = (datos.recetas ?? []).filter((r) => catalogo[r.tipo]);
  const tipos = Object.entries(catalogo).filter(([, def]) => !def.obligatorio);
  const secciones = Object.entries(datos.secciones ?? {});
  // Lo que no tiene sección conocida va al final, para que nunca falte nada.
  const conocidas = new Set(secciones.map(([clave]) => clave));
  const sueltos = tipos.filter(([, def]) => !conocidas.has(def.seccion));
  if (sueltos.length) secciones.push(['', 'Otros']);

  contenedor.replaceChildren(
    ...secciones.map(([clave, titulo]) => {
      const filas = [
        ...recetas.filter((r) => r.seccion === clave).map((r) => fila({ tipo: r.tipo, receta: r.clave, titulo: r.titulo, ayuda: r.ayuda, nombreIcono: r.icono })),
        ...(clave ? tipos.filter(([, def]) => def.seccion === clave) : sueltos).map(([tipo, def]) => fila({ tipo, titulo: def.titulo, ayuda: def.ayuda, nombreIcono: def.icono })),
      ];
      if (filas.length === 0) return null;
      const id = `paleta-seccion-${clave || 'otros'}`;
      return el('li', { clase: 'paleta-seccion', 'data-seccion': clave },
        el('h3', { clase: 'paleta-seccion-titulo', id, texto: titulo }),
        el('ul', { clase: 'paleta-lista', 'aria-labelledby': id }, ...filas),
      );
    }),
  );
}

// Deja a la vista solo lo que coincide con lo buscado (todas las palabras, en el título o en la ayuda). Devuelve cuántos quedaron.
export function filtrarPaleta(contenedor, texto, sinResultados) {
  const palabras = normalizar(texto).split(/\s+/).filter(Boolean);
  let total = 0;
  for (const seccion of contenedor.querySelectorAll('.paleta-seccion')) {
    let visibles = 0;
    for (const item of seccion.querySelectorAll('.paleta-item')) {
      const coincide = palabras.every((palabra) => item.dataset.buscar.includes(palabra));
      item.hidden = !coincide;
      if (coincide) visibles++;
    }
    seccion.hidden = visibles === 0;
    total += visibles;
  }
  if (sinResultados) sinResultados.hidden = total > 0;
  return total;
}
