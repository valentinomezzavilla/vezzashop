// "Ajustar diseño de maqueta": una maqueta lista pasa a ser el punto de partida del diseño dinámico (el editor Diseñar), para cambiarla con las mismas
// herramientas que la portada: mover, agregar y quitar bloques, cambiar sus textos y sus fotos, los colores, la letra, la cabecera, el pie...
//
//  - La maqueta se traduce a lo que entiende Diseñar: la portada (foto, eslogan y botón), la franja que corre, las categorías, los destacados, el catálogo, los tres puntos fuertes, el "sobre",
//    la galería y el cierre como bloques; sus colores, su letra y sus esquinas como los ajustes de diseño más parecidos (y los exactos, si el plan los incluye).
//  - La tienda pasa a usar el diseño dinámico (ver diseno-activo.js) y la traducción se guarda como cualquier guardado de Diseñar: lo que tenía el diseño
//    dinámico queda como "versión anterior", así que se puede volver con "Volver a la versión anterior".
//  - Las fotos (y el logo, si la tienda no tiene) se copian como imágenes de Diseñar (portada_imagenes): son de la portada y se borran solas cuando ya
//    nadie las usa. Todo lo de la maqueta tiene su bloque en Diseñar. Si la maqueta no tiene foto de portada, la decoración de su lado de la imagen
//    (los óvalos y el aro) pasa como una imagen (ver decoracion-maqueta.js), que se cambia por una foto cuando se quiera.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { activarDiseno } from './diseno-activo.js';
import { leerAjustes } from './diseno.js';
import { validarEstilo } from './diseno-editor.js';
import { ErrorDeImagen } from './imagenes.js';
import { decoracionDeLaPortada } from './decoracion-maqueta.js';
import { datosParaUsar } from './maquetas.js';
import { normalizarBloques } from './portada.js';
import { guardarDiseno, subirImagenDelEditor } from './portada-editor.js';
import { ESTILOS, coloresDeMaqueta, kitDeLaMaqueta, leerDisenoMaqueta, textosDeLaPortada } from './tema-maqueta.js';
import { buscarTienda } from './tiendas.js';

// El estilo de la maqueta en las opciones de Diseñar: la tipografía y las esquinas más parecidas (las exactas van en fuenteTitulos y fuenteTexto, si el plan
// incluye "Tipografías a elección").
export const EQUIVALENCIAS = {
  moderno: { fuente: 'moderna', esquinas: 'suaves' },
  elegante: { fuente: 'elegante', esquinas: 'rectas' },
  calido: { fuente: 'suave', esquinas: 'redondeadas' },
  audaz: { fuente: 'geometrica', esquinas: 'suaves' },
};

// Hasta dónde lleva el botón de la portada y del cierre: al catálogo de la misma página (ver vistas/tienda/catalogo.ejs).
const AL_CATALOGO = '/#catalogo';

// El estilo de Diseñar que corresponde a la maqueta (antes de validarlo contra el plan).
export function estiloDeLaMaqueta({ estilo, colores, textos }) {
  const e = ESTILOS[estilo];
  const c = coloresDeMaqueta(colores);
  return {
    colorPrincipal: c.p,
    franjaTexto: textos.anuncio ?? '',
    colorFranja: c.a === c.p ? '' : c.a,
    ...EQUIVALENCIAS[estilo],
    fuenteTitulos: e.titulos,
    fuenteTexto: e.texto,
    pieEstilo: 'propio',
    colorPie: c.pie,
    tituloDestacados: 'Productos destacados',
    tituloCatalogo: 'Nuestros productos',
    categoriasPortada: 'pocas',
  };
}

// Los bloques de la portada que corresponden a la maqueta, en su orden. `fotos`: los archivos ya copiados (la de la portada y la del "sobre").
export function bloquesDeLaMaqueta({ colores, textos, nombre = '' }, { fotos = [] } = {}) {
  const c = coloresDeMaqueta(colores);
  // Las dos primeras fotos son la de la portada y la del "sobre"; el resto, la galería ("En imágenes").
  const [fotoPortada, fotoSobre, ...fotosGaleria] = fotos;
  const conBoton = (texto) => (texto ? { botonTexto: texto, botonEnlace: AL_CATALOGO } : {});
  const bloques = [];
  // La portada: con foto, imagen y texto; sin foto, solo el texto. Va sobre el color de la marca, de punta a punta, como en la maqueta.
  const portada = { titulo: textos.eslogan, texto: textos.bajada, ...conBoton(textos.boton), colorFondo: 'marca', ancho: 'completo' };
  bloques.push(fotoPortada ? { id: 'portada', tipo: 'imagen_texto', props: { ...portada, imagen: fotoPortada, lado: 'derecha' } } : { id: 'portada', tipo: 'texto', props: portada });
  // La franja que corre (la cinta de palabras de la maqueta): el anuncio, los puntos fuertes y el nombre de la tienda, sobre el color de la franja de la maqueta.
  const frases = [textos.anuncio, ...textos.valores.map((v) => v.titulo), nombre].filter(Boolean).slice(0, 5);
  if (frases.length) bloques.push({ id: 'cinta', tipo: 'cinta', props: { ...Object.fromEntries(frases.map((f, i) => [`frase${i + 1}`, f])), colorFondo: c.fr, ancho: 'completo' } });
  // Las categorías de la tienda, como en la maqueta (sin categorías, el bloque no se ve).
  bloques.push({ id: 'categorias', tipo: 'categorias', props: { titulo: 'Categorías' } });
  bloques.push({ id: 'destacados', tipo: 'destacados', props: { titulo: 'Productos destacados' } });
  bloques.push({ id: 'catalogo', tipo: 'catalogo', props: {} });
  if (textos.valores.length === 3) {
    const puntos = Object.fromEntries(textos.valores.flatMap((v, i) => [[`titulo${i + 1}`, v.titulo], [`texto${i + 1}`, v.texto]]));
    bloques.push({ id: 'valores', tipo: 'valores', props: { ...puntos, colorFondo: c.s, ancho: 'completo' } });
  }
  if (textos.sobreTitulo || textos.sobreTexto) {
    const sobre = { titulo: textos.sobreTitulo, texto: textos.sobreTexto };
    bloques.push(fotoSobre ? { id: 'sobre', tipo: 'imagen_texto', props: { ...sobre, imagen: fotoSobre, lado: 'izquierda' } } : { id: 'sobre', tipo: 'texto', props: sobre });
  }
  const imagenesGaleria = fotosGaleria.filter(Boolean).slice(0, 6);
  if (imagenesGaleria.length) bloques.push({ id: 'galeria', tipo: 'galeria', props: { titulo: 'En imágenes', disposicion: imagenesGaleria.length === 3 || imagenesGaleria.length === 6 ? 'mosaico' : 'grilla', ...Object.fromEntries(imagenesGaleria.map((f, i) => [`imagen${i + 1}`, f])) } });
  if (textos.cierre) {
    bloques.push({ id: 'cierre', tipo: 'texto', props: { titulo: textos.cierre, alineacion: 'centro', ...conBoton(textos.boton), colorFondo: 'marca', ancho: 'completo' } });
  }
  // Limpios y recortados como cualquier portada (los textos de la maqueta ya entran en los largos de cada campo).
  return normalizarBloques(bloques).bloques;
}

// Pasa la tienda al diseño dinámico con la maqueta `maquetaId` (lista y de esta tienda) como punto de partida. `funciones`: las del plan (lo que no
// incluye, como el color del pie o las tipografías exactas, se deja como estaba). Devuelve { ok: true } o { error: 'no-existe' }.
export async function ajustarMaqueta({ db, dirSubidas, tiendaId, maquetaId, funciones }) {
  const maqueta = await datosParaUsar(db, tiendaId, maquetaId);
  if (!maqueta) return { error: 'no-existe' };

  // De dónde sale: si es la maqueta que la tienda usa, lo que se guardó al usarla (con sus propias copias de las imágenes); si no, el kit de cuando se pidió.
  const enUso = await leerDisenoMaqueta(db, tiendaId);
  let base;
  if (enUso?.maquetaId === maquetaId) {
    base = enUso.datos;
  } else {
    const { kit, estilo } = await kitDeLaMaqueta(db, tiendaId, maqueta);
    base = { estilo, colores: { principal: kit.colorPrincipal, secundario: kit.colorSecundario, acento: kit.colorAcento }, textos: maqueta.textos, logo: kit.logo, fotos: kit.fotos };
  }
  const [tienda, actuales] = await Promise.all([buscarTienda(db, tiendaId), leerAjustes(db, tiendaId)]);
  const textos = textosDeLaPortada(base, { nombre: tienda.nombre, descripcion: actuales.descripcion ?? '' });
  const textosMaqueta = { ...textos, cierre: base.textos?.cierre ?? '' };

  // Las imágenes, copiadas como de Diseñar. Una que ya no está (o no se puede leer, o ya hay demasiadas) se saltea: el bloque va sin ella.
  const copiar = async (nombre, perfil) => {
    if (!nombre) return null;
    try {
      const contenido = await readFile(path.join(dirSubidas, String(tiendaId), path.basename(nombre)));
      const resultado = await subirImagenDelEditor({ db, dirSubidas, tiendaId, buffer: contenido, perfil });
      return resultado.archivo ?? null;
    } catch (error) {
      if (error.code === 'ENOENT' || error instanceof ErrorDeImagen) return null;
      throw error;
    }
  };
  // Por lugar: [la de la portada, la del "sobre"]. Si una no está, su lugar queda vacío (no se corre la otra).
  const fotos = [];
  for (const foto of base.fotos.slice(0, 8)) fotos.push(await copiar(foto, 'foto'));
  // Una maqueta sin foto de portada tiene del lado de la imagen una decoración (los óvalos y el aro): se guarda como imagen para que el bloque de la portada la lleve.
  if (!fotos[0]) {
    const decoracion = await subirImagenDelEditor({ db, dirSubidas, tiendaId, buffer: await decoracionDeLaPortada(base.colores), perfil: 'foto' });
    fotos[0] = decoracion.archivo ?? null;
  }
  const logo = actuales.logo ? null : await copiar(base.logo, 'logo');

  const bloques = bloquesDeLaMaqueta({ colores: base.colores, textos: textosMaqueta, nombre: tienda.nombre }, { fotos });
  await activarDiseno(db, tiendaId, 'dinamico');
  // Se valida como un guardado de Diseñar, contra lo que quedó al pasar al dinámico. Lo que no pasa (un texto de más, un color que no se lee) queda como estaba.
  const enDinamico = await leerAjustes(db, tiendaId);
  const pedido = estiloDeLaMaqueta({ estilo: base.estilo, colores: base.colores, textos });
  let { ajustes, errores } = validarEstilo(pedido, enDinamico, funciones);
  if (Object.keys(errores).length > 0) {
    const sinErrores = Object.fromEntries(Object.entries(pedido).filter(([clave]) => !Object.hasOwn(errores, clave)));
    ({ ajustes } = validarEstilo(sinErrores, enDinamico, funciones));
  }
  if (logo) ajustes.logo = logo;
  await guardarDiseno({ db, dirSubidas, tiendaId, bloques, ajustes });
  return { ok: true };
}
