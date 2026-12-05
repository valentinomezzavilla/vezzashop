// Lo que se ve en el medio de Diseñar: los marcos de la cabecera (con la franja de anuncios) y del pie, y las tarjetas de los bloques con su boceto. Todo se dibuja con las variables del tema
// (--pv-*, ver tema.js): los colores, la letra y las esquinas que el cliente va eligiendo se ven al instante. Son bocetos de cómo queda, no la tienda de verdad.
import { el, plural, recortar } from './dom.js';
import { temaDe, temaDeBloque } from './tema.js';
import { mezclar } from './colores.js';
import { avisosDeBloque, estadoDeBloque, fechaCorta, miniaturaDeVideo, proveedorDeVideo } from './acciones.js';
import { columnas } from '../rangos.js';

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
  const alto = estilo.logoTamano ?? 40;
  let marca;
  if (estilo.logo) {
    marca = el('img', { src: ctx.urlDeImagen(estilo.logo), alt: '', clase: 'mock-logo' });
    // Como en la tienda, el ancho máximo sigue al alto: si no, un logo ancho dejaría de verse crecer.
    marca.style.height = `${Math.round(alto * 0.6)}px`;
    marca.style.maxWidth = `${Math.round(alto * 0.6 * 4.5)}px`;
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

const cuantosHay = (p, base, n) => Array.from({ length: n }, (_, i) => i + 1).filter((i) => p[`${base}${i}`]).length;

// Lo que dice cada tarjeta de la portada: un resumen del contenido, o null si todavía no tiene nada (y por eso no se ve en la tienda).
export function resumenDeBloque(bloque, ctx) {
  const p = bloque.props;
  const { catalogo, datos } = ctx;
  switch (bloque.tipo) {
    case 'portada':
      return recortar(p.titulo || p.texto) || (p.imagen ? 'Solo la foto' : null);
    case 'texto':
      return recortar(p.titulo || p.texto) || null;
    case 'imagen_texto':
      return recortar(p.titulo || p.texto) || (p.imagen ? 'Solo la imagen' : null);
    case 'galeria': {
      const n = cuantosHay(p, 'imagen', 6);
      return n ? `${plural(n, 'foto', 'fotos')}${p.titulo ? ` · ${recortar(p.titulo, 40)}` : ''}` : null;
    }
    case 'video':
      return proveedorDeVideo(p.video) ? recortar(p.titulo) || `Video de ${proveedorDeVideo(p.video)}` : null;
    case 'valores': {
      const n = [1, 2, 3, 4].filter((i) => p[`titulo${i}`] || p[`texto${i}`]).length;
      return n ? plural(n, 'punto', 'puntos') : null;
    }
    case 'preguntas': {
      const n = [1, 2, 3, 4, 5, 6].filter((i) => p[`pregunta${i}`] && p[`respuesta${i}`]).length;
      return n ? plural(n, 'pregunta con respuesta', 'preguntas con respuesta') : null;
    }
    case 'testimonios': {
      const n = cuantosHay(p, 'texto', 3);
      return n ? plural(n, 'opinión', 'opiniones') : null;
    }
    case 'numeros': {
      const cifras = [1, 2, 3, 4].map((i) => p[`numero${i}`]).filter(Boolean);
      return cifras.length ? recortar(cifras.join(' · '), 60) : null;
    }
    case 'contacto':
      return ctx.estado().estilo.whatsapp ? recortar(p.titulo || p.botonTexto) || 'Un botón para escribirte por WhatsApp' : 'Falta tu número de WhatsApp: cargalo en el pie de página';
    case 'cuenta':
      return p.fin ? `${recortar(p.titulo, 40) || 'Cuenta regresiva'} · cierra el ${fechaCorta(p.fin)}` : null;
    case 'cinta': {
      const frases = [1, 2, 3, 4, 5].map((i) => p[`frase${i}`]).filter(Boolean);
      return frases.length ? recortar(frases.join(' · ')) : null;
    }
    case 'coleccion': {
      const categoria = (datos.categorias ?? []).find((c) => c.id === p.categoria);
      const titulo = p.titulo || categoria?.nombre || 'Productos';
      if (p.categoria && !categoria) return 'La categoría elegida ya no existe: elegí otra';
      return `${titulo} · ${p.cantidad || 4} productos${categoria ? '' : ', de toda la tienda'}`;
    }
    case 'categorias':
      return (datos.categorias ?? []).length ? `${p.titulo || 'Categorías'} · hasta ${p.cantidad || 4}` : 'Todavía no tenés categorías: creá alguna para que se vean';
    case 'espacio':
      return { nada: 'Espacio', linea: 'Espacio con una línea', puntos: 'Espacio con tres puntos' }[p.linea] ?? 'Espacio';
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
const antetitulo = (p) => (p.antetitulo ? el('span', { clase: 'boceto-antetitulo', texto: recortar(p.antetitulo, 40) }) : null);
const botones = (p) => {
  const lista = [p.botonTexto && p.botonEnlace ? el('span', { clase: 'boceto-boton', texto: recortar(p.botonTexto, 24) }) : null, p.boton2Texto && p.boton2Enlace ? el('span', { clase: 'boceto-boton boton-contorno', texto: recortar(p.boton2Texto, 24) }) : null].filter(Boolean);
  return lista.length ? el('span', { clase: 'boceto-botones' }, ...lista) : null;
};
const foto = (ctx, archivo, clase = '') => el('span', { clase: `boceto-foto ${clase}`.trim() }, archivo ? el('img', { src: ctx.urlDeImagen(archivo), alt: '', loading: 'lazy' }) : ctx.icono('imagen'));

// El boceto de un bloque: cómo se ve en la tienda, en chico y sin interacción, con los colores del bloque (si tiene) y los de la página.
export function bocetoDeBloque(bloque, ctx) {
  const p = bloque.props;
  const { icono } = ctx;
  let clases = '';
  const { estilo } = ctx.estado();
  // Tantos productos como entran por fila en la tienda (ver Productos por fila).
  const porFila = columnas(estilo.tarjetas).ancha;
  const contenido = (() => {
    switch (bloque.tipo) {
      case 'banners':
        clases = 'boceto-banners';
        return [el('span', { clase: 'boceto-foto boceto-foto-ancha' }, ctx.datos.banners[0] ? el('img', { src: ctx.datos.banners[0].url, alt: '', loading: 'lazy' }) : icono('imagen')), el('span', { clase: 'boceto-puntos' }, ...ctx.datos.banners.slice(0, 5).map(() => el('i')), ctx.datos.banners.length ? null : [el('i'), el('i'), el('i')])];
      case 'portada': {
        const texto = el('span', { clase: 'boceto-hero-texto' }, antetitulo(p), textoOLineas(p.titulo, 'boceto-titulo boceto-titulo-grande', [70, 45]), p.texto ? el('span', { clase: 'boceto-real boceto-parrafo', texto: recortar(p.texto, 90) }) : null, botones(p));
        if (p.imagen && p.disposicion !== 'dividido') {
          clases = `boceto-hero boceto-hero-sobre boceto-velo-${p.velo || 'oscuro'} boceto-alto-${p.alto || 'alto'}`;
          return [el('img', { clase: 'boceto-hero-foto', src: ctx.urlDeImagen(p.imagen), alt: '', loading: 'lazy' }), texto];
        }
        clases = p.imagen ? 'boceto-imagen-texto boceto-invertido boceto-hero-dividido' : 'boceto-hero boceto-hero-solo';
        return p.imagen ? [foto(ctx, p.imagen), texto] : [texto];
      }
      case 'destacados':
      case 'ofertas':
      case 'coleccion': {
        const categoria = (ctx.datos.categorias ?? []).find((c) => c.id === p.categoria);
        const titulo = p.titulo || categoria?.nombre || { ofertas: 'Ofertas', destacados: 'Destacados', coleccion: 'Productos' }[bloque.tipo];
        const carrusel = p.disposicion === 'carrusel';
        return [el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(titulo, 50) }), productos(carrusel ? 5 : Math.min(Number(p.cantidad) || 4, 8, porFila), `${bloque.tipo === 'ofertas' ? 'boceto-ofertas' : ''}${carrusel ? ' boceto-carrusel' : ''}`)];
      }
      case 'categorias': {
        const nombres = (ctx.datos.categorias ?? []).slice(0, Math.min(Number(p.cantidad) || 4, 8)).map((c) => c.nombre.split(' › ').at(-1));
        const lista = nombres.length ? nombres : ['', '', '', ''];
        return [
          p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null,
          p.estilo === 'botones'
            ? el('span', { clase: 'boceto-pildoras' }, ...lista.map((n) => el('span', { clase: 'boceto-pildora', texto: recortar(n, 18) || ' ' })))
            : el('span', { clase: 'boceto-productos boceto-categorias' }, ...lista.slice(0, 4).map((n) => el('span', { clase: 'boceto-producto' }, el('span', { clase: 'boceto-foto' }, el('span', { texto: n.charAt(0) })), n ? el('span', { clase: 'boceto-real boceto-subtitulo', texto: recortar(n, 18) }) : linea(60)))),
        ];
      }
      case 'texto':
        clases = `boceto-texto boceto-tamano-${p.tamano || 'normal'}`;
        return [antetitulo(p), textoOLineas(p.titulo, 'boceto-titulo', [45]), textoOLineas(p.texto, 'boceto-parrafo', [100, 90, 60]), botones(p)];
      case 'imagen_texto':
        clases = `boceto-imagen-texto boceto-proporcion-${p.proporcion || 'horizontal'}`;
        return [
          foto(ctx, p.imagen),
          el('span', { clase: 'boceto-columna' }, antetitulo(p), textoOLineas(p.titulo, 'boceto-titulo', [60]), textoOLineas(p.texto, 'boceto-parrafo', [100, 85, 55]), botones(p)),
        ];
      case 'galeria': {
        const fotos = [1, 2, 3, 4, 5, 6].map((n) => p[`imagen${n}`]).filter(Boolean);
        const lista = fotos.length ? fotos : ['', '', ''];
        clases = `boceto-galeria boceto-galeria-${p.disposicion || 'mosaico'} boceto-galeria-${lista.length}`;
        return [p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null, el('span', { clase: 'boceto-fotos' }, ...lista.map((archivo) => foto(ctx, archivo)))];
      }
      case 'video': {
        const miniatura = miniaturaDeVideo(p.video);
        return [
          p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null,
          el('span', { clase: 'boceto-video' }, miniatura ? el('img', { src: miniatura, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : null, el('span', { clase: 'boceto-play' }, icono('play'))),
        ];
      }
      case 'valores': {
        const estilo = p.estilo || 'iconos';
        const puntos = [1, 2, 3, 4].filter((n) => p[`titulo${n}`] || p[`texto${n}`]);
        const lista = puntos.length ? puntos : [1, 2, 3];
        clases = `boceto-valores boceto-valores-${estilo}`;
        const contenido_ = lista.map((n, i) =>
          el('span', { clase: 'boceto-valor' },
            el('span', { clase: 'boceto-circulo' }, estilo === 'numeros' ? el('span', { texto: String(i + 1) }) : icono(p[`icono${n}`] || 'check', { tamano: 12 })),
            textoOLineas(p[`titulo${n}`], 'boceto-subtitulo', [70]),
            linea(90),
          ),
        );
        const caja = el('span', { clase: 'boceto-valores-lista' }, ...contenido_);
        caja.style.setProperty('--columnas', String(lista.length));
        return [p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null, caja];
      }
      case 'preguntas': {
        const preguntas = [1, 2, 3, 4, 5, 6].map((n) => p[`pregunta${n}`]).filter(Boolean);
        clases = 'boceto-preguntas';
        return [
          el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo || 'Preguntas frecuentes', 50) }),
          el('span', { clase: 'boceto-acordeon' }, ...(preguntas.length ? preguntas.slice(0, 4) : ['', '', '']).map((q) => el('span', { clase: 'boceto-pregunta' }, q ? el('span', { clase: 'boceto-real', texto: recortar(q, 60) }) : linea(60), el('b', { texto: '+' })))),
        ];
      }
      case 'testimonios': {
        const textos = [1, 2, 3].filter((n) => p[`texto${n}`]);
        return [
          p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null,
          el('span', { clase: 'boceto-opiniones' }, ...(textos.length ? textos : [1, 2, 3]).map((n) =>
            el('span', { clase: 'boceto-opinion' }, p.estrellas === false ? null : el('span', { clase: 'boceto-estrellas', texto: '★★★★★' }), textoOLineas(p[`texto${n}`], 'boceto-parrafo', [100, 80]), p[`nombre${n}`] ? el('span', { clase: 'boceto-real boceto-subtitulo', texto: `— ${recortar(p[`nombre${n}`], 24)}` }) : null),
          )),
        ];
      }
      case 'numeros': {
        const cifras = [1, 2, 3, 4].filter((n) => p[`numero${n}`]);
        return [
          p.titulo ? el('span', { clase: 'boceto-real boceto-titulo', texto: recortar(p.titulo, 50) }) : null,
          el('span', { clase: 'boceto-numeros' }, ...(cifras.length ? cifras : [1, 2, 3]).map((n) => el('span', { clase: 'boceto-numero' }, el('strong', { texto: p[`numero${n}`] || '00' }), p[`etiqueta${n}`] ? el('span', { texto: recortar(p[`etiqueta${n}`], 22) }) : linea(60)))),
        ];
      }
      case 'contacto':
        clases = 'boceto-contacto';
        return [el('span', { clase: 'boceto-columna' }, textoOLineas(p.titulo, 'boceto-titulo', [60]), textoOLineas(p.texto, 'boceto-parrafo', [90])), el('span', { clase: 'boceto-boton boceto-whatsapp' }, icono('whatsapp', { tamano: 12 }), ` ${recortar(p.botonTexto || 'Escribinos por WhatsApp', 26)}`)];
      case 'cuenta':
        clases = 'boceto-cuenta';
        return [antetitulo(p), textoOLineas(p.titulo, 'boceto-titulo', [55]), el('span', { clase: 'boceto-reloj' }, ...['días', 'hs', 'min', 'seg'].map((nombre) => el('span', {}, el('strong', { texto: '00' }), el('small', { texto: nombre })))), botones(p)];
      case 'cinta': {
        const frases = [1, 2, 3, 4, 5].map((n) => p[`frase${n}`]).filter(Boolean);
        const separador = { estrella: '✦', punto: '•', raya: '—' }[p.separador] ?? '✦';
        clases = 'boceto-cinta';
        return [el('span', { clase: 'boceto-cinta-texto', texto: frases.length ? `${frases.join(`  ${separador}  `)}  ${separador}  ${frases.join(`  ${separador}  `)}` : `Tus frases  ${separador}  pasan acá  ${separador}  de punta a punta` })];
      }
      case 'espacio':
        clases = `boceto-espacio boceto-espacio-${p.alto || 'mediano'}`;
        return [p.linea === 'linea' ? el('span', { clase: 'boceto-separador' }) : p.linea === 'puntos' ? el('span', { clase: 'boceto-tres-puntos' }, el('i'), el('i'), el('i')) : null];
      case 'catalogo':
        return [el('span', { clase: 'boceto-filtros' }, el('i'), el('i'), el('i')), productos(porFila)];
      default:
        return [];
    }
  })();
  const propio = temaDeBloque(p, estilo, temaDe(estilo, ctx.esquema));
  const extras = [
    p.alineacion === 'centro' ? 'boceto-centro' : '',
    p.alineacion === 'derecha' ? 'boceto-derecha' : '',
    p.lado === 'derecha' ? 'boceto-invertido' : '',
    propio?.fondo ? 'boceto-con-fondo' : '',
    propio?.completo ? 'boceto-completo' : '',
    propio?.fondo && p.forma && p.forma !== 'recta' ? `boceto-forma-${p.forma}` : '',
    p.espaciado === 'amplio' ? 'boceto-aire-amplio' : p.espaciado === 'compacto' ? 'boceto-aire-compacto' : '',
  ].filter(Boolean).join(' ');
  const boceto = el('span', { clase: `boceto ${clases} ${extras}`.replace(/\s+/g, ' ').trim() }, contenido);
  if (propio) {
    boceto.style.setProperty('--pv-texto', propio.texto);
    if (propio.fondo2) {
      boceto.style.setProperty('--pv-fondo', mezclar(propio.fondo, propio.fondo2, 50));
      boceto.style.background = `linear-gradient(135deg, ${propio.fondo}, ${propio.fondo2})`;
    } else if (propio.fondo) {
      boceto.style.setProperty('--pv-fondo', propio.fondo);
    }
  }
  return boceto;
}

// La tarjeta de un bloque en la lista de la portada: el asa para arrastrarlo, su tipo, sus avisos (oculto, programado, solo en celular...), su boceto, su resumen y los botones de
// subir, bajar, duplicar, ocultar y quitar.
export function tarjetaDeBloque(bloque, indice, ctx) {
  const { bloques, seleccion, errores, pantalla } = ctx.estado();
  const { icono, catalogo } = ctx;
  const def = catalogo[bloque.tipo];
  const dicho = resumenDeBloque(bloque, ctx);
  const elegido = seleccion?.tipo === 'bloque' && seleccion.id === bloque.id;
  const conErrores = errores.bloques[bloque.id] && Object.keys(errores.bloques[bloque.id]).length > 0;
  const estado = estadoDeBloque(bloque, catalogo);
  // En la vista de celular, lo que es solo para la computadora se ve apagado (y al revés).
  const noSeVeAca = (pantalla === 'celular' && bloque.props.mostrarEn === 'computadora') || (pantalla === 'computadora' && bloque.props.mostrarEn === 'celular');
  const apagado = estado !== 'visible' || noSeVeAca;
  const li = el('li', { clase: `bloque-lienzo${elegido ? ' seleccionado' : ''}${conErrores ? ' con-error' : ''}${apagado ? ' bloque-apagado' : ''}`, 'data-id': bloque.id, 'data-tipo': bloque.tipo });
  const asa = el('button', {
    type: 'button',
    clase: 'bloque-asa',
    'data-asa': true,
    'aria-label': `Mover «${def.titulo}», lugar ${indice + 1} de ${bloques.length}. Con las flechas arriba y abajo lo subís o lo bajás.`,
    title: 'Arrastrá para mover',
  }, icono('mover'));
  // El boceto es solo para mirar (aria-hidden): lo que lee un lector de pantalla es el resumen.
  // El tipo va arriba, junto al asa y los botones; dentro del botón queda oculto para que el lector de pantalla lo diga igual.
  const tipo = el('span', { clase: 'bloque-tipo', 'data-seleccionar': true }, def.icono ? icono(def.icono, { tamano: 14 }) : null, el('span', { texto: def.titulo }));
  const avisos = avisosDeBloque(bloque, catalogo);
  const cuerpo = el('button', { type: 'button', clase: 'bloque-cuerpo', 'data-seleccionar': true, 'aria-pressed': elegido ? 'true' : 'false' },
    el('span', { clase: 'visualmente-oculto', texto: `${def.titulo}. ` }),
    avisos.length ? el('span', { clase: 'bloque-avisos' }, ...avisos.map((a) => el('span', { clase: `bloque-aviso ${a.clase}` }, icono(a.icono, { tamano: 12 }), el('span', { texto: a.texto })))) : null,
    el('span', { 'aria-hidden': 'true', clase: 'boceto-caja' }, bocetoDeBloque(bloque, ctx)),
    el('span', { clase: `bloque-resumen${dicho ? '' : ' bloque-sin-contenido'}`, texto: dicho ?? 'Sin contenido todavía: completalo para que se vea en tu tienda' }),
    conErrores ? el('span', { clase: 'bloque-error', texto: 'Hay campos para revisar' }) : null,
  );
  const lleno = bloques.filter((b) => b.tipo === bloque.tipo).length >= def.maximo || bloques.length >= ctx.datos.maxBloques;
  const oculto = bloque.props.oculto === true;
  const acciones = el('span', { clase: 'bloque-acciones' },
    el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-subir': true, 'aria-label': `Subir «${def.titulo}»`, title: 'Subir', disabled: indice === 0 }, icono('arriba')),
    el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-bajar': true, 'aria-label': `Bajar «${def.titulo}»`, title: 'Bajar', disabled: indice === bloques.length - 1 }, icono('abajo')),
    def.obligatorio ? null : el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-duplicar': true, 'aria-label': `Duplicar «${def.titulo}»`, title: lleno ? 'Ya tenés el máximo de este bloque' : 'Duplicar', disabled: lleno }, icono('copiar')),
    def.obligatorio || !def.campos.some((c) => c.clave === 'oculto') ? null : el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-ocultar': true, 'aria-pressed': String(oculto), 'aria-label': `${oculto ? 'Mostrar' : 'Ocultar'} «${def.titulo}»`, title: oculto ? 'Mostrar en la tienda' : 'Ocultar de la tienda (sin borrarlo)' }, icono(oculto ? 'ojo' : 'ojo-tachado')),
    def.obligatorio ? null : el('button', { type: 'button', clase: 'boton-icono boton-icono-chico boton-icono-peligro', 'data-quitar': true, 'aria-label': `Quitar «${def.titulo}»`, title: 'Quitar este bloque' }, icono('cerrar')),
  );
  li.append(asa, tipo, acciones, cuerpo);
  return li;
}
