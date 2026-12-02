// La tienda con el diseño de una maqueta web (ver diseno-activo.js): la portada se dibuja con la misma plantilla que arma el flujo de n8n
// (n8n/maqueta-armar.js), pero con los productos, los precios, las categorías y los links reales de la tienda; el resto de las páginas (catálogo,
// producto, carrito, checkout) toma sus colores, su letra y sus esquinas.
//
// Al usar una maqueta se guarda (diseno_maqueta) lo que hace falta para dibujarla: los colores y el estilo del kit de cuando se pidió, los textos
// que escribió la IA y copias propias del logo y las fotos del kit (así nada se rompe si después se borra la maqueta o cambia el kit).
// Los colores y los estilos son la misma cuenta que hace n8n: si cambiás una, cambiá la otra (hay un test que lo revisa).
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { activarDiseno, disenoPorDefecto } from './diseno-activo.js';
import { leerAjustes } from './diseno.js';
import { contraste, luminancia, textoLegibleSobre } from './diseno-por-plan.js';
import { borrarImagen, guardarImagen } from './imagenes.js';
import { FOTOS_DE_MAQUETA, datosParaUsar, inferirEstilo, limpiarTextos } from './maquetas.js';
import { leerMarca, listarArchivos } from './marca.js';

// ---------- Estilos y colores (los de n8n/maqueta-armar.js) ----------

export const ESTILOS = {
  moderno: { titulos: 'Poppins', texto: 'Inter', familias: 'family=Poppins:wght@600;700&family=Inter:wght@400;500;600', radio: 12, peso: 700, mayus: false, espaciado: '-.01em', curva: 'cubic-bezier(.22,1,.36,1)' },
  elegante: { titulos: 'Playfair Display', texto: 'Lato', familias: 'family=Playfair+Display:wght@500;700&family=Lato:wght@400;700', radio: 2, peso: 600, mayus: false, espaciado: '0', curva: 'cubic-bezier(.45,0,.15,1)' },
  calido: { titulos: 'Nunito', texto: 'Nunito', familias: 'family=Nunito:wght@400;600;800', radio: 20, peso: 800, mayus: false, espaciado: '0', curva: 'cubic-bezier(.34,1.56,.64,1)' },
  audaz: { titulos: 'Montserrat', texto: 'Inter', familias: 'family=Montserrat:wght@800;900&family=Inter:wght@400;600', radio: 6, peso: 800, mayus: true, espaciado: '-.02em', curva: 'cubic-bezier(.7,0,.2,1)' },
};

const esColor = (valor) => typeof valor === 'string' && /^#[0-9a-f]{6}$/.test(valor);
const aRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const aHex = (rgb) => `#${rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
// De `a` (t = 0) a `b` (t = 1).
const mezclar = (a, b, t) => {
  const [x, y] = [aRgb(a), aRgb(b)];
  return aHex(x.map((v, i) => v + (y[i] - v) * t));
};
// El color, oscurecido lo necesario para que se lea sobre blanco (textos y bordes de la marca).
const sobreBlanco = (hex) => {
  let c = hex;
  for (let i = 0; i < 10 && contraste(c, '#ffffff') < 4.5; i++) c = mezclar(c, '#000000', 0.15);
  return c;
};

// Los colores de la maqueta a partir de los del kit (principal, y secundario y acento si los tiene).
export function coloresDeMaqueta({ principal, secundario = '', acento = '' }) {
  const P = principal;
  const PT = textoLegibleSobre(P);
  const S = secundario || mezclar(P, '#ffffff', 0.9);
  const A = acento || P;
  const AT = textoLegibleSobre(A);
  // El botón de la portada va sobre el color principal: el de acento si se distingue de él y, si no, los colores invertidos.
  const boton = acento && contraste(A, P) >= 3 ? { fondo: A, texto: AT } : { fondo: PT, texto: P };
  const PIE = mezclar(P, '#000000', 0.78);
  const lejos = luminancia(PT) > 0.5 ? '#000000' : '#ffffff';
  const FRANJA = acento ? A : PIE;
  return { p: P, pt: PT, pc: sobreBlanco(P), s: S, st: textoLegibleSobre(S), a: A, at: AT, p2: mezclar(P, lejos, 0.22), p3: mezclar(P, lejos, 0.42), fr: FRANJA, frt: textoLegibleSobre(FRANJA), boton, pie: PIE };
}

// ---------- Lo que se guarda ----------

const ARCHIVO = /^[\w-]{1,80}\.webp$/;
const archivo = (valor) => (typeof valor === 'string' && ARCHIVO.test(valor) ? valor : null);

// Los datos guardados (JSON), con solo lo que vale; null si no sirven.
export function leerDatos(texto) {
  let crudo;
  try {
    crudo = typeof texto === 'string' ? JSON.parse(texto) : texto;
  } catch {
    return null;
  }
  if (!crudo || typeof crudo !== 'object' || !esColor(crudo.colores?.principal) || !Object.hasOwn(ESTILOS, crudo.estilo)) return null;
  return {
    estilo: crudo.estilo,
    colores: { principal: crudo.colores.principal, secundario: esColor(crudo.colores.secundario) ? crudo.colores.secundario : '', acento: esColor(crudo.colores.acento) ? crudo.colores.acento : '' },
    textos: limpiarTextos(crudo.textos),
    logo: archivo(crudo.logo),
    fotos: (Array.isArray(crudo.fotos) ? crudo.fotos : []).map(archivo).filter(Boolean).slice(0, FOTOS_DE_MAQUETA),
  };
}
const imagenesDe = (datos) => [datos?.logo, ...(datos?.fotos ?? [])].filter(Boolean);

// La maqueta que usa (o usó) la tienda: { maquetaId, usadaEn, datos } o null.
export async function leerDisenoMaqueta(db, tiendaId) {
  const fila = await db.prepare('SELECT maqueta_id AS "maquetaId", datos, usada_en AS "usadaEn" FROM diseno_maqueta WHERE tienda_id = ?').get(tiendaId);
  const datos = fila ? leerDatos(fila.datos) : null;
  return datos ? { maquetaId: fila.maquetaId, usadaEn: fila.usadaEn, datos } : null;
}

// ---------- Usar una maqueta ----------

const leerDelKit = (dirSubidas, tiendaId, nombre) => readFile(path.join(dirSubidas, String(tiendaId), path.basename(nombre)));

// Lo que se vio en la maqueta (ver datosParaUsar): el kit de cuando se pidió o, en las de antes de guardarlo, el de hoy; y su estilo (moderno, elegante...).
// Devuelve { kit: { colorPrincipal, colorSecundario, colorAcento, logo, fotos }, estilo }.
export async function kitDeLaMaqueta(db, tiendaId, maqueta) {
  let kit = maqueta.kit;
  if (!kit) {
    const [marca, archivos, { colorPrincipal }] = await Promise.all([leerMarca(db, tiendaId), listarArchivos(db, tiendaId), leerAjustes(db, tiendaId)]);
    kit = {
      colorPrincipal: marca.colorPrincipal || colorPrincipal,
      colorSecundario: marca.colorSecundario || '',
      colorAcento: marca.colorAcento || '',
      logo: archivos.find((a) => a.tipo === 'logo')?.archivo ?? null,
      fotos: archivos.filter((a) => a.tipo === 'foto').slice(0, FOTOS_DE_MAQUETA).map((a) => a.archivo),
      estilo: '',
    };
  }
  const estilo = Object.hasOwn(ESTILOS, kit.estilo) ? kit.estilo : inferirEstilo((await leerMarca(db, tiendaId)).rubro);
  return { kit: { ...kit, colorPrincipal: esColor(kit.colorPrincipal) ? kit.colorPrincipal : '#1a1a1a' }, estilo };
}

// Pasa la tienda a usar la maqueta `maquetaId` (lista y de esta tienda) como diseño. Si ya es la que usa, solo la vuelve a poner. Devuelve
// { ok: true } o { error: 'no-existe' }. Las imágenes del kit que ya no están se saltean: la maqueta se dibuja sin ellas.
export async function usarMaqueta({ db, dirSubidas, tiendaId, maquetaId }) {
  const maqueta = await datosParaUsar(db, tiendaId, maquetaId);
  if (!maqueta) return { error: 'no-existe' };
  const enUso = await leerDisenoMaqueta(db, tiendaId);
  if (enUso?.maquetaId === maquetaId) {
    await activarDiseno(db, tiendaId, 'maqueta');
    return { ok: true };
  }

  const { kit, estilo } = await kitDeLaMaqueta(db, tiendaId, maqueta);

  // Copias propias de las imágenes, antes de cambiar nada: si algo falla, se borran y la tienda queda como estaba.
  const copias = [];
  const copiar = async (nombre, perfil) => {
    let contenido;
    try {
      contenido = await leerDelKit(dirSubidas, tiendaId, nombre);
    } catch (error) {
      if (error.code === 'ENOENT') return null;
      throw error;
    }
    const copia = await guardarImagen(dirSubidas, tiendaId, contenido, { perfil });
    copias.push(copia);
    return copia;
  };
  let resultado;
  try {
    const logo = kit.logo ? await copiar(kit.logo, 'logo') : null;
    const fotos = [];
    for (const foto of kit.fotos) {
      const copia = await copiar(foto, 'foto');
      if (copia) fotos.push(copia);
    }
    const datos = {
      estilo,
      colores: { principal: kit.colorPrincipal, secundario: kit.colorSecundario, acento: kit.colorAcento },
      textos: maqueta.textos,
      logo,
      fotos,
    };
    resultado = await activarDiseno(db, tiendaId, 'maqueta', { maqueta: { id: maquetaId, datos } });
  } catch (error) {
    for (const copia of copias) await borrarImagen(dirSubidas, tiendaId, copia);
    throw error;
  }
  // Las imágenes de la maqueta que se usaba antes ya no las usa nadie.
  for (const imagen of imagenesDe(leerDatos(resultado.maquetaAnterior))) if (!copias.includes(imagen)) await borrarImagen(dirSubidas, tiendaId, imagen);
  return { ok: true };
}

// ---------- En la vidriera ----------

// Los ajustes con los que se dibuja la tienda con la maqueta en uso: los de la tienda (logo, contacto, catálogo...) y, de diseño, los de siempre más los
// de la maqueta. Así no se cuela nada del diseño manual ni del dinámico.
export function ajustesConMaqueta(ajustes, datos) {
  const colores = coloresDeMaqueta(datos.colores);
  return {
    ...ajustes,
    ...disenoPorDefecto(),
    colorPrincipal: colores.p,
    franjaTexto: datos.textos?.anuncio ?? '',
    colorFranja: colores.a,
    pieEstilo: 'propio',
    colorPie: colores.pie,
    tituloDestacados: 'Productos destacados',
    tituloCatalogo: 'Nuestros productos',
    // Las categorías van en su propia sección de la portada, como en la maqueta.
    categoriasPortada: 'ninguna',
  };
}

// Lo que la maqueta agrega al estilo de la vidriera (ver estiloDeTienda en diseno.js): sus variables (colores, letra, esquinas), su hoja de Google
// Fonts y los atributos del <body> que activan tema-maqueta.css. Todo sale de constantes o de colores ya validados: se puede imprimir tal cual.
export function estiloDeMaqueta(datos) {
  const e = ESTILOS[datos.estilo];
  const c = coloresDeMaqueta(datos.colores);
  const [r, g, b] = aRgb(c.boton.fondo);
  const variables = [
    `--fuente-titulos: '${e.titulos}', system-ui, sans-serif`,
    `--fuente-texto: '${e.texto}', system-ui, sans-serif`,
    ...['--radio-chico', '--radio', '--radio-grande', '--radio-foto', '--radio-boton'].map((nombre) => `${nombre}: ${e.radio}px`),
    `--franja: ${c.a}`,
    `--franja-texto: ${c.at}`,
    ...['p', 'pt', 'pc', 's', 'st', 'a', 'at', 'p2', 'p3', 'fr', 'frt'].map((nombre) => `--mq-${nombre}: ${c[nombre]}`),
    `--mq-boton: ${c.boton.fondo}`,
    `--mq-boton-texto: ${c.boton.texto}`,
    `--mq-bl: ${r}, ${g}, ${b}`,
    `--mq-r: ${e.radio}px`,
    `--mq-peso: ${e.peso}`,
    `--mq-espaciado: ${e.espaciado}`,
    `--mq-mayus: ${e.mayus ? 'uppercase' : 'none'}`,
    `--mq-curva: ${e.curva}`,
  ];
  return {
    variables: variables.join('; '),
    hojaDeFuente: `https://fonts.googleapis.com/css2?${e.familias}&display=swap`,
    atributos: ` data-tema="maqueta" data-estilo="${datos.estilo}"`,
  };
}

// Los textos de la portada. Sin los de la IA (la maqueta salió con textos de ejemplo), los de la tienda: su nombre y su descripción.
export function textosDeLaPortada(datos, { nombre, descripcion }) {
  const t = datos.textos ?? {};
  const valores = (t.valores ?? []).filter((v) => v.titulo || v.texto);
  return {
    eslogan: t.eslogan || nombre,
    bajada: t.bajada || descripcion,
    boton: t.boton || 'Ver productos',
    sobreTitulo: t.sobreTitulo || (descripcion ? `Sobre ${nombre}` : ''),
    sobreTexto: t.sobreTexto || descripcion,
    valores: valores.length === 3 ? valores : [],
    anuncio: t.anuncio ?? '',
  };
}
