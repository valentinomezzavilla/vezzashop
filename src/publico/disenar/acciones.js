// Las cuentas de las acciones de Diseñar, sin DOM (se prueban solas desde Node, en test/disenar-acciones.test.js): los estilos rápidos de un bloque, copiar y pegar su diseño,
// duplicarlo, saber cuándo se ve, armar una portada a partir de una plantilla y aplicar una combinación de colores sin pasar por encima de lo que el plan no incluye.
// Lo que sale de acá respeta las mismas reglas que valida el servidor (src/portada.js): colores que se leen, opciones cerradas y campos que existen. Igual, lo que vale es la
// validación del servidor al guardar.
import { CONTRASTE_MINIMO, contraste, esColor, mezclar, textoLegibleSobre, textoLegibleSobreAmbos } from './colores.js';
import { resolverColor } from './tema.js';

// La hora de Argentina (como ZONA_HORARIA en src/portada.js): las fechas de los bloques se escriben "AAAA-MM-DDTHH:MM" y son de Buenos Aires.
export const ZONA_HORARIA = '-03:00';
const FECHA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
export const instanteDe = (fecha) => (typeof fecha === 'string' && FECHA.test(fecha) ? Date.parse(`${fecha}:00${ZONA_HORARIA}`) : Number.NaN);
// "24/12 20:30" (y el año si no es el de `ahora`): para los avisos de las tarjetas.
export function fechaCorta(fecha, ahora = Date.now()) {
  const partes = FECHA.exec(fecha ?? '');
  if (!partes) return '';
  const [, anio, mes, dia, hora, minuto] = partes;
  const anioActual = new Date(ahora - 3 * 3600000).getUTCFullYear();
  return `${dia}/${mes}${Number(anio) === anioActual ? '' : `/${anio}`} ${hora}:${minuto}`;
}

// ---------- Cuándo se ve un bloque ----------

// Lo mismo que estadoDeBloque en src/portada.js: 'visible', 'oculto', 'programado', 'vencido' o 'terminado' (la cuenta regresiva sin fecha o ya cerrada).
export function estadoDeBloque(bloque, catalogo, ahora = Date.now()) {
  const p = bloque?.props ?? {};
  if (catalogo[bloque?.tipo]?.obligatorio) return 'visible';
  if (p.oculto === true) return 'oculto';
  if (p.desde && instanteDe(p.desde) > ahora) return 'programado';
  if (p.hasta && instanteDe(p.hasta) <= ahora) return 'vencido';
  if (bloque.tipo === 'cuenta' && !(instanteDe(p.fin) > ahora)) return 'terminado';
  return 'visible';
}

// Los avisos chiquitos de una tarjeta del lienzo: si está oculto, programado, vencido, en qué pantalla se ve... Cada uno { clase, texto }.
export function avisosDeBloque(bloque, catalogo, ahora = Date.now()) {
  const p = bloque.props ?? {};
  const avisos = [];
  const estado = estadoDeBloque(bloque, catalogo, ahora);
  if (estado === 'oculto') avisos.push({ clase: 'aviso-oculto', icono: 'ojo-tachado', texto: 'Oculto' });
  else if (estado === 'programado') avisos.push({ clase: 'aviso-programado', icono: 'calendario', texto: `Aparece el ${fechaCorta(p.desde, ahora)}` });
  else if (estado === 'vencido') avisos.push({ clase: 'aviso-vencido', icono: 'reloj', texto: 'Ya no se ve: venció' });
  else if (estado === 'terminado') avisos.push({ clase: 'aviso-vencido', icono: 'reloj', texto: p.fin ? 'La cuenta ya terminó' : 'Falta la fecha de cierre' });
  if (estado !== 'vencido' && p.hasta && instanteDe(p.hasta) > ahora) avisos.push({ clase: 'aviso-programado', icono: 'calendario', texto: `Hasta el ${fechaCorta(p.hasta, ahora)}` });
  if (p.mostrarEn === 'celular') avisos.push({ clase: 'aviso-pantalla', icono: 'telefono', texto: 'Solo en celular' });
  if (p.mostrarEn === 'computadora') avisos.push({ clase: 'aviso-pantalla', icono: 'pantalla', texto: 'Solo en computadora' });
  return avisos;
}

// ---------- Campos ----------

// Si un campo de un bloque se muestra con lo que tiene el bloque ahora: { campo: valor } (igual), { campo: true } (que tenga algo) o { campo: [valores] } (alguno de ellos).
export function seMuestra(campo, props) {
  if (!campo.mostrarSi) return true;
  return Object.entries(campo.mostrarSi).every(([clave, valor]) => (valor === true ? Boolean(props[clave]) : Array.isArray(valor) ? valor.includes(props[clave]) : props[clave] === valor));
}

// Los grupos del panel de un bloque, en el orden en que se muestran. El contenido va primero y sin título.
export const GRUPOS_DE_BLOQUE = [
  { clave: 'contenido', titulo: '' },
  { clave: 'estilo', titulo: 'Colores y fondo' },
  { clave: 'diseno', titulo: 'Espacio y movimiento' },
  { clave: 'visibilidad', titulo: 'Cuándo y dónde se ve' },
];
export const grupoDe = (campo) => campo.grupo ?? 'contenido';

// Las props de un bloque nuevo de ese tipo: todo vacío o en su valor por defecto (nada de texto de relleno).
export const propsNuevas = (catalogo, tipo) => Object.fromEntries(catalogo[tipo].campos.map((campo) => [campo.clave, campo.defecto ?? '']));

// ---------- Duplicar, copiar y pegar el diseño ----------

const copia = (valor) => JSON.parse(JSON.stringify(valor));

// Una copia del bloque con otro id (el resto, igual).
export const duplicarBloque = (bloque, id) => ({ id, tipo: bloque.tipo, props: copia(bloque.props) });

// El diseño de un bloque (colores, fondo, aire, forma y animación), para pegarlo en otro. Sin el contenido ni cuándo se ve.
export function copiarDiseno(bloque, catalogo) {
  const campos = catalogo[bloque.tipo]?.campos ?? [];
  return Object.fromEntries(campos.filter((c) => ['estilo', 'diseno'].includes(grupoDe(c))).map((c) => [c.clave, bloque.props[c.clave]]));
}

// Pega un diseño copiado: solo lo que el otro bloque tiene (un espacio no tiene colores, por ejemplo). Devuelve cuántas cosas cambió.
export function pegarDiseno(bloque, diseno, catalogo) {
  let cambios = 0;
  for (const campo of catalogo[bloque.tipo]?.campos ?? []) {
    if (!['estilo', 'diseno'].includes(grupoDe(campo)) || !Object.hasOwn(diseno ?? {}, campo.clave)) continue;
    if (bloque.props[campo.clave] !== diseno[campo.clave]) cambios++;
    bloque.props[campo.clave] = diseno[campo.clave];
  }
  return cambios;
}

// ---------- Colores que se leen ----------

const minimo = (letra, a, b) => Math.min(contraste(letra, a), contraste(letra, b));

// Si los colores de un bloque se leen (la misma regla que validarColoresDeBloques en src/portada.js): el texto elegido sobre su fondo (o sobre el de la página) y, en un degradé,
// sobre los dos colores.
export function coloresQueSeLeen(props, { colorPrincipal, colorFondoPagina } = {}) {
  const fondo = resolverColor(props.colorFondo, colorPrincipal);
  const fondo2 = fondo ? resolverColor(props.colorFondo2, colorPrincipal) : '';
  const base = fondo || (esColor(colorFondoPagina) ? colorFondoPagina : '#ffffff');
  const fondos = fondo2 && fondo2 !== fondo ? [base, fondo2] : [base];
  if (esColor(props.colorTexto)) return fondos.every((color) => contraste(props.colorTexto, color) >= CONTRASTE_MINIMO);
  if (fondos.length === 2) return minimo(textoLegibleSobreAmbos(fondos[0], fondos[1]), fondos[0], fondos[1]) >= CONTRASTE_MINIMO;
  return true;
}

// Los colores a mano en cada selector de color, para no tener que ir a buscar el código de un color de la marca cada vez: arriba, los de la marca (el principal de la página y los
// del kit de marca) y, abajo, los que ya se usan en la tienda (la página y los bloques). Cada uno { color: '#rrggbb', nombre }, sin repetirse (los de los bloques se nombran con su código).
const COLORES_DE_PAGINA = [
  ['colorFondo', 'Fondo de la página'],
  ['colorTexto', 'Texto de la página'],
  ['colorTarjetas', 'Tarjetas'],
  ['colorCabecera', 'Cabecera'],
  ['colorFranja', 'Franja de arriba'],
  ['colorPie', 'Pie'],
];
export function coloresDeLaMarca({ marca = {}, estilo = {}, bloques = [] } = {}, { maxUsados = 8 } = {}) {
  const vistos = new Set();
  const agregar = (lista, color, nombre) => {
    const valor = typeof color === 'string' ? color.toLowerCase() : '';
    if (!esColor(valor) || vistos.has(valor)) return;
    vistos.add(valor);
    lista.push({ color: valor, nombre });
  };
  const deLaMarca = [];
  agregar(deLaMarca, estilo.colorPrincipal || marca.colorPrincipal, 'Principal');
  agregar(deLaMarca, marca.colorSecundario, 'Secundario');
  agregar(deLaMarca, marca.colorAcento, 'Acento');
  agregar(deLaMarca, marca.colorPrincipal, 'Principal del kit');
  const usados = [];
  for (const [clave, nombre] of COLORES_DE_PAGINA) agregar(usados, estilo[clave], nombre);
  for (const bloque of bloques) for (const clave of ['colorFondo', 'colorFondo2', 'colorTexto']) agregar(usados, bloque.props?.[clave], String(bloque.props?.[clave]).toLowerCase());
  return { marca: deLaMarca, usados: usados.slice(0, maxUsados) };
}

// Dos colores que casi no se distinguen: por debajo de esta razón de contraste, el borde de un bloque que se recorta sobre el fondo de la página no se nota.
export const COLORES_PARECIDOS = 1.15;

// Lo que hace que un ajuste de diseño no se vea en la tienda aunque esté elegido (la misma regla que estiloDeBloque en src/portada.js: la forma del borde y el fondo de punta a punta
// solo existen con color de fondo, y un borde recortado sobre un fondo casi igual al de la página no se distingue). Cada uno { clave, texto, arreglo }; arreglo: 'poner-fondo' si se
// resuelve poniendo un fondo, o null.
export function avisosDeDiseno(props, { colorPrincipal, colorFondoPagina } = {}) {
  const p = props ?? {};
  const avisos = [];
  const fondo = resolverColor(p.colorFondo, colorPrincipal);
  const conForma = Boolean(p.forma) && p.forma !== 'recta';
  const completo = p.ancho === 'completo';
  if (!fondo) {
    if (conForma) avisos.push({ clave: 'forma', texto: 'El borde de abajo se dibuja sobre el color de fondo del bloque, y este no tiene.', arreglo: 'poner-fondo' });
    if (completo) avisos.push({ clave: 'ancho', texto: 'De punta a punta se nota cuando el bloque tiene color de fondo.', arreglo: 'poner-fondo' });
  } else if (conForma && esColor(colorFondoPagina) && contraste(fondo, colorFondoPagina) < COLORES_PARECIDOS) {
    avisos.push({ clave: 'forma', texto: 'El fondo de este bloque es casi igual al de tu página, por eso el borde no se nota. Probá con un color más distinto.', arreglo: null });
  }
  return avisos;
}

// Deja legibles los colores de los bloques después de un cambio grande (una plantilla, una combinación de colores, otro color de marca): un degradé que ya no se lee pasa a un
// solo color y un texto elegido que no se lee vuelve al automático. Devuelve cuántos bloques tocó.
export function arreglarColores(bloques, opciones) {
  let arreglados = 0;
  for (const bloque of bloques) {
    const p = bloque.props ?? {};
    if (coloresQueSeLeen(p, opciones)) continue;
    if (p.colorFondo2) p.colorFondo2 = '';
    if (!coloresQueSeLeen(p, opciones) && p.colorTexto) p.colorTexto = '';
    arreglados++;
  }
  return arreglados;
}

// Un segundo color para un degradé que arranca en `color`: más oscuro o más claro, el primero sobre el que un mismo texto se lea en todo el fondo. Null si no hay.
export function segundoColorDeDegrade(color) {
  if (!esColor(color)) return null;
  for (const otro of [mezclar(color, '#000000', 45), mezclar(color, '#000000', 25), mezclar(color, '#ffffff', 40), '#111111']) {
    if (otro !== color && minimo(textoLegibleSobreAmbos(color, otro), color, otro) >= CONTRASTE_MINIMO) return otro;
  }
  return null;
}

// ---------- Estilos rápidos ----------

// Los estilos de un toque para un bloque (los colores, el fondo y el ancho, ya pensados): sin fondo, un tono suave de la marca, la marca, oscuro, un degradé y un recuadro.
// Cada uno { clave, titulo, props, muestra } (muestra: cómo pintar el botón). Salen de los colores de la tienda en este momento.
export function estilosRapidos(estilo) {
  const acento = esColor(estilo.colorPrincipal) ? estilo.colorPrincipal : '#1a1a1a';
  const pagina = esColor(estilo.colorFondo) ? estilo.colorFondo : '#ffffff';
  const oscura = textoLegibleSobre(pagina) === '#ffffff';
  const suave = mezclar(acento, pagina, oscura ? 22 : 9);
  const recuadro = mezclar(textoLegibleSobre(pagina), pagina, 5);
  const oscuro = oscura ? '#fafafa' : '#111111';
  const lista = [
    { clave: 'nada', titulo: 'Sin fondo', props: { colorFondo: '', colorFondo2: '', colorTexto: '', ancho: 'contenedor', forma: 'recta' }, muestra: pagina },
    { clave: 'suave', titulo: 'Suave', props: { colorFondo: suave, colorFondo2: '', colorTexto: '', ancho: 'completo' }, muestra: suave },
    { clave: 'recuadro', titulo: 'Recuadro', props: { colorFondo: recuadro, colorFondo2: '', colorTexto: '', ancho: 'contenedor', forma: 'recta' }, muestra: recuadro },
    { clave: 'marca', titulo: 'Tu marca', props: { colorFondo: 'marca', colorFondo2: '', colorTexto: '', ancho: 'completo' }, muestra: acento },
    { clave: 'contraste', titulo: oscura ? 'Claro' : 'Oscuro', props: { colorFondo: oscuro, colorFondo2: '', colorTexto: '', ancho: 'completo' }, muestra: oscuro },
  ];
  const otro = segundoColorDeDegrade(acento);
  if (otro) lista.push({ clave: 'degrade', titulo: 'Degradé', props: { colorFondo: 'marca', colorFondo2: otro, colorTexto: '', ancho: 'completo' }, muestra: `linear-gradient(135deg, ${acento}, ${otro})` });
  return lista;
}

// El estilo rápido que tiene puesto un bloque ahora (para marcarlo), o ''.
export function estiloRapidoActual(props, estilo) {
  const elegido = estilosRapidos(estilo).find((e) => Object.entries(e.props).every(([clave, valor]) => clave === 'forma' || (props[clave] ?? '') === valor));
  return elegido?.clave ?? '';
}

// ---------- Recetas, plantillas y combinaciones de colores ----------

// Un bloque nuevo a partir de una receta (un bloque ya diseñado: "Llamado a la acción", "Promo con cuenta regresiva"...). Si su degradé no se lee con el color de esta tienda, va de un solo color.
export function bloqueDeReceta(receta, catalogo, id, opcionesDeColor) {
  const bloque = { id, tipo: receta.tipo, props: { ...propsNuevas(catalogo, receta.tipo), ...copia(receta.props) } };
  arreglarColores([bloque], opcionesDeColor);
  return bloque;
}

// Lo que se conserva de un bloque al cambiar de plantilla: lo que escribió o subió la tienda (textos, fotos, links, video, categoría, fechas). El diseño lo pone la plantilla.
const TIPOS_DE_CONTENIDO = new Set(['texto', 'parrafo', 'enlace', 'imagen', 'video', 'categoria', 'fecha']);

// La portada de una plantilla, con lo que ya había: cada bloque de la plantilla toma el contenido del bloque del mismo tipo que tenía la tienda (el primero con el primero...).
// Devuelve { bloques, quitados } (quitados: los títulos de los bloques con contenido que la plantilla no tiene, para avisar).
export function portadaDePlantilla(plantilla, actuales, catalogo, crearId) {
  const usados = new Map();
  const bloques = plantilla.bloques
    .filter((b) => catalogo[b.tipo])
    .map(({ tipo, props }) => {
      const n = usados.get(tipo) ?? 0;
      usados.set(tipo, n + 1);
      const previo = actuales.filter((b) => b.tipo === tipo)[n];
      const contenido = previo
        ? Object.fromEntries(catalogo[tipo].campos.filter((c) => TIPOS_DE_CONTENIDO.has(c.tipo) && previo.props[c.clave]).map((c) => [c.clave, previo.props[c.clave]]))
        : {};
      return { id: crearId(), tipo, props: { ...propsNuevas(catalogo, tipo), ...copia(props ?? {}), ...contenido } };
    });
  if (!bloques.some((b) => catalogo[b.tipo].obligatorio)) bloques.push(...Object.entries(catalogo).filter(([, d]) => d.obligatorio).map(([tipo]) => ({ id: crearId(), tipo, props: propsNuevas(catalogo, tipo) })));
  // Lo que se pierde: los bloques que tenían algo escrito y que la plantilla no usa.
  const quitados = [];
  const conteo = new Map();
  for (const b of actuales) {
    const n = conteo.get(b.tipo) ?? 0;
    conteo.set(b.tipo, n + 1);
    if (n < (usados.get(b.tipo) ?? 0) || catalogo[b.tipo]?.obligatorio) continue;
    const tieneAlgo = (catalogo[b.tipo]?.campos ?? []).some((c) => TIPOS_DE_CONTENIDO.has(c.tipo) && b.props[c.clave]);
    if (tieneAlgo || b.tipo === 'banners') quitados.push(catalogo[b.tipo]?.titulo ?? b.tipo);
  }
  return { bloques, quitados };
}

// Los campos de los ajustes de la tienda por su clave (de todas las partes del esquema).
export const camposDelEsquema = (esquema) => new Map(Object.values(esquema).flatMap((elemento) => elemento.grupos.flatMap((g) => g.campos.map((c) => [c.clave, c]))));

// Aplica cambios a los ajustes de la tienda respetando el plan: solo los campos que existen y que el plan incluye. Devuelve las funciones que dejaron algo afuera
// (lo que ya estaba igual no cuenta: no hay nada que avisar).
export function aplicarAjustes(estilo, cambios, esquema, puede) {
  const campos = camposDelEsquema(esquema);
  const faltan = new Set();
  for (const [clave, valor] of Object.entries(cambios)) {
    const campo = campos.get(clave);
    if (!campo || (estilo[clave] ?? '') === (valor ?? '')) continue;
    if (campo.funcion && !puede[campo.funcion]) {
      faltan.add(campo.funcion);
      continue;
    }
    estilo[clave] = valor;
  }
  return [...faltan];
}

// Las claves de una combinación de colores (las mismas que CLAVES_DE_PALETA en src/plantillas-diseno.js).
export const CLAVES_DE_PALETA = ['colorPrincipal', 'colorFondo', 'colorTexto', 'colorTarjetas', 'colorCabecera', 'colorFranja', 'pieEstilo', 'colorPie'];
export const cambiosDePaleta = (paleta) => Object.fromEntries(CLAVES_DE_PALETA.map((clave) => [clave, paleta[clave] ?? '']));

// La combinación de colores que tiene puesta la tienda ahora, o ''.
export function paletaActual(estilo, paletas) {
  return Object.entries(paletas).find(([, paleta]) => CLAVES_DE_PALETA.every((clave) => (estilo[clave] ?? '') === (paleta[clave] ?? '')))?.[0] ?? '';
}

// ---------- Deshacer y rehacer ----------

// La historia de cambios: antes de cada cambio se guarda cómo estaba todo (una foto en texto). Los cambios seguidos de un mismo campo (escribir letra por letra, arrastrar un
// selector de color) cuentan como uno solo si llegan con menos de `agrupar` milisegundos entre sí.
export function crearHistorial({ limite = 100, agrupar = 1200, ahora = () => Date.now() } = {}) {
  const atras = [];
  const adelante = [];
  let ultimo = null;
  return {
    antes(foto, clave = null) {
      const momento = ahora();
      if (clave && ultimo?.clave === clave && momento - ultimo.momento < agrupar) {
        ultimo.momento = momento;
        return;
      }
      if (atras.at(-1) !== foto) atras.push(foto);
      if (atras.length > limite) atras.shift();
      adelante.length = 0;
      ultimo = clave ? { clave, momento } : null;
    },
    deshacer(actual) {
      ultimo = null;
      while (atras.length && atras.at(-1) === actual) atras.pop();
      if (!atras.length) return null;
      adelante.push(actual);
      return atras.pop();
    },
    rehacer(actual) {
      ultimo = null;
      if (!adelante.length) return null;
      atras.push(actual);
      return adelante.pop();
    },
    get puedeDeshacer() {
      return atras.length > 0;
    },
    get puedeRehacer() {
      return adelante.length > 0;
    },
  };
}

// ---------- Video ----------

// La foto de un video de YouTube (para el boceto del bloque), o null.
export function miniaturaDeVideo(link) {
  if (proveedorDeVideo(link) !== 'YouTube') return null;
  const url = new URL(String(link).trim());
  const partes = url.pathname.split('/').filter(Boolean);
  const id = url.hostname.endsWith('youtu.be') ? partes[0] : partes[0] === 'watch' ? url.searchParams.get('v') : partes[1];
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

// Si un link es de un video que la tienda puede mostrar (YouTube o Vimeo): la misma regla que datosDeVideo en src/portada.js, solo para avisar en el momento.
export function proveedorDeVideo(link) {
  let url;
  try {
    url = new URL(String(link ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const partes = url.pathname.split('/').filter(Boolean);
  let youtube = null;
  if (host === 'youtu.be') youtube = partes[0];
  else if (['youtube.com', 'youtube-nocookie.com', 'music.youtube.com'].includes(host)) {
    if (partes[0] === 'watch') youtube = url.searchParams.get('v');
    else if (['embed', 'shorts', 'live', 'v'].includes(partes[0])) youtube = partes[1];
  }
  if (youtube !== null) return /^[A-Za-z0-9_-]{11}$/.test(youtube ?? '') ? 'YouTube' : null;
  if (host === 'vimeo.com' || host === 'player.vimeo.com') return partes.some((parte) => /^\d{5,12}$/.test(parte)) ? 'Vimeo' : null;
  return null;
}
