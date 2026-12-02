// Lo que se ve en el medio de Diseñar: los marcos de la cabecera (con la franja de anuncios) y del pie, y las tarjetas de los bloques con su boceto. Todo se dibuja con las variables del tema
// (--pv-*, ver tema.js): los colores, la letra y las esquinas que el cliente va eligiendo se ven al instante. Son bocetos de cómo queda, no la tienda de verdad.
import { el, plural, recortar } from './dom.js';
import { temaDe, temaDeBloque } from './tema.js';

// ---------- Cabecera y pie ----------

// Un marco que se elige con un toque (la cabecera, la franja, el pie): un botón que ocupa todo el marco.
function marco(ctx, elemento, titulo, contenido, clase) {
  const { seleccion } = ctx.estado();
  const elegido = seleccion?.tipo === 'elemento' && seleccion.clave === elemento;
  return el('button', { type: 'button', clase: `mock ${clase}${elegido ? ' seleccionado' : ''}`, 'data-elemento': elemento, 'aria-pressed': String(elegido), 'aria-label': `${titulo}: cambiar sus colores y su aspecto` }, contenido);
}

export function dibujarCabecera(contenedor, ctx) {
  const { estilo } = ctx.estado();
  const { icono, datos } = ctx;
  const posicion = ['izquierda', 'centro', 'derecha'].includes(estilo.logoPosicion) ? estilo.logoPosicion : 'izquierda';
  const alto = datos.esquema.cabecera.grupos[0].campos.find((c) => c.clave === 'logoTamano')?.opciones?.[estilo.logoTamano]?.vista?.alto ?? 40;
  let marca;
  if (estilo.logo) {
    marca = el('img', { src: ctx.urlDeImagen(estilo.logo), alt: '', clase: 'mock-logo' });
    marca.style.height = `${Math.round(alto * 0.6)}px`;
  } else {
    marca = el('span', { clase: 'mock-nombre', texto: datos.tienda.nombre });
  }
  const menu = el('span', { clase: 'mock-menu', 'aria-hidden': 'true' }, ...(estilo.menuEstilo === 'desplegable' ? [icono('menu', { tamano: 16 })] : [el('i'), el('i'), el('i')]));
  const iconos = el('span', { clase: 'mock-iconos', 'aria-hidden': 'true' }, icono('lupa', { tamano: 16 }), icono('bolsa', { tamano: 16 }));
  const fila = el('span', { clase: `mock-cabecera-fila mock-logo-${posicion}` }, posicion === 'derecha' ? [menu, iconos, marca] : [marca, menu, iconos]);
  const franja = estilo.franjaTexto
    ? marco(ctx, 'franja', 'Franja de anuncios', el('span', { clase: 'mock-franja-texto', texto: recortar(estilo.franjaTexto, 110) }), 'mock-franja')
    : marco(ctx, 'franja', 'Franja de anuncios', el('span', { clase: 'mock-franja-texto', texto: '+ Agregar una franja de anuncios' }), 'mock-franja mock-franja-vacia');
  contenedor.classList.toggle('seleccionado', ctx.estado().seleccion?.tipo === 'elemento' && ctx.estado().seleccion.clave === 'cabecera');
  contenedor.replaceChildren(
    el('span', { clase: 'lienzo-etiqueta' }, icono('candado', { tamano: 14 }), ' Cabecera · siempre arriba'),
    el('span', { clase: 'mock-pila' }, franja, marco(ctx, 'cabecera', 'Cabecera', fila, 'mock-cabecera')),
  );
}

export function dibujarPie(contenedor, ctx) {
  const { estilo } = ctx.estado();
  const { icono, datos } = ctx;
  const redes = [['instagram', estilo.instagram], ['facebook', estilo.facebook], ['tiktok', estilo.tiktok]].filter(([, valor]) => valor);
  const contacto = [['mail', estilo.emailContacto], ['ubicacion', estilo.direccion], ['reloj', estilo.horarios], ['telefono', estilo.whatsapp]].filter(([, valor]) => valor);
  const columna = el('span', { clase: 'mock-pie-columna' },
    el('span', { clase: 'mock-nombre', texto: datos.tienda.nombre }),
    estilo.descripcion ? el('span', { clase: 'mock-pie-texto', texto: recortar(estilo.descripcion, 110) }) : el('span', { clase: 'mock-pie-texto mock-sin-datos', texto: 'Sin descripción: tocá para escribir una' }),
  );
  const datosDeContacto = el('span', { clase: 'mock-pie-columna' },
    redes.length ? el('span', { clase: 'mock-redes', 'aria-hidden': 'true' }, redes.map(([nombre]) => icono(nombre, { tamano: 16 }))) : null,
    ...contacto.slice(0, 3).map(([nombre, valor]) => el('span', { clase: 'mock-pie-dato' }, icono(nombre, { tamano: 14 }), el('span', { texto: recortar(valor, 38) }))),
    !redes.length && !contacto.length ? el('span', { clase: 'mock-pie-texto mock-sin-datos', texto: 'Sin redes ni contacto' }) : null,
  );
  const nota = estilo.notaPie ? el('span', { clase: 'mock-pie-nota', texto: recortar(estilo.notaPie, 100) }) : null;
  contenedor.classList.toggle('seleccionado', ctx.estado().seleccion?.tipo === 'elemento' && ctx.estado().seleccion.clave === 'pie');
  contenedor.replaceChildren(
    el('span', { clase: 'lienzo-etiqueta' }, icono('candado', { tamano: 14 }), ' Pie de página · siempre abajo'),
    marco(ctx, 'pie', 'Pie de página', [el('span', { clase: 'mock-pie-fila' }, columna, datosDeContacto), nota], 'mock-pie'),
  );
}

// ---------- Tarjetas de los bloques ----------

// Lo que dice cada tarjeta de la portada: un resumen del contenido, o por qué todavía no se ve.
export function resumenDeBloque(bloque, ctx) {
  const p = bloque.props;
  const { catalogo, datos } = ctx;
  switch (bloque.tipo) {
    case 'texto':
      return recortar(p.titulo || p.texto) || null;
    case 'imagen_texto':
      return recortar(p.titulo || p.texto) || (p.imagen ? 'Solo la imagen' : null);
    case 'valores': {
      const n = [1, 2, 3].filter((i) => p[`titulo${i}`] || p[`texto${i}`]).length;
      return n ? plural(n, 'punto', 'puntos') : null;
    }
    case 'destacados':
      return p.titulo || 'Los productos que marcaste como destacados';
    case 'ofertas':
      return p.titulo || 'Los productos con precio promocional';
    case 'banners':
      return datos.banners.length ? `${plural(datos.banners.length, 'banner cargado', 'banners cargados')}` : 'Todavía no cargaste banners: cargalos desde las propiedades de este bloque';
    default:
      return catalogo[bloque.tipo].ayuda.split('.')[0];
  }
}

const linea = (ancho = 100) => {
  const nodo = el('span', { clase: 'boceto-linea' });
  nodo.style.width = `${ancho}%`;
  return nodo;
};
const productos = (cantidad, clase = '') =>
  el('span', { clase: `boceto-productos ${clase}`.trim() }, ...Array.from({ length: cantidad }, () => el('span', { clase: 'boceto-producto' }, el('span', { clase: 'boceto-foto' }), linea(80), linea(45))));
const textoOLineas = (texto, clase, anchos) => (texto ? el('span', { clase: `boceto-real ${clase}`, texto: recortar(texto, clase === 'boceto-parrafo' ? 140 : 70) }) : el('span', { clase: 'boceto-lineas' }, ...anchos.map((ancho) => linea(ancho))));

// El boceto de un bloque: cómo se ve en la tienda, en chico y sin interacción, con los colores del bloque (si tiene) y los de la página.
export function bocetoDeBloque(bloque, ctx) {
  const p = bloque.props;
  const { icono } = ctx;
  const contenido = (() => {
    switch (bloque.tipo) {
      case 'banners':
        return [el('span', { clase: 'boceto-foto boceto-foto-ancha' }, ctx.datos.banners[0] ? el('img', { src: ctx.datos.banners[0].url, alt: '', loading: 'lazy' }) : icono('imagen')), el('span', { clase: 'boceto-puntos' }, ...ctx.datos.banners.slice(0, 5).map(() => el('i')), ctx.datos.banners.length ? null : [el('i'), el('i'), el('i')])];
      case 'destacados':
      case 'ofertas':
        return [el('span', { clase: 'boceto-real boceto-titulo', texto: p.titulo || (bloque.tipo === 'ofertas' ? 'Ofertas' : 'Destacados') }), productos(4, bloque.tipo === 'ofertas' ? 'boceto-ofertas' : '')];
      case 'texto':
        return [
          textoOLineas(p.titulo, 'boceto-titulo', [45]),
          textoOLineas(p.texto, 'boceto-parrafo', [100, 90, 60]),
          p.botonTexto && p.botonEnlace ? el('span', { clase: 'boceto-boton', texto: recortar(p.botonTexto, 24) }) : null,
        ];
      case 'imagen_texto':
        return [
          el('span', { clase: 'boceto-foto' }, p.imagen ? el('img', { src: ctx.urlDeImagen(p.imagen), alt: '', loading: 'lazy' }) : icono('imagen')),
          el('span', { clase: 'boceto-columna' },
            textoOLineas(p.titulo, 'boceto-titulo', [60]),
            textoOLineas(p.texto, 'boceto-parrafo', [100, 85, 55]),
            p.botonTexto && p.botonEnlace ? el('span', { clase: 'boceto-boton', texto: recortar(p.botonTexto, 24) }) : null,
          ),
        ];
      case 'valores':
        return [...[1, 2, 3].map((n) => el('span', { clase: 'boceto-valor' }, el('span', { clase: 'boceto-circulo' }), textoOLineas(p[`titulo${n}`], 'boceto-subtitulo', [70]), linea(90)))];
      case 'catalogo':
        return [el('span', { clase: 'boceto-filtros' }, el('i'), el('i'), el('i')), productos(4)];
      default:
        return [];
    }
  })();
  const clases = { texto: 'boceto-texto', imagen_texto: 'boceto-imagen-texto', valores: 'boceto-valores', banners: 'boceto-banners' }[bloque.tipo] ?? '';
  const estiloDelBloque = ctx.estado().estilo;
  const propio = temaDeBloque(p, estiloDelBloque, temaDe(estiloDelBloque, ctx.esquema));
  const boceto = el('span', { clase: `boceto ${clases}${p.alineacion === 'centro' ? ' boceto-centro' : ''}${p.lado === 'derecha' ? ' boceto-invertido' : ''}${propio?.fondo ? ' boceto-con-fondo' : ''}${propio?.completo ? ' boceto-completo' : ''}`.trim() }, contenido);
  if (propio) {
    boceto.style.setProperty('--pv-texto', propio.texto);
    if (propio.fondo) boceto.style.setProperty('--pv-fondo', propio.fondo);
  }
  return boceto;
}

// La tarjeta de un bloque en la lista de la portada: el asa para arrastrarlo, su tipo, su boceto, su resumen y los botones de subir, bajar y quitar.
export function tarjetaDeBloque(bloque, indice, ctx) {
  const { bloques, seleccion, errores } = ctx.estado();
  const { icono, catalogo } = ctx;
  const def = catalogo[bloque.tipo];
  const dicho = resumenDeBloque(bloque, ctx);
  const elegido = seleccion?.tipo === 'bloque' && seleccion.id === bloque.id;
  const conErrores = errores.bloques[bloque.id] && Object.keys(errores.bloques[bloque.id]).length > 0;
  const li = el('li', { clase: `bloque-lienzo${elegido ? ' seleccionado' : ''}${conErrores ? ' con-error' : ''}`, 'data-id': bloque.id, 'data-tipo': bloque.tipo });
  const asa = el('button', {
    type: 'button',
    clase: 'bloque-asa',
    'data-asa': true,
    'aria-label': `Mover «${def.titulo}», lugar ${indice + 1} de ${bloques.length}. Con las flechas arriba y abajo lo subís o lo bajás.`,
    title: 'Arrastrá para mover',
  }, icono('mover'));
  // El boceto es solo para mirar (aria-hidden): lo que lee un lector de pantalla es el resumen.
  // El tipo va arriba, junto al asa y los botones; dentro del botón queda oculto para que el lector de pantalla lo diga igual.
  const tipo = el('span', { clase: 'bloque-tipo', 'data-seleccionar': true, texto: def.titulo });
  const cuerpo = el('button', { type: 'button', clase: 'bloque-cuerpo', 'data-seleccionar': true, 'aria-pressed': elegido ? 'true' : 'false' },
    el('span', { clase: 'visualmente-oculto', texto: `${def.titulo}. ` }),
    el('span', { 'aria-hidden': 'true', clase: 'boceto-caja' }, bocetoDeBloque(bloque, ctx)),
    el('span', { clase: `bloque-resumen${dicho ? '' : ' bloque-sin-contenido'}`, texto: dicho ?? 'Sin contenido todavía: completalo para que se vea en tu tienda' }),
    conErrores ? el('span', { clase: 'bloque-error', texto: 'Hay campos para revisar' }) : null,
  );
  const acciones = el('span', { clase: 'bloque-acciones' },
    el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-subir': true, 'aria-label': `Subir «${def.titulo}»`, title: 'Subir', disabled: indice === 0 }, icono('arriba')),
    el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-bajar': true, 'aria-label': `Bajar «${def.titulo}»`, title: 'Bajar', disabled: indice === bloques.length - 1 }, icono('abajo')),
    def.obligatorio ? null : el('button', { type: 'button', clase: 'boton-icono boton-icono-chico boton-icono-peligro', 'data-quitar': true, 'aria-label': `Quitar «${def.titulo}»`, title: 'Quitar este bloque' }, icono('cerrar')),
  );
  li.append(asa, tipo, acciones, cuerpo);
  return li;
}
