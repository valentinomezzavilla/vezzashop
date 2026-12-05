// Lo que se puede cambiar desde Diseñar además de los bloques de la portada: los ajustes de diseño de la tienda (colores, letra, cabecera, franja de anuncios, pie,
// catálogo y tarjetas), para armar toda la página desde una sola pantalla.
//
//  - Son los mismos ajustes de siempre (sección Diseño del panel): se validan con las mismas reglas (validarAjustes y validarAvanzados) y cada uno sigue la función
//    del plan que lo desbloquea (colores, tipografías, pie...). Acá solo se los ordena en "elementos" de la página (la página entera, la franja, la cabecera, el pie y
//    lo que se elige con el catálogo y los banners) y se describe cada campo para que el editor arme sus propiedades solo, sin código por cada uno.
//  - Lo que el plan no incluye se muestra bloqueado y el servidor lo ignora aunque llegue en el pedido (validarAvanzados).
import { AJUSTES_POR_DEFECTO, ESTILOS_MENU, FUENTES, SIN_STOCK, CATEGORIAS_PORTADA, validarAjustes } from './diseno.js';
import {
  BANNERS_ANCHOS,
  COLORES,
  FUNCION_DE_AJUSTE,
  LOGO_POSICIONES,
  MAX_CSS_PROPIO,
  PIE_ESTILOS,
  TARJETA_ESTILOS,
  TARJETA_TEXTOS,
  aplicarFunciones,
  validarAvanzados,
} from './diseno-por-plan.js';
import { RANGOS } from './publico/rangos.js';
import { ORDENES } from './vidriera.js';

// De un catálogo de opciones ({ clave: { titulo, ayuda, ...otras cosas internas } }) a lo que necesita el editor. `vista`: de cada opción, lo que hace falta para dibujarla
// en el editor (la tipografía, el redondeo de las esquinas...).
const opciones = (catalogo, vista = null) =>
  Object.fromEntries(Object.entries(catalogo).map(([clave, valor]) => [clave, { titulo: valor.titulo, ...(valor.ayuda && { ayuda: valor.ayuda }), ...(vista && { vista: vista(valor) }) }]));

// Una barra (ver RANGOS en publico/rangos.js): hasta dónde llega, sus extremos, cómo se lee lo elegido y su miniatura salen de ahí, igual que en la pantalla de Diseño.
const barra = (clave, extra = {}) => ({ clave, tipo: 'rango', ...RANGOS[clave], ...extra });

// Un campo: { clave, tipo, etiqueta, ayuda?, funcion?, ... }.
//  tipo: 'color' (vacío = el de siempre, o #rrggbb), 'texto', 'parrafo', 'enlace', 'opciones' (con `opciones`), 'rango' (un número entero que se elige con una barra: `min`, `max`, `paso`,
//        `extremos` con el nombre de cada punta y `muestra`, la miniatura que la acompaña; cómo se lee lo elegido está en lectura() de publico/rangos.js), 'interruptor', 'codigo' o 'logo' (la imagen del logo).
//  funcion: la función del plan que lo desbloquea (sin ella, lo tienen todos los planes).
//  mostrarSi: { campo: valor }: solo se muestra con ese valor en otro campo (por ejemplo, el color del pie solo si el pie es "de otro color").
//  defecto: en un color, el que se usa mientras no se elige otro (el editor lo muestra como "Automático"). paleta: 'firme' ofrece solo colores firmes (botones, franja), no los claros de fondo.
export const ELEMENTOS = {
  pagina: {
    titulo: 'Toda la página',
    ayuda: 'Los colores y la letra de toda tu tienda.',
    grupos: [
      {
        titulo: 'Colores',
        campos: [
          { clave: 'colorPrincipal', tipo: 'color', etiqueta: 'Color principal', ayuda: 'El color de tu marca: botones, links y detalles.', obligatorio: true, paleta: 'firme' },
          { clave: 'colorFondo', tipo: 'color', etiqueta: 'Fondo de la página', ayuda: 'Si no elegís uno, es blanco.', funcion: 'colores', defecto: COLORES.colorFondo.defecto },
          { clave: 'colorTexto', tipo: 'color', etiqueta: 'Color del texto', ayuda: 'Si no elegís uno, se usa el que mejor se lee sobre el fondo.', funcion: 'colores', defecto: COLORES.colorTexto.defecto, contraste: 'colorFondo' },
          { clave: 'colorTarjetas', tipo: 'color', etiqueta: 'Fondo de las tarjetas de producto', ayuda: 'Si no elegís uno, las tarjetas van sobre el fondo de la página.', funcion: 'colores', defecto: COLORES.colorTarjetas.defecto },
        ],
      },
      {
        titulo: 'Letra',
        campos: [
          { clave: 'fuente', tipo: 'opciones', etiqueta: 'Tipografía', opciones: opciones(FUENTES, (f) => ({ google: f.google, titulos: f.titulos ?? null, texto: f.texto ?? null })) },
          { clave: 'fuenteTitulos', tipo: 'texto', etiqueta: 'Otra tipografía para los títulos', ayuda: 'El nombre tal como figura en fonts.google.com, por ejemplo Lora. Vacío usa la de arriba.', funcion: 'fuentes', max: 40 },
          { clave: 'fuenteTexto', tipo: 'texto', etiqueta: 'Otra tipografía para el texto', ayuda: 'Lo mismo, para los párrafos y los precios.', funcion: 'fuentes', max: 40 },
        ],
      },
      {
        titulo: 'Forma',
        campos: [
          barra('esquinas'),
          barra('anchoPagina', { funcion: 'ancho' }),
        ],
      },
      {
        titulo: 'Avanzado',
        campos: [{ clave: 'cssPropio', tipo: 'codigo', etiqueta: 'CSS propio', ayuda: 'Solo para quien sabe: puede desarmar el diseño. Se aplica en todas las páginas de la tienda.', funcion: 'css', max: MAX_CSS_PROPIO }],
      },
    ],
  },
  franja: {
    titulo: 'Franja de anuncios',
    ayuda: 'La barra de arriba de todo, para un anuncio: envíos gratis, un descuento, una fecha...',
    grupos: [
      {
        campos: [
          { clave: 'franjaTexto', tipo: 'texto', etiqueta: 'Texto del anuncio', ayuda: 'Si lo dejás vacío, la franja no se muestra.', max: 200 },
          { clave: 'franjaEnlace', tipo: 'enlace', etiqueta: 'Link del anuncio', ayuda: 'Opcional. Una página de tu tienda (por ejemplo /categoria/ofertas) o un link que empiece con https://', max: 300 },
          { clave: 'colorFranja', tipo: 'color', etiqueta: 'Color de la franja', ayuda: 'Si no elegís uno, usa el color principal.', defecto: null, paleta: 'firme' },
        ],
      },
    ],
  },
  cabecera: {
    titulo: 'Cabecera',
    ayuda: 'Lo de arriba de tu tienda: el logo, el menú de categorías y el buscador. Siempre va arriba de todo.',
    grupos: [
      {
        campos: [
          { clave: 'logo', tipo: 'logo', etiqueta: 'Logo', ayuda: 'JPG, PNG o WEBP de hasta 5 MB. Sin logo se muestra el nombre de tu tienda.' },
          barra('logoTamano'),
          { clave: 'logoPosicion', tipo: 'opciones', etiqueta: 'Dónde va el logo', funcion: 'logo_cabecera', opciones: opciones(LOGO_POSICIONES) },
          { clave: 'cabeceraFija', tipo: 'interruptor', etiqueta: 'Cabecera fija', ayuda: 'Queda arriba mientras se baja por la página. Apagada, se va con el scroll.', funcion: 'logo_cabecera' },
          { clave: 'colorCabecera', tipo: 'color', etiqueta: 'Color de la cabecera', ayuda: 'Si no elegís uno, va del color del fondo de la página.', funcion: 'colores', defecto: COLORES.colorCabecera.defecto },
          { clave: 'menuEstilo', tipo: 'opciones', etiqueta: 'Menú de categorías', ayuda: 'Qué categorías aparecen en el menú se elige en Diseño.', opciones: opciones(ESTILOS_MENU) },
        ],
      },
    ],
  },
  pie: {
    titulo: 'Pie de página',
    ayuda: 'Lo de abajo de tu tienda: tus datos de contacto, tus redes y una nota. Siempre va abajo de todo.',
    grupos: [
      {
        titulo: 'Cómo se ve',
        campos: [
          { clave: 'pieEstilo', tipo: 'opciones', etiqueta: 'Estilo del pie', funcion: 'pie', opciones: opciones(PIE_ESTILOS) },
          { clave: 'colorPie', tipo: 'color', etiqueta: 'Color del pie', funcion: 'pie', defecto: COLORES.colorPie.defecto, mostrarSi: { pieEstilo: 'propio' } },
        ],
      },
      {
        titulo: 'Sobre tu tienda',
        campos: [
          { clave: 'descripcion', tipo: 'parrafo', etiqueta: 'Descripción', ayuda: 'Sale en el pie y cuando se comparte el link de tu tienda.', max: 300 },
          { clave: 'notaPie', tipo: 'texto', etiqueta: 'Nota al pie', ayuda: 'Condiciones de compra, aclaraciones...', max: 300 },
        ],
      },
      {
        titulo: 'Contacto',
        campos: [
          { clave: 'whatsapp', tipo: 'texto', etiqueta: 'WhatsApp', ayuda: 'Con código de país y de área, solo números (por ejemplo 5493511234567). Muestra el botón flotante.', max: 20 },
          { clave: 'emailContacto', tipo: 'texto', etiqueta: 'Email de contacto', max: 120 },
          { clave: 'direccion', tipo: 'texto', etiqueta: 'Dirección', max: 300 },
          { clave: 'direccionMapa', tipo: 'enlace', etiqueta: 'Link del mapa', ayuda: 'Opcional: agrega "Cómo llegar".', max: 300 },
          { clave: 'horarios', tipo: 'texto', etiqueta: 'Horario de atención', max: 150 },
        ],
      },
      {
        titulo: 'Redes',
        campos: [
          { clave: 'instagram', tipo: 'texto', etiqueta: 'Instagram', ayuda: 'Tu usuario (@mitienda) o el link.', max: 200 },
          { clave: 'facebook', tipo: 'texto', etiqueta: 'Facebook', max: 200 },
          { clave: 'tiktok', tipo: 'texto', etiqueta: 'TikTok', max: 200 },
        ],
      },
    ],
  },
  // Lo que se cambia cuando se elige el bloque del catálogo.
  catalogo: {
    titulo: 'Catálogo y tarjetas',
    ayuda: 'Cómo se ven y se ordenan tus productos.',
    grupos: [
      {
        titulo: 'Catálogo',
        campos: [
          { clave: 'tituloCatalogo', tipo: 'texto', etiqueta: 'Título', ayuda: 'Si lo dejás vacío dice "Todos los productos".', max: 60 },
          { clave: 'ordenCatalogo', tipo: 'opciones', etiqueta: 'Orden de los productos', ayuda: 'El que ve el visitante al entrar (después lo puede cambiar).', opciones: opciones(ORDENES) },
          { clave: 'sinStock', tipo: 'opciones', etiqueta: 'Productos sin stock', opciones: opciones(SIN_STOCK) },
          { clave: 'categoriasPortada', tipo: 'opciones', etiqueta: 'Categorías en la portada', opciones: opciones(CATEGORIAS_PORTADA) },
        ],
      },
      {
        titulo: 'Tarjetas de producto',
        campos: [
          barra('tarjetas'),
          { clave: 'tarjetaEstilo', tipo: 'opciones', etiqueta: 'Marco', funcion: 'tarjetas', opciones: opciones(TARJETA_ESTILOS) },
          barra('tarjetaFoto', { funcion: 'tarjetas' }),
          { clave: 'tarjetaTexto', tipo: 'opciones', etiqueta: 'Alineación del nombre y el precio', funcion: 'tarjetas', opciones: opciones(TARJETA_TEXTOS) },
        ],
      },
    ],
  },
  // Lo que se cambia cuando se elige el bloque de los banners (las imágenes se manejan aparte).
  banners: {
    titulo: 'Banners',
    ayuda: 'El carrusel de imágenes de bienvenida.',
    grupos: [{ campos: [{ clave: 'bannersAncho', tipo: 'opciones', etiqueta: 'Ancho de los banners', funcion: 'portada', opciones: opciones(BANNERS_ANCHOS) }] }],
  },
};

const CAMPOS = Object.entries(ELEMENTOS).flatMap(([elemento, { grupos }]) => grupos.flatMap(({ campos }) => campos.map((campo) => ({ ...campo, elemento }))));
export const CLAVES_DEL_ESTILO = CAMPOS.map((campo) => campo.clave);
export const ELEMENTO_DE_CAMPO = Object.fromEntries(CAMPOS.map((campo) => [campo.clave, campo.elemento]));
const TIPO_DE_CAMPO = Object.fromEntries(CAMPOS.map((campo) => [campo.clave, campo.tipo]));

// Tiene que haber una función de plan para cada campo que dice tenerla (y al revés: un ajuste que depende del plan tiene que decirlo acá).
for (const campo of CAMPOS) {
  if ((FUNCION_DE_AJUSTE[campo.clave] ?? undefined) !== campo.funcion) throw new Error(`Diseñar: la función del plan de "${campo.clave}" no coincide con diseno-por-plan.js`);
}

// Los valores de los ajustes tal como los maneja el editor: textos (los colores, '' si no hay), números enteros (las barras), el interruptor de la cabecera y el logo (nombre de archivo o null).
export function estiloParaElEditor(ajustes) {
  const estilo = {};
  for (const clave of CLAVES_DEL_ESTILO) {
    const valor = ajustes[clave];
    if (clave === 'cabeceraFija') estilo[clave] = valor !== false;
    else if (clave === 'logo') estilo[clave] = typeof valor === 'string' && valor ? valor : null;
    else if (TIPO_DE_CAMPO[clave] === 'rango') estilo[clave] = Number.isInteger(valor) ? valor : AJUSTES_POR_DEFECTO[clave];
    else estilo[clave] = typeof valor === 'string' ? valor : '';
  }
  return estilo;
}

// Lo que llegó del navegador, solo con los campos que existen y con el tipo que les toca (lo que no sirve se descarta: queda lo guardado).
export function limpiarEstiloEnviado(entrada) {
  const crudo = entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : {};
  const limpio = {};
  for (const clave of CLAVES_DEL_ESTILO) {
    if (!Object.hasOwn(crudo, clave)) continue;
    const valor = crudo[clave];
    if (clave === 'cabeceraFija') {
      if (typeof valor === 'boolean') limpio[clave] = valor;
    } else if (clave === 'logo') {
      if (valor === null || typeof valor === 'string') limpio[clave] = valor || null;
    } else if (TIPO_DE_CAMPO[clave] === 'rango') {
      if (Number.isInteger(valor)) limpio[clave] = valor;
    } else if (typeof valor === 'string') {
      limpio[clave] = valor;
    }
  }
  return limpio;
}

// Los campos como los mandaba el formulario de Diseño (con las casillas "usar otro color" y la cabecera fija como 1 o 0): lo que esperan validarAjustes y validarAvanzados.
function camposDeFormulario(estilo) {
  const campos = { ...estilo, cabeceraFija: estilo.cabeceraFija === false ? '0' : '1' };
  campos.franjaColorPropio = estilo.colorFranja ? '1' : '';
  for (const clave of Object.keys(COLORES)) campos[`${clave}Propio`] = estilo[clave] ? '1' : '';
  return campos;
}

// Valida el estilo que mandó el editor contra lo guardado y el plan. Devuelve { ajustes, errores, efectivos }:
//  ajustes: lo que hay que guardar (sin el logo, que se maneja aparte), solo de los campos que el plan permite.
//  errores: { campo: mensaje }.
//  efectivos: los ajustes tal como los vería la vidriera con estos cambios (para revisar los colores de los bloques contra el fondo y el color principal que van a quedar).
export function validarEstilo(enviado, actuales, funciones) {
  const campos = camposDeFormulario({ ...estiloParaElEditor(actuales), ...limpiarEstiloEnviado(enviado) });
  const { ajustes: basicos, errores: erroresBasicos } = validarAjustes(campos);
  const { ajustes: avanzados, errores: erroresAvanzados } = validarAvanzados(campos, funciones, actuales);
  const ajustes = { ...basicos, ...avanzados };
  return { ajustes, errores: { ...erroresBasicos, ...erroresAvanzados }, efectivos: aplicarFunciones({ ...actuales, ...ajustes }, funciones) };
}

// Lo que el navegador necesita saber de cada campo (sin nada interno): el esquema completo, listo para ir como JSON a la página.
export const esquemaParaElEditor = () => ELEMENTOS;

// Para los tests y para quien quiera saber qué tipo de campo es una clave.
export const tipoDeCampo = (clave) => TIPO_DE_CAMPO[clave] ?? null;
