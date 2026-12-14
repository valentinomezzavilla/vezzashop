import express from 'express';
import {
  arbolCategorias,
  buscarCategoria,
  productosVisibles,
  contarVisibles,
  rangoDePrecios,
  productosRelacionados,
  productoVisible,
  variantesParaCarrito,
  ORDENES,
  esOrden,
} from '../vidriera.js';
import { ofertaPublica, ofertasDelMenu } from '../ofertas.js';
import {
  leerAjustes,
  listarBanners,
  colorDeTextoSobre,
  estiloDeTienda,
  precioConDescuento,
  valorCuota,
  CATEGORIAS_EN_PORTADA,
  CATEGORIAS_EN_PIE,
} from '../diseno.js';
import { aplicarFunciones, funcionesDeTienda } from '../diseno-por-plan.js';
import { modoDe } from '../diseno-activo.js';
import { ajustesConMaqueta, estiloDeMaqueta, leerDisenoMaqueta, textosDeLaPortada } from '../tema-maqueta.js';
import { bloqueVisible, bloquesDeAjustes, datosDeVideo, estiloDeBloque, imagenesDeBloque, instanteDe } from '../portada.js';
import { dimensionesDe, urlImagen, urlMiniatura } from '../imagenes.js';
import { formatearFecha, formatearPrecio } from '../util/formato.js';
import { leerEventos, armarSeguimiento, tituloParaCliente } from '../envios.js';
import { urlPanel } from '../util/dominios.js';
import { crearLimite } from '../util/limite.js';
import { darDeBaja, leerPorToken, suscribir, esEmail } from '../suscriptores.js';
import { estadoCheckout, textoCosto, costoParaProvincia, dependeDeProvincia, instruccionesMercadopago, DETALLE_MERCADOPAGO_EN_LINEA } from '../pagos.js';
import { iniciarCobro, sincronizarPedido } from '../cobros-mp.js';
import { avisarATienda, avisoPedidoNuevo } from '../avisos-tienda.js';
import {
  leerItems,
  lineasDelCarrito,
  subtotalDe,
  calcularTotales,
  costoEnvio,
  validarCheckout,
  crearPedido,
  ErrorDeStock,
  leerPedido,
  leerPedidoPorToken,
  direccionEnUnaLinea,
  resumenEnTexto,
  PROVINCIAS,
} from '../pedidos.js';

const POCAS_UNIDADES = 3;
const MAX_DESTACADOS = 8;
const POR_PAGINA = 24;
const MAX_SUGERENCIAS = 6;
const MAX_EN_CARRITO = 50;

// `avisarPocas`: si el producto avisa "¡Últimas unidades!" (cada producto lo elige); sin avisarlo, con pocas unidades dice "En stock".
export function estadoStock(stock, avisarPocas = true) {
  if (stock <= 0) return { texto: 'Sin stock', clase: 'sin-stock' };
  if (avisarPocas && stock <= POCAS_UNIDADES) return { texto: stock === 1 ? '¡Última unidad!' : `¡Últimas ${stock} unidades!`, clase: 'pocas' };
  return { texto: 'En stock', clase: 'en-stock' };
}

const urlCategoria = (categoria) => `/categoria/${categoria.ruta.join('/')}`;
// Cuándo cierra una cuenta regresiva, en palabras ("24 de diciembre, 20:00"), en la hora de la Argentina.
const FECHA_DE_CIERRE = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

function indexarCategorias(arbol, indice = new Map()) {
  for (const categoria of arbol) {
    indice.set(categoria.id, categoria);
    indexarCategorias(categoria.hijas, indice);
  }
  return indice;
}

// Precio con transferencia y cuotas de un precio final, según los ajustes de la tienda (null si no aplican).
// Solo se muestran si la tienda ofrece esa forma de pago: las cuotas son con Mercado Pago.
function preciosExtra(centavos, ajustes) {
  return {
    transferencia: ajustes.pagoTransferencia && ajustes.descuentoTransferencia
      ? formatearPrecio(precioConDescuento(centavos, ajustes.descuentoTransferencia))
      : null,
    cuota: ajustes.pagoMercadopago && ajustes.cuotasSinInteres ? formatearPrecio(valorCuota(centavos, ajustes.cuotasSinInteres)) : null,
  };
}

// Pedidos que se pueden hacer desde una misma IP por hora (frena a quien quiera reservar todo el stock).
const PEDIDOS_POR_HORA = 10;
// Cada vuelta de Mercado Pago o clic en "Pagar" le cuesta una llamada a Mercado Pago a la tienda: un tope por IP.
const COBROS_MP_POR_HORA = 30;

// "-20%" de un precio promocional sobre el de lista (null si no hay promoción).
export const porcentajeOff = (precioLista, precioFinal) =>
  precioFinal < precioLista ? Math.round((1 - precioFinal / precioLista) * 100) : null;

const enlaceWhatsapp = (numero, texto) => (numero ? `https://wa.me/${numero}?text=${encodeURIComponent(texto)}` : null);

// Todo lo que muestra la ficha para una variante, con los precios ya formateados.
// Se usa para el primer render y, como JSON, para el script que cambia de variante.
function datosVariante(variante, producto, ajustes) {
  const final = variante.precioPromocional ?? variante.precio;
  const detalle = producto.atributos.map((atributo, n) => `${atributo} ${variante.valores[n]}`).join(', ');
  const nombre = `${producto.nombre}${detalle ? ` (${detalle})` : ''}`;
  return {
    valores: variante.valores,
    idProducto: variante.idProducto,
    precio: formatearPrecio(final),
    precioLista: variante.precioPromocional === null ? null : formatearPrecio(variante.precio),
    off: porcentajeOff(variante.precio, final),
    ...preciosExtra(final, ajustes),
    hayStock: variante.stock > 0,
    disponibles: Math.min(variante.stock, MAX_EN_CARRITO),
    stock: estadoStock(variante.stock, producto.avisarPocas),
    whatsapp: enlaceWhatsapp(ajustes.whatsapp, `¡Hola! Quiero consultar por ${nombre}. ID ${variante.idProducto}`),
    avisame: enlaceWhatsapp(ajustes.whatsapp, `¡Hola! ¿Me avisan cuando vuelva a haber stock de ${nombre}? ID ${variante.idProducto}`),
  };
}

// El orden que eligió el visitante, o el que configuró la tienda.
const ordenElegido = (req, ajustes) => (esOrden(req.query.orden) ? req.query.orden : ajustes.ordenCatalogo);

// JSON seguro para meter dentro de <script>.
const jsonEnScript = (valor) => JSON.stringify(valor).replace(/</g, '\\u003c');

// "15000" -> 1500000 centavos. Solo pesos enteros: es lo que escribe el visitante en el filtro.
const pesosACentavos = (valor) => (/^\d{1,9}$/.test(String(valor ?? '').trim()) ? Number(valor) * 100 : null);

// Filtros del catálogo que vienen en la URL.
function filtrosDe(query) {
  return {
    conStock: query.stock === '1',
    enOferta: query.oferta === '1',
    precioMin: pesosACentavos(query.min),
    precioMax: pesosACentavos(query.max),
  };
}

// La misma URL con algunos parámetros cambiados (null los saca).
function conParametros(req, cambios) {
  const parametros = new URLSearchParams();
  for (const [clave, valor] of Object.entries(req.query)) if (typeof valor === 'string' && valor) parametros.set(clave, valor);
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === null) parametros.delete(clave);
    else parametros.set(clave, valor);
  }
  const texto = parametros.toString();
  return `${req.path}${texto ? `?${texto}` : ''}`;
}

// Vidriera de una tienda. Se monta solo cuando el host es el subdominio de una tienda (req.tienda).
export function rutasTienda({ db, config, notificar = async () => false }) {
  const router = express.Router();
  const limitePedidos = crearLimite({ maximo: PEDIDOS_POR_HORA, ventanaMs: 60 * 60 * 1000 });
  const limiteCobrosMp = crearLimite({ maximo: COBROS_MP_POR_HORA, ventanaMs: 60 * 60 * 1000 });
  const limiteOfertas = crearLimite({ maximo: 10, ventanaMs: 60 * 60 * 1000 });

  router.use(async (req, res, next) => {
    // Lo que la tienda eligió, limitado a las funciones de diseño que incluye su plan (lo de más queda guardado pero no se ve).
    const funciones = await funcionesDeTienda(db, req.tienda.id);
    // Con una vista previa (Diseñar, en el panel de la tienda) se dibuja con lo que el cliente está armando, sin guardarlo: `req.vistaPrevia` solo lo pone esa pantalla, ya con la sesión
    // y el plan revisados y todo limpio; desde la vidriera pública no hay manera de llegar a él.
    const guardados = await leerAjustes(db, req.tienda.id);
    let ajustes = aplicarFunciones(req.vistaPrevia ? { ...guardados, ...req.vistaPrevia.ajustes, portadaBloques: JSON.stringify(req.vistaPrevia.bloques) } : guardados, funciones);
    // Con la maqueta como diseño (y el plan que la incluye), la tienda se dibuja con ella y nada del diseño manual ni del dinámico (ver tema-maqueta.js).
    const maqueta = !req.vistaPrevia && modoDe(guardados) === 'maqueta' && funciones.includes('kit_de_marca') ? await leerDisenoMaqueta(db, req.tienda.id) : null;
    if (maqueta) ajustes = ajustesConMaqueta(ajustes, maqueta.datos);
    // El logo de la maqueta (el del kit, copiado) o, si no tenía, el de la tienda.
    const logo = maqueta?.datos.logo ?? ajustes.logo;
    const estiloBase = estiloDeTienda(ajustes);
    const estiloMaqueta = maqueta ? estiloDeMaqueta(maqueta.datos) : null;
    // El código de seguimiento (píxeles, analítica) lo carga quien administra la plataforma; solo se usa si el plan incluye esa función.
    const codigos = funciones.includes('codigos') ? await db.prepare('SELECT codigo_cabecera AS cabecera, codigo_pie AS pie FROM tiendas WHERE id = ?').get(req.tienda.id) : null;
    // Con "ocultar los sin stock", una categoría que solo tiene de esos tampoco se muestra.
    const arbol = await arbolCategorias(db, req.tienda.id, { sinStock: ajustes.sinStock });
    const checkout = await estadoCheckout(db, req.tienda.id, ajustes);
    const origen = `${req.protocol}://${req.host}`;
    Object.assign(res.locals, {
      tienda: req.tienda,
      categorias: arbol,
      // Los botones de ofertas del menú: aparte de las categorías.
      ofertasMenu: await ofertasDelMenu(db, req.tienda.id),
      ajustes,
      origen,
      urlActual: `${origen}${req.path}`,
      urlLogo: urlImagen(req.tienda.id, logo),
      // Ancho y alto del logo, para reservarle su lugar en la cabecera antes de que cargue.
      medidasLogo: await dimensionesDe(config.dirSubidas, req.tienda.id, logo),
      logoAlto: ajustes.logoTamano,
      colorTexto: colorDeTextoSobre(ajustes.colorPrincipal),
      // Tipografía, esquinas, tarjetas y color de la franja que eligió la tienda (ver estiloDeTienda en diseno.js).
      estilo: estiloMaqueta
        ? { ...estiloBase, variables: [estiloBase.variables, estiloMaqueta.variables].filter(Boolean).join('; '), hojaDeFuente: estiloMaqueta.hojaDeFuente, atributos: `${estiloBase.atributos ?? ''}${estiloMaqueta.atributos}` }
        : estiloBase,
      // Los datos de la maqueta en uso (o null): con ellos la portada usa su plantilla y se suma tema-maqueta.css.
      temaMaqueta: maqueta?.datos ?? null,
      codigoCabecera: codigos?.cabecera ?? '',
      codigoPie: codigos?.pie ?? '',
      urlCategoria,
      // Cuántas categorías se ven de entrada como botones en la portada y en el pie; el resto queda en "Ver todas".
      limiteCategoriasPortada: ajustes.categoriasPortada === 'todas' ? Infinity : CATEGORIAS_EN_PORTADA,
      limiteCategoriasPie: ajustes.categoriasPortada === 'todas' ? Infinity : CATEGORIAS_EN_PIE,
      estadoStock,
      porcentajeOff,
      preciosExtra: (centavos) => preciosExtra(centavos, ajustes),
      meta: { descripcion: ajustes.descripcion.slice(0, 160) || `Comprá online en ${req.tienda.nombre}.`, imagen: null, tipo: 'website' },
      busqueda: '',
      // Con checkout el carrito termina en /checkout; si no, el pedido se manda por WhatsApp.
      checkoutActivo: checkout.activo,
      noIndexar: Boolean(req.vistaPrevia),
    });
    req.arbol = arbol;
    req.ajustes = ajustes;
    req.checkout = checkout;
    next();
  });

  // El panel vive en el dominio principal, para que la sesión sea una sola.
  router.use('/admin', (req, res) => res.redirect(`${urlPanel(req, config.dominio)}/admin`));

  const conFotos = (tiendaId, productos) =>
    productos.map((p) => ({ ...p, urlFoto: urlMiniatura(tiendaId, p.foto), urlFotoAlternativa: urlMiniatura(tiendaId, p.fotoAlternativa) }));

  // Una página del catálogo con filtros, orden y paginación. `base` son los filtros fijos (categoría o búsqueda).
  async function listado(req, base) {
    const tiendaId = req.tienda.id;
    const orden = ordenElegido(req, req.ajustes);
    const filtros = filtrosDe(req.query);
    const opciones = { ...base, ...filtros, sinStock: req.ajustes.sinStock };
    const total = await contarVisibles(db, tiendaId, opciones);
    const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
    const pagina = Math.min(paginas, Math.max(1, Number.parseInt(req.query.pagina, 10) || 1));
    const rango = await rangoDePrecios(db, tiendaId);
    const activos = [
      filtros.conStock && { texto: 'Con stock', url: conParametros(req, { stock: null, pagina: null }) },
      filtros.enOferta && { texto: 'En oferta', url: conParametros(req, { oferta: null, pagina: null }) },
      filtros.precioMin !== null && { texto: `Desde ${formatearPrecio(filtros.precioMin)}`, url: conParametros(req, { min: null, pagina: null }) },
      filtros.precioMax !== null && { texto: `Hasta ${formatearPrecio(filtros.precioMax)}`, url: conParametros(req, { max: null, pagina: null }) },
    ].filter(Boolean);
    return {
      productos: conFotos(tiendaId, await productosVisibles(db, tiendaId, { ...opciones, orden, limite: POR_PAGINA, desde: (pagina - 1) * POR_PAGINA })),
      total,
      pagina,
      paginas,
      mostrados: Math.min(total, pagina * POR_PAGINA),
      urlSiguiente: pagina < paginas ? conParametros(req, { pagina: String(pagina + 1) }) : null,
      filtros: {
        ...filtros,
        min: filtros.precioMin === null ? '' : filtros.precioMin / 100,
        max: filtros.precioMax === null ? '' : filtros.precioMax / 100,
        activos,
        urlLimpiar: conParametros(req, { stock: null, oferta: null, min: null, max: null, pagina: null }),
        rango: { minimo: Math.floor((rango.minimo ?? 0) / 100), maximo: Math.ceil((rango.maximo ?? 0) / 100) },
      },
      ordenes: ORDENES,
      orden,
      hayFiltros: activos.length > 0,
    };
  }

  // La portada con el diseño de la maqueta: su plantilla (portada-maqueta.ejs) con los productos, las categorías y las fotos reales.
  async function portadaMaqueta(req, res, datos) {
    const m = res.locals.temaMaqueta;
    const textos = textosDeLaPortada(m, { nombre: req.tienda.nombre, descripcion: req.ajustes.descripcion });
    const destacados = await productosVisibles(db, req.tienda.id, { soloDestacados: true, orden: req.ajustes.ordenCatalogo, limite: MAX_DESTACADOS, sinStock: req.ajustes.sinStock });
    const fotos = await Promise.all(
      m.fotos.map(async (foto) => ({ grande: urlImagen(req.tienda.id, foto), mediana: urlMiniatura(req.tienda.id, foto, 'm'), medidas: await dimensionesDe(config.dirSubidas, req.tienda.id, foto) })),
    );
    // La franja que corre: el anuncio, las categorías, los puntos fuertes y el nombre, como en la maqueta.
    const palabras = [textos.anuncio, ...req.arbol.slice(0, 4).map((c) => c.nombre), ...textos.valores.map((v) => v.titulo), req.tienda.nombre].filter(Boolean);
    res.locals.meta.imagen = fotos[0]?.grande ?? res.locals.urlLogo;
    res.render('tienda/catalogo', {
      titulo: req.tienda.nombre,
      migas: [],
      subcategorias: [],
      maqueta: { textos, fotos, categorias: req.arbol, palabras },
      banners: [],
      destacados: conFotos(req.tienda.id, destacados),
      hayArriba: true,
      ...datos,
    });
  }

  router.get('/', async (req, res) => {
    const datos = await listado(req, {});
    // Los bloques de la portada (Diseñar, función "Diseño dinámico" del plan) van solo en la primera vista, sin filtros ni orden elegido: ahí, el catálogo
    // es lo único que hay. Por defecto, los banners, los destacados y el catálogo, como siempre.
    const portada = !req.query.orden && !datos.hayFiltros && datos.pagina === 1;
    if (portada && res.locals.temaMaqueta) return portadaMaqueta(req, res, datos);
    // Los bloques ocultos, programados para más adelante o vencidos (y las cuentas regresivas que ya terminaron) no se dibujan: quedan guardados.
    const ahora = Date.now();
    const bloques = (portada ? bloquesDeAjustes(req.ajustes).filter((bloque) => bloqueVisible(bloque, ahora)) : [{ id: 'catalogo', tipo: 'catalogo', props: {} }]).map((bloque, lugar, todos) => ({
      ...bloque,
      // Sus colores (fondo, degradé, texto y si llega de punta a punta) y su diseño (aire, borde, animación, dónde se ve), ya resueltos para pintarlo.
      estilo: estiloDeBloque(bloque.props, req.ajustes, { capa: todos.length - lugar }),
      // Las direcciones de cada imagen del bloque: la mediana (540 px) y la grande.
      imagenes: Object.fromEntries(imagenesDeBloque(bloque).map(([clave, archivo]) => [clave, { mediana: urlMiniatura(req.tienda.id, archivo, 'm'), grande: urlImagen(req.tienda.id, archivo) }])),
      // Las de un bloque "Imagen y texto", como las usaba su vista.
      ...(bloque.props.imagen && { urlMediana: urlMiniatura(req.tienda.id, bloque.props.imagen, 'm'), urlGrande: urlImagen(req.tienda.id, bloque.props.imagen) }),
    }));
    const hay = (tipo) => bloques.some((b) => b.tipo === tipo);
    const opcionesDeStock = { sinStock: req.ajustes.sinStock };
    // Lo que cada bloque necesita de la tienda: los productos de una categoría, las categorías con una foto, el video, la fecha de la cuenta regresiva...
    for (const bloque of bloques) {
      const p = bloque.props;
      if (bloque.tipo === 'coleccion') {
        const elegida = p.categoria ? indexarCategorias(req.arbol).get(Number(p.categoria)) ?? null : null;
        // Una categoría elegida que ya no tiene productos a la vista: el bloque no muestra nada (y no se ve).
        bloque.categoria = elegida ? { nombre: elegida.nombre, url: urlCategoria(elegida) } : null;
        bloque.productos = p.categoria && !elegida ? [] : conFotos(req.tienda.id, await productosVisibles(db, req.tienda.id, { categoriaId: elegida ? elegida.id : null, orden: p.orden, limite: Number(p.cantidad) || 4, ...opcionesDeStock }));
      } else if (bloque.tipo === 'categorias') {
        bloque.categorias = await Promise.all(
          req.arbol.slice(0, Number(p.cantidad) || 4).map(async (c) => {
            const [producto] = p.estilo === 'fotos' ? await productosVisibles(db, req.tienda.id, { categoriaId: c.id, orden: 'nuevos', limite: 1, ...opcionesDeStock }) : [];
            return { nombre: c.nombre, url: urlCategoria(c), foto: producto?.foto ? urlMiniatura(req.tienda.id, producto.foto, 'm') : null };
          }),
        );
      } else if (bloque.tipo === 'video') {
        bloque.video = datosDeVideo(p.video);
      } else if (bloque.tipo === 'cuenta') {
        const fin = instanteDe(p.fin);
        bloque.fin = new Date(fin).toISOString();
        bloque.finTexto = FECHA_DE_CIERRE.format(fin);
        const segundos = Math.max(0, Math.floor((fin - ahora) / 1000));
        bloque.falta = { dias: Math.floor(segundos / 86400), horas: Math.floor((segundos % 86400) / 3600), minutos: Math.floor((segundos % 3600) / 60), segundos: segundos % 60 };
      } else if (bloque.tipo === 'preguntas') {
        bloque.preguntas = [1, 2, 3, 4, 5, 6].map((n) => ({ pregunta: p[`pregunta${n}`], respuesta: p[`respuesta${n}`] })).filter((q) => q.pregunta && q.respuesta);
        // Para los buscadores (FAQPage): las mismas preguntas, como datos estructurados.
        bloque.datosEstructurados = jsonEnScript({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: bloque.preguntas.map((q) => ({ '@type': 'Question', name: q.pregunta, acceptedAnswer: { '@type': 'Answer', text: q.respuesta } })),
        });
      } else if (bloque.tipo === 'contacto') {
        bloque.whatsapp = req.ajustes.whatsapp ? `https://wa.me/${req.ajustes.whatsapp}${p.mensaje ? `?text=${encodeURIComponent(p.mensaje)}` : ''}` : null;
      }
    }
    const banners = hay('banners')
      ? await Promise.all(
          (await listarBanners(db, req.tienda.id)).map(async (b) => ({
            ...b,
            urlImagen: urlImagen(req.tienda.id, b.imagen),
            urlImagenMovil: urlImagen(req.tienda.id, b.imagenMovil),
            medidas: await dimensionesDe(config.dirSubidas, req.tienda.id, b.imagen),
            medidasMovil: await dimensionesDe(config.dirSubidas, req.tienda.id, b.imagenMovil),
          })),
        )
      : [];
    const destacados = hay('destacados')
      ? await productosVisibles(db, req.tienda.id, { soloDestacados: true, orden: req.ajustes.ordenCatalogo, limite: MAX_DESTACADOS, sinStock: req.ajustes.sinStock })
      : [];
    // Ofertas: los productos con precio promocional (los mismos que muestra el filtro "Solo en oferta").
    const ofertas = hay('ofertas')
      ? await productosVisibles(db, req.tienda.id, { enOferta: true, orden: req.ajustes.ordenCatalogo, limite: MAX_DESTACADOS, sinStock: req.ajustes.sinStock })
      : [];
    // Las primeras fotos del catálogo van sin lazy solo si arriba no hay nada con imágenes (la página 2 siempre tiene algo arriba).
    const arriba = bloques.slice(0, bloques.findIndex((b) => b.tipo === 'catalogo'));
    const conImagenes = (b) =>
      (b.tipo === 'banners' && banners.length) ||
      (b.tipo === 'destacados' && destacados.length) ||
      (b.tipo === 'ofertas' && ofertas.length) ||
      Object.keys(b.imagenes).length > 0 ||
      (b.tipo === 'coleccion' && b.productos.length) ||
      (b.tipo === 'categorias' && b.categorias.some((c) => c.foto)) ||
      (b.tipo === 'video' && b.video);
    const hayArriba = datos.pagina !== 1 || arriba.some(conImagenes);
    // La imagen al compartir el link: la del primer banner o la de la primera portada con foto.
    res.locals.meta.imagen = banners[0]?.urlImagen ?? bloques.find((b) => b.tipo === 'portada' && b.imagenes.imagen)?.imagenes.imagen.grande ?? res.locals.urlLogo;
    res.render('tienda/catalogo', {
      titulo: req.tienda.nombre,
      migas: [],
      // En la portada, "ninguna" saca los botones de categorías (siguen en el menú y en el pie).
      subcategorias: req.ajustes.categoriasPortada === 'ninguna' ? [] : req.arbol,
      bloques,
      hayArriba,
      banners,
      destacados: conFotos(req.tienda.id, destacados),
      ofertas: conFotos(req.tienda.id, ofertas),
      ...datos,
    });
  });

  router.get('/categoria/*ruta', async (req, res, next) => {
    const encontrada = buscarCategoria(req.arbol, req.params.ruta);
    if (!encontrada) return next();
    const { categoria, migas } = encontrada;
    res.locals.meta.descripcion = `${categoria.nombre} en ${req.tienda.nombre}. Comprá online.`;
    res.render('tienda/catalogo', {
      titulo: categoria.nombre,
      migas,
      subcategorias: categoria.hijas,
      banners: [],
      destacados: [],
      ...(await listado(req, { categoriaId: categoria.id })),
    });
  });

  // Una oferta: sus productos, como un catálogo. Si está desactivada o no existe, es una página que no existe.
  router.get('/oferta/:slug', async (req, res, next) => {
    const oferta = await ofertaPublica(db, req.tienda.id, req.params.slug);
    if (!oferta) return next();
    res.locals.meta.descripcion = `${oferta.nombre}: ${oferta.porcentaje}% de descuento en ${req.tienda.nombre}.`;
    res.render('tienda/catalogo', {
      titulo: oferta.nombre,
      migas: [],
      subcategorias: [],
      banners: [],
      destacados: [],
      ...(await listado(req, { productoIds: oferta.productoIds })),
    });
  });

  router.get('/buscar', async (req, res) => {
    const busqueda = String(req.query.q ?? '').trim().slice(0, 80);
    res.locals.busqueda = busqueda;
    const datos = await listado(req, { busqueda });
    // Sin nada escrito no se muestra todo el catálogo: solo el buscador y las categorías para empezar.
    if (!busqueda) Object.assign(datos, { productos: [], total: 0, mostrados: 0, urlSiguiente: null });
    res.render('tienda/catalogo', {
      titulo: busqueda ? `Resultados para "${busqueda}"` : 'Buscar',
      migas: [],
      subcategorias: [],
      banners: [],
      destacados: [],
      ...datos,
      paginaBusqueda: true,
    });
  });

  // Sugerencias del buscador mientras se escribe.
  router.get('/api/buscar', async (req, res) => {
    const busqueda = String(req.query.q ?? '').trim().slice(0, 80);
    if (busqueda.length < 2) return res.json({ total: 0, productos: [] });
    const opciones = { busqueda, sinStock: req.ajustes.sinStock };
    const productos = await productosVisibles(db, req.tienda.id, { ...opciones, orden: 'nombre', limite: MAX_SUGERENCIAS });
    res.json({
      total: await contarVisibles(db, req.tienda.id, opciones),
      productos: productos.map((p) => ({
        nombre: p.nombre,
        url: `/producto/${p.slug}`,
        precio: `${p.precioHasta !== p.precioDesde ? 'Desde ' : ''}${formatearPrecio(p.precioDesde)}`,
        foto: urlMiniatura(req.tienda.id, p.foto, 's'),
      })),
    });
  });

  // Precios y stock actuales de lo que hay en el carrito (el carrito vive en el navegador).
  router.get('/api/carrito', async (req, res) => {
    // ?ids=A,B (los carritos de antes pedían ?skus=).
    const ids = [...new Set(String(req.query.ids ?? req.query.skus ?? '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_EN_CARRITO);
    res.json({
      variantes: (await variantesParaCarrito(db, req.tienda.id, ids)).map((v) => ({
        ...v,
        foto: urlMiniatura(req.tienda.id, v.foto, 's'),
        url: `/producto/${v.slug}`,
        disponibles: Math.min(v.stock, MAX_EN_CARRITO),
      })),
    });
  });

  router.get('/producto/:slug', async (req, res, next) => {
    const producto = await productoVisible(db, req.tienda.id, req.params.slug);
    if (!producto) return next();
    const indice = indexarCategorias(req.arbol);
    const variantes = producto.variantes.map((v) => datosVariante(v, producto, req.ajustes));
    const inicial = variantes.find((v) => v.hayStock) ?? variantes[0];
    const valoresPorAtributo = producto.atributos.map((_, n) => [...new Set(producto.variantes.map((v) => v.valores[n]))]);
    // fotos: la versión grande (visor, datos para Google y vista previa al compartir). Las otras, para la ficha.
    const fotos = producto.fotos.map((archivo) => urlImagen(req.tienda.id, archivo));
    const fotosMedianas = producto.fotos.map((archivo) => urlMiniatura(req.tienda.id, archivo, 'm'));
    const fotosChicas = producto.fotos.map((archivo) => urlMiniatura(req.tienda.id, archivo, 's'));
    // Las fotos de otra opción que la elegida (por ejemplo, de otro color) arrancan escondidas; tienda.js las cambia al elegir otra. Si no quedara ninguna, se ven todas.
    const fotosDeLaOpcion = producto.fotosValores.map((valor) => !valor || inicial.valores.includes(valor));
    const fotosOcultas = fotosDeLaOpcion.some(Boolean) ? fotosDeLaOpcion.map((ok) => !ok) : fotosDeLaOpcion.map(() => false);
    const relacionados = await productosRelacionados(db, req.tienda.id, { slug: producto.slug, categoriaIds: producto.categoriaIds });

    // Para la vista previa al compartir el link y para Google.
    const { origen } = res.locals;
    const finales = producto.variantes.map((v) => v.precioPromocional ?? v.precio);
    res.locals.meta = {
      descripcion: (producto.descripcion || `${producto.nombre} en ${req.tienda.nombre}.`).replace(/\s+/g, ' ').slice(0, 160),
      imagen: fotos[0] ?? res.locals.urlLogo,
      tipo: 'product',
      precio: Math.min(...finales) / 100,
    };
    const datosEstructurados = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: producto.nombre,
      description: producto.descripcion || undefined,
      image: fotos.map((url) => `${origen}${url}`),
      sku: producto.variantes[0].idProducto, // "sku" es el nombre que usa schema.org para el código del producto
      brand: producto.marca ? { '@type': 'Brand', name: producto.marca } : undefined,
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'ARS',
        lowPrice: Math.min(...finales) / 100,
        highPrice: Math.max(...finales) / 100,
        offerCount: producto.variantes.length,
        availability: producto.variantes.some((v) => v.stock > 0) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
    };

    res.render('tienda/producto', {
      titulo: producto.nombre,
      producto,
      inicial,
      valoresPorAtributo,
      categoriasProducto: producto.categoriaIds.map((id) => indice.get(id)).filter(Boolean),
      fotos,
      fotosMedianas,
      fotosChicas,
      fotosValores: producto.fotosValores,
      fotosOcultas,
      relacionados: conFotos(req.tienda.id, relacionados),
      variantesJson: jsonEnScript(variantes),
      datosEstructurados: jsonEnScript(datosEstructurados),
    });
  });

  // ---------- Checkout ----------
  // El carrito vive en el navegador y llega en la URL (?id=A&cantidad=2&id=B&cantidad=1). Todo se vuelve
  // a calcular acá con los precios y el stock de la base: lo que manda el navegador es solo qué y cuánto.

  // Las opciones de entrega y pago listas para mostrar, con lo que necesita el script para recalcular el total.
  // `provincia`: la que eligió el comprador ('' si todavía no): las entregas con precio por provincia cobran según ella.
  function opcionesCheckout(req, subtotal, provincia = '') {
    const { entregas, pagos } = req.checkout;
    return {
      entregas: entregas.map((e) => {
        const envio = costoEnvio(e, subtotal, provincia);
        return {
          ...e,
          textoCosto: envio === 0 && costoParaProvincia(e, provincia) > 0 ? 'Gratis' : textoCosto(e, provincia),
          // "Gratis desde $X" solo si todavía no se llegó.
          // Se mira el subtotal y no el envío: con precios por provincia y sin provincia elegida el envío todavía es desconocido (null).
          textoGratis: e.gratisDesde !== null && subtotal < e.gratisDesde ? `Gratis desde ${formatearPrecio(e.gratisDesde)}` : null,
        };
      }),
      pagos: pagos.map((p) => ({
        ...p,
        detalle:
          p.clave === 'transferencia' ? 'Te mostramos los datos de la cuenta al confirmar el pedido.'
          : p.clave === 'efectivo' ? 'Pagás cuando retirás o recibís el pedido.'
          : `${p.enLinea ? DETALLE_MERCADOPAGO_EN_LINEA : 'Tarjeta de crédito, débito o dinero en cuenta.'}${req.ajustes.cuotasSinInteres ? ` Hasta ${req.ajustes.cuotasSinInteres} cuotas sin interés.` : ''}`,
      })),
    };
  }

  // sinItems: se entró a /checkout sin productos en la URL (el script usa el carrito guardado en el navegador).
  function mostrarCheckout(req, res, { lineas, cambios = [], valores = {}, errores = {}, status = 200, sinItems = false }) {
    const subtotal = subtotalDe(lineas);
    const provincia = valores.provincia ?? '';
    const { entregas, pagos } = opcionesCheckout(req, subtotal, provincia);
    // Si hay una sola opción, ya viene elegida.
    const elegida = {
      entrega: valores.entrega ?? (entregas.length === 1 ? String(entregas[0].id) : ''),
      pago: valores.pago ?? (pagos.length === 1 ? pagos[0].clave : ''),
    };
    const entrega = entregas.find((e) => String(e.id) === elegida.entrega) ?? null;
    const pago = pagos.find((p) => p.clave === elegida.pago) ?? null;
    res.locals.noIndexar = true;
    res.set('Cache-Control', 'private, no-store');
    res.status(status).render('tienda/checkout', {
      titulo: 'Finalizar compra',
      sinWhatsappFlotante: true,
      lineas: lineas.map((l) => ({ ...l, urlFoto: urlMiniatura(req.tienda.id, l.foto, 's') })),
      cambios,
      valores: { provincia: '', ...valores, ...elegida },
      errores,
      entregas,
      pagos,
      entregaElegida: entrega,
      // El costo de la entrega elegida para la provincia elegida (null: se coordina después; undefined: no hay entrega elegida).
      costoEntregaElegida: entrega ? costoParaProvincia(entrega, provincia) : undefined,
      entregaPorProvincia: Boolean(entrega && dependeDeProvincia(entrega)),
      totales: calcularTotales(subtotal, entrega, pago, provincia),
      provincias: PROVINCIAS,
      datosCheckout: jsonEnScript({
        subtotal,
        entregas: entregas.map(({ id, tipo, costo, gratisDesde, aceptaEfectivo, preciosProvincia }) => ({ id: String(id), tipo, costo, gratisDesde, aceptaEfectivo, preciosProvincia })),
        pagos: pagos.map(({ clave, descuento, enLinea }) => ({ clave, descuento, enLinea: Boolean(enLinea) })),
        carrito: lineas.map(({ idProducto, cantidad }) => ({ idProducto, cantidad })),
        sinItems,
      }),
    });
  }

  router.get('/checkout', async (req, res) => {
    if (!req.checkout.activo) return res.redirect('/');
    const items = leerItems(req.query);
    const { lineas, cambios } = await lineasDelCarrito(db, req.tienda.id, items);
    mostrarCheckout(req, res, { lineas, cambios, sinItems: items.length === 0 });
  });

  router.post('/checkout', express.urlencoded({ extended: false, limit: '64kb' }), async (req, res) => {
    // Un formulario de otro sitio no puede hacer pedidos en nombre de nadie.
    const origen = req.get('origin');
    if (origen && origen !== res.locals.origen) return res.status(403).render('tienda/no-encontrado', { titulo: 'No encontrado' });
    if (!req.checkout.activo) return res.redirect(303, '/');
    // Campo trampa: lo completan los robots, las personas no lo ven.
    if (req.body.sitio) return res.redirect(303, '/');

    const items = leerItems(req.body);
    const { lineas, cambios } = await lineasDelCarrito(db, req.tienda.id, items);
    const { valores, errores, datos } = validarCheckout(req.body, req.checkout);
    const volver = (extra) => mostrarCheckout(req, res, { lineas, cambios, valores, errores, status: 400, ...extra });

    if (lineas.length === 0) return volver({ cambios: [...cambios, 'Tu carrito está vacío.'] });
    if (cambios.length > 0 || Object.keys(errores).length > 0) return volver();
    if (!limitePedidos.puede(req.ip)) {
      return volver({ cambios: ['Hiciste muchos pedidos seguidos. Esperá un rato o escribinos para terminar la compra.'] });
    }

    let pedido;
    try {
      pedido = await crearPedido(db, req.tienda.id, items, datos);
    } catch (error) {
      if (!(error instanceof ErrorDeStock)) throw error;
      // Alguien compró lo mismo mientras tanto: se muestra el carrito actualizado.
      const actual = await lineasDelCarrito(db, req.tienda.id, items);
      return volver({ lineas: actual.lineas, cambios: error.problemas });
    }
    limitePedidos.registrar(req.ip);
    // Si dejó su mail y marcó que quiere recibir ofertas, queda suscripto (con su consentimiento). Un fallo acá no puede romper la compra.
    if (datos.cliente.email && req.body.ofertas === '1') {
      await suscribir(db, req.tienda.id, { email: datos.cliente.email, nombre: datos.cliente.nombre, origen: 'pedido' })
        .catch((error) => console.error(`No se pudo suscribir a las ofertas de la tienda ${req.tienda.id}: ${error.message}`));
    }
    // Si el plan de la tienda incluye los avisos, le llega por mail el pedido nuevo (a su casilla). Sin esperar: el comprador no tiene que demorarse por esto.
    const panel = urlPanel(req, config.dominio);
    void leerPedido(db, req.tienda.id, pedido.id)
      .then((completo) => avisarATienda({ db, notificar, tiendaId: req.tienda.id, aviso: avisoPedidoNuevo(completo, { urlPanel: panel }) }))
      .catch((error) => console.error(`No se pudo avisar a la tienda ${req.tienda.id} del pedido ${pedido.id}: ${error.message}`));
    // Con la cuenta de Mercado Pago de la tienda conectada, el comprador paga en el momento: se lo lleva a Mercado Pago sin pasos de más.
    // Si algo falla, el pedido igual quedó hecho: se le muestra con el botón para intentar de nuevo.
    if (datos.pago.clave === 'mercadopago' && datos.pago.enLinea) {
      const cobro = await armarCobro(req, res, await leerPedidoPorToken(db, req.tienda.id, pedido.token));
      return res.redirect(303, cobro ? cobro.initPoint : `/pedido/${pedido.token}?nuevo=1&mp=error`);
    }
    res.redirect(303, `/pedido/${pedido.token}?nuevo=1`);
  });

  // El link de pago de Mercado Pago de un pedido ({ initPoint }), o null si no se pudo (ver iniciarCobro en cobros-mp.js).
  // El aviso de pago va al dominio del panel: las tiendas se ven en sus subdominios, pero /webhooks solo existe en el panel.
  function armarCobro(req, res, pedido) {
    return iniciarCobro({
      db,
      config,
      tienda: req.tienda,
      pedido,
      urlPedido: `${res.locals.origen}/pedido/${pedido.token}`,
      urlAviso: `${urlPanel(req, config.dominio)}/webhooks/mercadopago/tienda/${req.tienda.id}`,
    });
  }

  // ---------- Ofertas por mail ----------

  // El formulario del pie de la tienda: quien lo completa pide recibir las ofertas. La respuesta es la misma tenga o no ya su mail cargado.
  router.post('/ofertas', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res) => {
    const origen = req.get('origin');
    if (origen && origen !== res.locals.origen) return res.status(403).render('tienda/no-encontrado', { titulo: 'No encontrado' });
    if (req.body.sitio) return res.redirect(303, '/'); // el campo trampa: lo completan los robots
    const email = String(req.body.email ?? '').trim().toLowerCase();
    if (!esEmail(email)) {
      return res.status(400).render('tienda/ofertas', { titulo: 'Ofertas por mail', encabezado: 'Ese mail no es válido', texto: 'Revisalo y probá de nuevo.', baja: null });
    }
    if (!limiteOfertas.puede(req.ip)) {
      return res.status(429).render('tienda/ofertas', { titulo: 'Ofertas por mail', encabezado: 'Probá más tarde', texto: 'Hubo muchos intentos seguidos.', baja: null });
    }
    limiteOfertas.registrar(req.ip);
    await suscribir(db, req.tienda.id, { email, origen: 'tienda' });
    res.render('tienda/ofertas', { titulo: 'Ofertas por mail', encabezado: '¡Listo!', texto: `Te vamos a escribir con las ofertas de ${req.tienda.nombre}. Cuando quieras, te das de baja desde cualquiera de los mails.`, baja: null });
  });

  // El link de baja de cada mail. Abrirlo no da de baja (los programas de mail lo abren solos para revisarlo): hay que apretar el botón.
  router.get('/baja/:token', async (req, res) => {
    const suscriptor = await leerPorToken(db, req.tienda.id, req.params.token);
    if (!suscriptor) return res.status(404).render('tienda/no-encontrado', { titulo: 'No encontrado' });
    res.render('tienda/ofertas', suscriptor.bajaEn
      ? { titulo: 'Baja de ofertas', encabezado: 'Ya estás dado de baja', texto: 'No te vamos a escribir más con ofertas.', baja: null }
      : { titulo: 'Baja de ofertas', encabezado: '¿Querés dejar de recibir ofertas?', texto: `Dejamos de escribirle a ${suscriptor.email}.`, baja: req.params.token });
  });

  router.post('/baja/:token', express.urlencoded({ extended: false, limit: '1kb' }), async (req, res) => {
    const suscriptor = await leerPorToken(db, req.tienda.id, req.params.token);
    if (!suscriptor) return res.status(404).render('tienda/no-encontrado', { titulo: 'No encontrado' });
    await darDeBaja(db, req.tienda.id, { token: req.params.token });
    res.render('tienda/ofertas', { titulo: 'Baja de ofertas', encabezado: 'Listo, te dimos de baja', texto: 'No te vamos a escribir más con ofertas.', baja: null });
  });

  // El pedido, para el cliente: qué compró, cómo pagar y en qué estado está. El link no se puede adivinar.
  router.get('/pedido/:token', async (req, res, next) => {
    let pedido = await leerPedidoPorToken(db, req.tienda.id, req.params.token);
    if (!pedido) return next();
    const { ajustes } = req;
    const urlPedido = `${res.locals.origen}/pedido/${pedido.token}`;
    const mp = ['ok', 'pendiente', 'error'].includes(req.query.mp) ? req.query.mp : null;
    // Si vuelve de Mercado Pago (o el pedido sigue esperando el pago), se le pregunta a Mercado Pago cómo salió, sin esperar al aviso aparte:
    // así el comprador ve su pedido como pagado apenas vuelve. Lo que trae la URL (payment_id) solo dice qué pago mirar. Si falla, la página se ve igual.
    const pagoEnLinea = req.checkout.pagos.some((p) => p.clave === 'mercadopago' && p.enLinea);
    if (mp && pedido.pago === 'mercadopago' && pedido.estado === 'nuevo' && pagoEnLinea && limiteCobrosMp.puede(req.ip)) {
      limiteCobrosMp.registrar(req.ip);
      try {
        const pagoId = /^\d{1,20}$/.test(String(req.query.payment_id ?? '')) ? String(req.query.payment_id) : null;
        const resultado = await sincronizarPedido({ db, config, notificar, tienda: req.tienda, pedido, urlBaseTienda: res.locals.origen, urlPanel: urlPanel(req, config.dominio), pagoId });
        if (resultado.estadoPago) pedido = await leerPedidoPorToken(db, req.tienda.id, req.params.token);
      } catch (error) {
        console.error(`Mercado Pago: no se pudo verificar el pago del pedido ${pedido.id} al volver el comprador:`, error.status ?? '', error.message);
      }
    }
    const whatsapp = ajustes.whatsapp
      ? `https://wa.me/${ajustes.whatsapp}?text=${encodeURIComponent(resumenEnTexto(pedido, { tienda: req.tienda.nombre, urlPedido }))}`
      : null;
    const comprobante = ajustes.whatsapp
      ? `https://wa.me/${ajustes.whatsapp}?text=${encodeURIComponent(`¡Hola ${req.tienda.nombre}! Te mando el comprobante de la transferencia del pedido #${pedido.numero} por ${formatearPrecio(pedido.total)}.`)}`
      : null;
    // La línea de tiempo del pedido (solo con lo que es para el comprador: las correcciones internas no salen).
    const seguimiento = pedido.estado === 'cancelado' ? null : armarSeguimiento(pedido, await leerEventos(db, pedido.id, { soloCliente: true }));
    if (seguimiento) for (const paso of seguimiento.pasos) paso.fecha = paso.fecha ? formatearFecha(paso.fecha) : null;
    res.locals.noIndexar = true;
    res.set('Cache-Control', 'private, no-store');
    res.render('tienda/pedido', {
      titulo: `Pedido #${pedido.numero}`,
      pedido,
      nuevo: req.query.nuevo === '1',
      estado: tituloParaCliente(pedido),
      seguimiento,
      direccion: direccionEnUnaLinea(pedido.direccion),
      instruccionesMercadopago: instruccionesMercadopago(ajustes),
      // Mercado Pago en línea: el comprador paga desde el botón de su pedido (si el envío ya tiene costo). `retornoMp` es cómo volvió de Mercado Pago.
      pagoEnLinea: pagoEnLinea && pedido.envio !== null,
      pagoPendiente: ['pending', 'in_process', 'authorized'].includes(pedido.mp.pagoEstado) || mp === 'pendiente',
      retornoMp: mp,
      whatsapp,
      comprobante,
      urlPedido,
    });
  });

  // "Pagar con Mercado Pago" desde la página del pedido: arma el pago (o reutiliza el que ya estaba armado) y manda al comprador a Mercado Pago.
  // Es un POST (con el mismo control de origen que el checkout) porque arma un pago: un link que se abre solo, o que lo abre un buscador, no debería.
  router.post('/pedido/:token/pagar', express.urlencoded({ extended: false, limit: '4kb' }), async (req, res, next) => {
    const origen = req.get('origin');
    if (origen && origen !== res.locals.origen) return res.status(403).render('tienda/no-encontrado', { titulo: 'No encontrado' });
    const pedido = await leerPedidoPorToken(db, req.tienda.id, req.params.token);
    if (!pedido) return next();
    const volver = `/pedido/${pedido.token}`;
    if (pedido.pago !== 'mercadopago' || pedido.estado !== 'nuevo') return res.redirect(303, volver);
    if (!limiteCobrosMp.puede(req.ip)) return res.redirect(303, `${volver}?mp=error`);
    limiteCobrosMp.registrar(req.ip);
    const cobro = await armarCobro(req, res, pedido);
    res.redirect(303, cobro ? cobro.initPoint : `${volver}?mp=error`);
  });

  router.use((req, res) => {
    res.status(404).render('tienda/no-encontrado', { titulo: 'No encontrado' });
  });

  return router;
}
