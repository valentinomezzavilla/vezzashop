// "Descargar plantilla": un .zip con el HTML de la tienda (tal como se ve hoy) para escribir un CSS propio que coincida con él.
//
// Trae la portada, el catálogo y una ficha de producto (las páginas que cambian de estructura), la hoja de estilos de la tienda
// (tienda.css, y tema-maqueta.css si usa una maqueta), el CSS propio que ya tiene (mi-estilo.css, ya enlazado en cada página) y un LEEME con
// los nombres de las clases. Se abre con doble clic: cada página lleva los links a imágenes y páginas de la tienda ya completos.
//
// Las páginas se piden a la vidriera de verdad, la misma que arma la vista previa de Diseñar (ver capturarPagina), y después se limpian:
// sin scripts (la plantilla es estática, y así los códigos de seguimiento no cuentan visitas), sin el CSS propio incrustado (va aparte,
// en mi-estilo.css) y con las direcciones que empiezan con "/" convertidas a direcciones completas de la tienda.
import { readFile } from 'node:fs/promises';
import { zipSync, strToU8 } from 'fflate';

const CARPETA_PUBLICA = new URL('./publico/', import.meta.url);
const ESPERA_MAXIMA_MS = 15_000;

// Le pide una página a la vidriera sin enviar nada al navegador: se queda con lo que iba a responder. Usa el mismo pedido y la misma
// respuesta del panel (como la vista previa de Diseñar) y los deja como estaban. Devuelve { status, html } o tira un Error.
export function capturarPagina({ vidriera, req, res, tienda, ruta }) {
  return new Promise((resolver, rechazar) => {
    const antes = { method: req.method, url: req.url, originalUrl: req.originalUrl, tienda: req.tienda, locals: res.locals, status: res.statusCode };
    const propios = ['send', 'end', 'redirect', 'json'];
    let terminado = false;
    const terminar = (error, valor) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      for (const metodo of propios) delete res[metodo];
      Object.assign(req, { method: antes.method, url: antes.url, originalUrl: antes.originalUrl, tienda: antes.tienda });
      res.locals = antes.locals;
      res.statusCode = antes.status;
      return error ? rechazar(error) : resolver(valor);
    };
    const reloj = setTimeout(() => terminar(new Error(`La página ${ruta} tardó demasiado.`)), ESPERA_MAXIMA_MS);

    req.tienda = tienda;
    req.method = 'GET';
    req.url = ruta;
    req.originalUrl = ruta;
    res.locals = { ...antes.locals };
    res.statusCode = 200;
    res.send = (cuerpo) => terminar(null, { status: res.statusCode, html: typeof cuerpo === 'string' ? cuerpo : null });
    res.end = () => terminar(null, { status: res.statusCode, html: null });
    res.json = () => terminar(null, { status: res.statusCode, html: null });
    res.redirect = () => terminar(null, { status: 302, html: null });
    try {
      vidriera(req, res, (error) => terminar(error ?? new Error(`La tienda no tiene la página ${ruta}.`)));
    } catch (error) {
      terminar(error);
    }
  });
}

const sinEscapar = (texto) => texto.replaceAll('&amp;', '&');

// Limpia el HTML de una página de la tienda para guardarlo como plantilla.
//   origen   la dirección de la tienda (https://mitienda.com), para completar los links que empiezan con "/"
//   locales  { '/': 'portada.html', ... }: las páginas que van en el .zip se enlazan entre sí en vez de ir a la tienda
//   quitar   textos que no tienen que quedar (los códigos de seguimiento y el CSS propio incrustado)
export function prepararHtml(html, { origen, locales = {}, quitar = [], titulo = '' }) {
  let salida = html;
  for (const texto of quitar) if (texto) salida = salida.replace(texto, () => '');
  salida = salida
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<link\b[^>]*rel="canonical"[^>]*>/gi, '')
    .replace(/href="\/tienda\.css"/, 'href="tienda.css"')
    .replace(/href="\/tema-maqueta\.css"/, 'href="tema-maqueta.css"');

  const completar = (valor) => {
    if (!valor.startsWith('/') || valor.startsWith('//')) return valor;
    return locales[sinEscapar(valor)] ?? `${origen}${valor}`;
  };
  salida = salida
    .replace(/\b(href|src|poster|action)="([^"]*)"/gi, (_, atributo, valor) => `${atributo}="${completar(valor)}"`)
    .replace(/\bsrcset="([^"]*)"/gi, (_, valor) => `srcset="${valor.replace(/(^|,\s*)(\/[^\s,]+)/g, (__, coma, ruta) => `${coma}${completar(ruta)}`)}"`)
    .replace(/url\((&quot;|["']?)(\/(?!\/)[^)"'&\s]*)/g, (_, comilla, ruta) => `url(${comilla}${origen}${ruta}`);

  // Después del último <style> de la cabecera: el CSS propio pisa a todo lo demás, como en la tienda.
  salida = salida.replace('</head>', () => '  <link rel="stylesheet" href="mi-estilo.css">\n</head>');
  const aviso = `<!-- Plantilla de ${titulo || 'tu tienda'}: así está armada hoy. Escribí tu CSS en mi-estilo.css y abrí esta página para ver cómo queda. Leé el LEEME.txt. -->`;
  return salida.replace(/^(<!doctype html>\s*)/i, (inicio) => `${inicio}${aviso}\n`);
}

const GUIA = `
CÓMO LLEGAR A CADA PARTE DE LA TIENDA
=====================================

Abrí portada.html, catalogo.html o producto.html en el navegador, hacé clic derecho sobre lo que querés cambiar y elegí "Inspeccionar":
ahí ves su clase. También podés buscar en estos archivos (son el HTML de tu tienda, sin tocar nada).

Estructura de toda la tienda
  header.cabecera        la cabecera (con el logo, la búsqueda y el carrito)
  nav.navegacion         el menú de categorías
  main.contenido         lo que cambia en cada página
  footer.pie             el pie (.pie-bloque, .pie-categorias)
  body[data-tarjeta], body[data-foto], body[data-texto-tarjeta], body[data-banners]
                         lo que elegiste en Diseño para las tarjetas y los banners (solo aparecen si no es lo de siempre)

Bloques de la portada (cada uno es una <section>)
  .bloque.bloque-<tipo>  texto, valores, preguntas, galeria, numeros, cinta, contacto, cuenta, categorias, video, testimonios
  .bloque.hero           la portada grande (.hero-sobre, .hero-dividido, .hero-solo-texto)
  .seccion-destacados    destacados (con .seccion-ofertas las ofertas y con .bloque-coleccion una colección)
  .bloque-espacio        el espacio en blanco
  .carrusel              los banners
  Adentro de cada uno:   .bloque-interior, .bloque-contenido, .titulo-seccion
  Lo que elegiste en Diseñar: .bloque-con-fondo, .bloque-completo, .bloque-forma-ola / -curva / -diagonal,
                         .bloque-aire-compacto / -amplio, .anima, .solo-computadora, .solo-celular
  Ojo: los bloques no tienen un nombre propio. Dos bloques del mismo tipo se distinguen por su título (#titulo-<id>)
  o por el lugar que ocupan (:nth-of-type).

Catálogo y producto
  .grilla  .tarjeta-producto (.foto, .etiquetas, .datos, .nombre, .precio)  .chips  .migas  .paginacion
  .precio-grande  .selector-variantes  .relacionados  .visor
  .boton  .boton-contorno  .boton-grande

Variables (lo más cómodo para cambios generales: se redefinen en :root)
  Colores    --acento  --acento-suave  --acento-texto  --fondo  --texto  --texto-suave  --texto-tenue
             --superficie  --superficie-hover  --borde  --borde-fuerte  --oferta  --ok  --error
  Formas     --radio  --radio-chico  --radio-grande  --radio-foto
  Medidas    --ancho  --margen  --alto-cabecera  --forma-alto
  Letra      --fuente-titulos  --fuente-texto
  Sombras    --sombra  --sombra-alta  --sombra-flotante

Ejemplo
  :root { --acento: #0a7d4b; --radio: 4px; }
  .tarjeta-producto .nombre { font-weight: 700; letter-spacing: .02em; }
  .seccion-ofertas .precio { color: var(--oferta); }

Lo que no se puede en el CSS propio
  - El signo <       - @import y @charset       - expression(), javascript: y parecidos
  - url(...) que no empiece con https:// o con / (las imágenes y tipografías que subís en Diseño se usan con su link /subidas/...)
`;

const leeme = ({ nombre, origen, paginas, conTema, hayCss }) => `PLANTILLA DE ${nombre.toUpperCase()}
${'='.repeat(`PLANTILLA DE ${nombre}`.length)}

Esto es el HTML de tu tienda (${origen}) tal como se ve hoy, para que tu CSS coincida con él.

Qué trae
${paginas.map(([archivo, detalle]) => `  ${archivo.padEnd(18)} ${detalle}`).join('\n')}
  tienda.css         la hoja de estilos de la tienda (solo para mirar: no se sube)${conTema ? '\n  tema-maqueta.css   la hoja de la maqueta que usa tu tienda (solo para mirar)' : ''}
  mi-estilo.css      ${hayCss ? 'tu CSS propio de hoy' : 'vacío: escribí tu CSS acá'}. Está enlazado en las tres páginas: guardá y recargá para ver los cambios

Cómo usarla
  1. Abrí portada.html en tu navegador (doble clic). Las imágenes y los links vienen de tu tienda, así que hace falta internet.
  2. Escribí tu CSS en mi-estilo.css con cualquier editor de texto.
  3. Cuando te guste, entrá a Diseño > A medida > CSS propio, tocá "Cargar un archivo .css" y elegí mi-estilo.css. Después, "Guardar cambios".

Es una foto de hoy: si cambiás bloques o colores en Diseño, descargá la plantilla de nuevo.
Las páginas no tienen JavaScript (así se ven todos los bloques, sin animaciones). Las imágenes y tipografías que subiste para tu CSS
se ven en la tienda de verdad; en tu computadora, con el CSS tal cual, pueden no cargar.
${GUIA}`;

// Arma el .zip. `paginas`: [{ archivo, detalle, html }]. Devuelve un Buffer.
export async function armarPlantilla({ nombre, origen, paginas, conTema, cssPropio }) {
  const tiendaCss = await readFile(new URL('tienda.css', CARPETA_PUBLICA));
  const archivos = {
    'LEEME.txt': strToU8(leeme({ nombre, origen, paginas: paginas.map((p) => [p.archivo, p.detalle]), conTema, hayCss: Boolean(cssPropio) })),
    'tienda.css': new Uint8Array(tiendaCss),
    'mi-estilo.css': strToU8(cssPropio ? `${cssPropio.trimEnd()}\n` : '/* Tu CSS propio. Cuando termines: Diseño > A medida > CSS propio > "Cargar un archivo .css". */\n'),
  };
  if (conTema) archivos['tema-maqueta.css'] = new Uint8Array(await readFile(new URL('tema-maqueta.css', CARPETA_PUBLICA)));
  for (const { archivo, html } of paginas) archivos[archivo] = strToU8(html);
  return Buffer.from(zipSync(archivos, { level: 6 }));
}

// Todo junto: pide las páginas, las limpia y devuelve el .zip. Sin catálogo no hay ficha de producto: esa página no va.
export async function generarPlantillaDeCss({ db, vidriera, req, res, tienda, origen, cssPropio }) {
  const producto = await db.prepare('SELECT slug FROM productos WHERE tienda_id = ? AND visible = 1 ORDER BY destacado DESC, id LIMIT 1').get(tienda.id);
  const pedidas = [
    { archivo: 'portada.html', ruta: '/', detalle: 'la portada con sus bloques' },
    { archivo: 'catalogo.html', ruta: '/?orden=nombre', detalle: 'el catálogo con sus tarjetas, filtros y páginas' },
    ...(producto ? [{ archivo: 'producto.html', ruta: `/producto/${producto.slug}`, detalle: 'la ficha de un producto' }] : []),
  ];
  const locales = Object.fromEntries(pedidas.map((p) => [p.ruta, p.archivo]));
  const capturadas = [];
  for (const pedida of pedidas) {
    const { status, html } = await capturarPagina({ vidriera, req, res, tienda, ruta: pedida.ruta });
    if (status !== 200 || !html) throw new Error(`No pudimos armar ${pedida.archivo}.`);
    capturadas.push({ ...pedida, html });
  }
  const conTema = capturadas[0].html.includes('href="/tema-maqueta.css"');
  const enUso = Boolean(cssPropio) && capturadas[0].html.includes(cssPropio);
  const codigos = await db.prepare('SELECT codigo_cabecera AS cabecera, codigo_pie AS pie FROM tiendas WHERE id = ?').get(tienda.id);
  const quitar = [codigos?.cabecera, codigos?.pie, enUso ? cssPropio : ''].filter(Boolean);
  const paginas = capturadas.map(({ archivo, detalle, html }) => ({ archivo, detalle, html: prepararHtml(html, { origen, locales, quitar, titulo: tienda.nombre }) }));
  return armarPlantilla({ nombre: tienda.nombre, origen, paginas, conTema, cssPropio: enUso ? cssPropio : '' });
}
