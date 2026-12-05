// INSTRUCCIONES-IA.md: el documento que va en la plantilla de CSS para que cualquier IA (o persona que programa) sepa qué hacer, con qué reglas y con
// qué datos de ESTA tienda. Se genera en cada descarga con lo que la tienda tiene hoy: las clases que de verdad aparecen en sus páginas, sus
// variables con los valores que eligió, los archivos que subió y el tope de caracteres vigente. La guía de lo que no cambia (qué es cada clase) está acá.
//
// La idea que ordena todo: poco CSS y bien puesto. tienda.css pesa más de 100 KB (no se le pide a una IA que lo lea entero) y el CSS propio se
// incrusta en el <style> de todas las páginas de la tienda, así que cada línea de más la descarga cada visitante.

const sinComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

const leerDeclaraciones = (bloque) => [...sinComentarios(bloque).matchAll(/(--[\w-]+)\s*:\s*([^;]+?)\s*(?:;|$)/g)].map(([, nombre, valor]) => [nombre, valor.replace(/\s+/g, ' ')]);

// Las variables de tienda.css (:root, las de siempre) y las que esta tienda cambió en su cabecera (su color principal, esquinas, letra...).
export function leerVariables(tiendaCss, html) {
  const base = new Map(leerDeclaraciones(tiendaCss.match(/:root\s*\{([^}]*)\}/)?.[1] ?? ''));
  const propias = new Map(leerDeclaraciones(html.match(/<style>\s*:root\s*\{([^}]*)\}\s*<\/style>/)?.[1] ?? ''));
  const ruido = /^--(e\d|t-[a-z]+|toque|desenfoque|anillo|logo-alto)$/;
  const lista = (mapa, soloSiNo) => [...mapa].filter(([nombre]) => !ruido.test(nombre) && !soloSiNo?.has(nombre));
  return { propias: lista(propias), deSiempre: lista(base, propias) };
}

// Los puntos de corte (en px) que usa la hoja de la tienda: mismos números para que lo nuevo cambie de forma justo donde cambia el resto.
export function puntosDeCorte(tiendaCss) {
  const valores = new Set([...tiendaCss.matchAll(/@media[^{]*\(\s*(?:max|min)-width:\s*(\d+)px\s*\)/g)].map((m) => Number(m[1])));
  return [...valores].sort((a, b) => a - b);
}

// Los nombres de clase que aparecen dentro del <body> de cada página: los comunes a todas y los que solo tiene cada una.
export function clasesPorPagina(paginas) {
  const de = (html) => {
    const cuerpo = html.slice(Math.max(0, html.indexOf('<body')));
    const clases = new Set();
    for (const [, valor] of cuerpo.matchAll(/\bclass="([^"]*)"/g)) {
      for (const clase of valor.split(/\s+/)) if (/^[a-z][\w-]*$/i.test(clase) && clase !== 'js-anima') clases.add(clase);
    }
    return clases;
  };
  const porPagina = paginas.map(({ archivo, html }) => ({ archivo, clases: de(html) }));
  const comunes = porPagina.length ? [...porPagina[0].clases].filter((c) => porPagina.every((p) => p.clases.has(c))) : [];
  const enComun = new Set(comunes);
  return {
    comunes: comunes.sort(),
    propias: porPagina.map(({ archivo, clases }) => ({ archivo, clases: [...clases].filter((c) => !enComun.has(c)).sort() })),
  };
}

// Los data-* del <body> (lo que la tienda eligió en Diseño para tarjetas y banners): si hay, las reglas de tienda.css los llevan adelante.
export const atributosDelBody = (html) => [...(html.match(/<body\b([^>]*)>/)?.[1] ?? '').matchAll(/\b(data-[\w-]+)(?:="([^"]*)")?/g)].map(([, nombre, valor]) => (valor ? `${nombre}="${valor}"` : nombre));

const lineas = (lista) => lista.map((linea) => `- ${linea}`).join('\n');
const numero = (n) => n.toLocaleString('es-AR');

export function instruccionesParaIa({ nombre, origen, maxCss, paginas, conTema, hayCss, variables, cortes, clases, atributos, lineasDeTienda, recursos = [] }) {
  const archivosHtml = paginas.map((p) => p.archivo);
  return `# Instrucciones para la IA: CSS propio de ${nombre}

Tu trabajo: escribir (o mejorar) **un solo archivo, \`mi-estilo.css\`**, para que la tienda ${nombre} (${origen}) se vea como pide quien te lo encargó.
Ese archivo es lo único que se entrega: se sube al panel de la tienda y se agrega al final de su hoja de estilos. No se puede cambiar el HTML ni subir JavaScript:
todo el diseño se logra con CSS sobre el HTML que ya existe.

## 1. Qué hay en esta carpeta

${lineas([
  `${archivosHtml.map((a) => `\`${a}\``).join(', ')}: el HTML real de la tienda tal como se ve hoy. **Solo para leer y para abrir en el navegador.** No se editan.`,
  `\`tienda.css\`: la hoja base de la tienda (${numero(lineasDeTienda)} líneas). **No la leas entera**: ocupa muchísimo y casi nada de eso hace falta. Buscá solo lo que vas a tocar, por ejemplo \`grep -n "tarjeta-producto" tienda.css\`, y mirá qué propiedades y qué selector usa.`,
  ...(conTema ? ['`tema-maqueta.css`: la hoja de la maqueta que usa esta tienda. Mismo criterio: buscar, no leer entera.'] : []),
  `\`mi-estilo.css\`: ${hayCss ? 'el CSS propio que la tienda tiene hoy. Partí de él y no pierdas lo que ya funciona, salvo que te pidan cambiarlo.' : 'vacío: acá escribís.'} Está enlazado al final de cada página, igual que en la tienda: guardá y recargá para ver los cambios.`,
])}

## 2. Reglas que no se pueden romper

Si no se cumplen, el panel rechaza el archivo al subirlo.

${lineas([
  `**Máximo ${numero(maxCss)} caracteres** en total (comentarios y espacios incluidos).`,
  'Ninguna `<` en todo el archivo. Si la necesitás dentro de un `content`, escribila como `\\3c`.',
  'Nada de `@import` ni `@charset`.',
  'Nada de `expression(`, `javascript:`, `vbscript:`, `behavior:` ni `-moz-binding`.',
  'Todo `url(...)` tiene que empezar con `https://` o con **una** barra (`/`), nunca con `//` ni con una ruta relativa como `fondo.png`.',
  'Solo CSS: nada de HTML, `<style>`, `<script>` ni JavaScript.',
  'Tipografías: las de Google Fonts se eligen en otro campo del panel (no con `@import`). Las propias se suben y se usan con `@font-face` (ver sección 6).',
])}

## 3. Cómo trabajar: poco CSS, bien puesto

El CSS propio se incrusta en el \`<style>\` de cada página de la tienda: **cada línea de más la descarga cada visitante**. Además, cuanto más CSS, más
fácil es romper algo. Por eso el orden es este:

1. **Primero, variables.** Redefinilas en \`:root\` (\`--acento\`, \`--fondo\`, \`--radio\`, \`--fuente-titulos\`...). Con 5 a 15 variables se cambia casi toda la tienda y de forma coherente.
2. **Después, reglas puntuales** (casi siempre entre 10 y 40) para lo que las variables no alcanzan: una tarjeta, un botón, un bloque de la portada.
3. Usá las variables en las reglas (\`color: var(--acento)\`) en vez de repetir códigos de color.
4. Selectores cortos, con las clases de la sección 5. Sin \`#id\`, sin cadenas largas de hijos. \`!important\` solo si no hay otra salida.
5. Sin comentarios largos: cuentan para el tope. Pasar los 6.000 caracteres casi siempre significa que se está reescribiendo la tienda en vez de personalizarla.
6. Si algo no cambia, no lo toques. No repitas lo que \`tienda.css\` ya hace bien.

**Si una regla tuya no se nota:** tu CSS va después de \`tienda.css\`, así que a igual especificidad gana el tuyo. Pero varias reglas de la tienda llevan \`body[data-tarjeta]\` o parecido adelante y pesan más.
Buscá la clase en \`tienda.css\` y copiá su prefijo (por ejemplo \`body[data-tarjeta] .tarjeta-producto\`).
${atributos.length ? `En esta tienda el \`<body>\` tiene: ${atributos.map((a) => `\`${a}\``).join(', ')}.` : 'En esta tienda el `<body>` no tiene atributos `data-*`: todo está en lo de siempre.'}

## 4. Lo que no hay que romper

${lineas([
  '**No ocultes** (`display: none`, `visibility`, `opacity: 0`, tamaño 0, fuera de pantalla) el carrito, el buscador, el menú, los precios, los botones de compra ni el botón de WhatsApp.',
  '**Contraste**: el texto sobre el color principal usa `--acento-texto` (la tienda lo calcula). Mantené un contraste de al menos 4,5:1 en texto y 3:1 en bordes de campos.',
  `**Celular primero**: la tienda cambia de forma en ${cortes.length ? cortes.map((c) => `${c}px`).join(', ') : 'varios anchos'}. Usá esos mismos puntos de corte en tus \`@media\`. No fijes anchos en px a contenedores ni pongas scroll horizontal. Probá a 390px y a 1280px de ancho.`,
  'Botones y links que se tocan con el dedo: al menos 44px de alto o ancho (`--toque`).',
  'Animaciones nuevas: respetá `@media (prefers-reduced-motion: reduce)` (sin movimiento).',
  'No cambies `position`, `z-index` ni la altura de `.cabecera`, `.navegacion` ni del menú del celular sin probarlo: es fácil taparlo o dejarlo sin poder abrirse.',
  'Los bloques de la portada con borde en ola, curva o diagonal (`.bloque-forma-*`) y los de punta a punta (`.bloque-completo`) usan `--forma-alto`, `--capa` y márgenes negativos para encastrar. No los pises.',
  'Lo que el cliente ya eligió en Diseño (colores, esquinas, tarjetas, tipografía) llega como variables y atributos del `<body>`. Si tu CSS los pisa, esa opción del panel deja de notarse: hacelo solo si te lo piden.',
])}

## 5. Mapa de la tienda

### Estructura de todas las páginas

${lineas([
  '`header.cabecera`: la cabecera (logo, búsqueda, carrito). `nav.navegacion`: el menú de categorías.',
  '`main.contenido`: lo que cambia en cada página. `footer.pie`: el pie (`.pie-bloque`, `.pie-categorias`).',
  '`.boton` (principal), `.boton-contorno`, `.boton-grande`: los botones.',
])}

### Portada: cada bloque es una \`<section>\`

${lineas([
  '`.bloque.bloque-<tipo>`: texto, valores, preguntas, galeria, numeros, cinta, contacto, cuenta, categorias, video, testimonios.',
  '`.bloque.hero`: la portada grande, con `.hero-sobre`, `.hero-dividido` o `.hero-solo-texto`.',
  '`.seccion-destacados`: destacados; con `.seccion-ofertas` son las ofertas y con `.bloque-coleccion`, una colección de una categoría.',
  '`.bloque-espacio`: el espacio en blanco. `.carrusel`: los banners.',
  'Adentro de un bloque: `.bloque-interior`, `.bloque-contenido`, `.titulo-seccion`.',
  'Lo que el cliente eligió para cada bloque: `.bloque-con-fondo`, `.bloque-completo`, `.bloque-forma-ola|curva|diagonal`, `.bloque-aire-compacto|amplio`, `.anima`, `.solo-computadora`, `.solo-celular`.',
  '**Los bloques no tienen un nombre propio.** Dos bloques del mismo tipo se distinguen por el id de su título (`#titulo-<id>`, mirá el HTML) o por el lugar (`:nth-of-type`). Si hace falta apuntar a uno solo, decilo: sirve más pedir que se agregue un atributo al bloque que hacer selectores frágiles.',
])}

### Catálogo y producto

${lineas([
  '`.grilla` y `.tarjeta-producto` (con `.foto`, `.etiquetas`, `.datos`, `.nombre`, `.precio`): el listado.',
  '`.chips`, `.migas`, `.paginacion`: filtros, camino de categorías y páginas.',
  '`.precio-grande`, `.selector-variantes`, `.relacionados`, `.visor`: la ficha del producto.',
])}

### Clases que aparecen en las páginas de esta tienda

Son todas las que hay en el HTML de esta carpeta (sin repetir). Si un nombre no está acá, no existe en esta tienda.

**En todas las páginas:** ${clases.comunes.map((c) => `\`${c}\``).join(' ')}

${clases.propias.map(({ archivo, clases: lista }) => `**Solo en \`${archivo}\`:** ${lista.length ? lista.map((c) => `\`${c}\``).join(' ') : '(nada propio)'}`).join('\n\n')}

### Variables de esta tienda (se redefinen en \`:root\`)

${variables.propias.length ? `Estas ya las cambió el cliente en Diseño (si las pisás, se pierde esa elección):\n\n${lineas(variables.propias.map(([n, v]) => `\`${n}: ${v}\``))}\n\n` : ''}Las de siempre (podés cambiarlas):

${lineas(variables.deSiempre.map(([n, v]) => `\`${n}: ${v}\``))}

## 6. Imágenes y tipografías subidas

${recursos.length
    ? `Estos archivos ya están subidos y se usan con su link:\n\n${recursos.map((r) => `- **${r.nombre}** (${r.tipo === 'imagen' ? 'imagen' : 'tipografía'}): \`${r.url}\`\n\`\`\`css\n${r.ejemplo}\n\`\`\``).join('\n')}\n`
    : 'Esta tienda todavía no subió archivos.'}
Para usar una imagen o una tipografía nueva, quien administra la tienda la sube en el panel (Diseño > A medida > CSS propio > "Imágenes y tipografías para tu CSS"), que da el link y el código listo (\`/subidas/<número>/recursos/<nombre>\`).
Si falta una, pedila; no inventes direcciones. En tu computadora esos links pueden no cargar, en la tienda de verdad sí.

## 7. Antes de entregar

${lineas([
  `Abrí ${archivosHtml.map((a) => `\`${a}\``).join(', ')} con \`mi-estilo.css\` en la misma carpeta y mirá cada una a 1280px y a 390px de ancho.`,
  'Repasá la sección 2 línea por línea: sin `<`, sin `@import`, todos los `url()` con `https://` o `/`.',
  `Contá los caracteres: tienen que ser menos de ${numero(maxCss)}. Lo ideal, bastante menos.`,
  'Confirmá que no ocultaste nada de la sección 4 y que no quedó scroll horizontal en el celular.',
])}

**Entrega:** el contenido completo y final de \`mi-estilo.css\` (reemplaza al anterior) y, aparte, 3 a 5 líneas que cuenten qué cambiaste y por qué. Si algo de lo pedido
no se puede lograr solo con CSS (por ejemplo, cambiar el orden de los bloques o el texto), decilo en vez de forzarlo: eso se hace desde Diseño o Diseñar en el panel.

## 8. Ejemplo del tamaño y el estilo que se espera

\`\`\`css
:root { --acento: #0a7d4b; --radio: 6px; --radio-grande: 10px; --fuente-titulos: Georgia, serif; }
.tarjeta-producto .nombre { font-weight: 700; letter-spacing: .02em; }
.seccion-ofertas .precio { color: var(--oferta); }
.bloque-cinta { text-transform: uppercase; letter-spacing: .08em; }
@media (max-width: ${cortes.includes(640) ? 640 : (cortes[0] ?? 640)}px) { .titulo-seccion { text-align: center; } }
\`\`\`
`;
}
