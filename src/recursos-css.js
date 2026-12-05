// Archivos que una tienda sube para usarlos desde su CSS propio: imágenes (fondos, texturas, íconos) y tipografías (@font-face).
//
// Se guardan en <dirSubidas>/<tiendaId>/recursos/<nombre>-<6 letras o números>.<extensión> y se sirven en
// /subidas/<tiendaId>/recursos/<archivo>, una ruta que el CSS propio ya puede usar (empieza con "/", ver validarCssPropio).
// No hay tabla: la lista es la carpeta, y el nombre que el cliente le puso al archivo queda dentro del nombre guardado.
//
// El tipo se decide por el contenido, nunca por el nombre ni por lo que diga el navegador:
//   imagen   JPG, PNG o WEBP: se convierte a WebP (sin metadatos, enderezada, de hasta 1600 px), igual que las demás subidas.
//   tipografía  WOFF2, WOFF, TTF u OTF: se guarda tal cual, pero solo si empieza con la firma de ese formato.
// No se aceptan SVG (pueden traer scripts), ni CSS, ni HTML, ni nada que no sea una de estas cosas.
import { randomBytes } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { convertirAWebp, ErrorDeImagen, tipoDeImagen, TAMANO_MAXIMO_IMAGEN } from './imagenes.js';

export const MAX_RECURSOS = 20;
export const TAMANO_MAXIMO_FUENTE = 2 * 1024 * 1024;
export const TAMANO_MAXIMO_RECURSO = Math.max(TAMANO_MAXIMO_IMAGEN, TAMANO_MAXIMO_FUENTE);

export class ErrorDeRecurso extends Error {}

const FORMATOS_DE_FUENTE = {
  woff2: 'woff2',
  woff: 'woff',
  ttf: 'truetype',
  otf: 'opentype',
};

// Los cuatro formatos de tipografía se reconocen por sus primeros bytes.
export function tipoDeFuente(buffer) {
  if (buffer.length < 12) return null;
  const cabecera = buffer.toString('latin1', 0, 4);
  if (cabecera === 'wOF2') return 'woff2';
  if (cabecera === 'wOFF') return 'woff';
  if (cabecera === 'OTTO') return 'otf';
  if (cabecera === '\u0000\u0001\u0000\u0000' || cabecera === 'true') return 'ttf';
  return null;
}

// "Mi Logo (final).PNG" -> "mi-logo-final": sin tildes, sin espacios, sin signos y de hasta 40 letras.
export function nombreLegible(original) {
  const base = path.basename(String(original ?? '')).replace(/\.[^.]*$/, '');
  const limpio = base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return limpio || 'archivo';
}

const NOMBRE_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z0-9]{6}\.(?:webp|woff2|woff|ttf|otf)$/;
export const esNombreDeRecurso = (valor) => typeof valor === 'string' && NOMBRE_VALIDO.test(valor);

export const carpetaDeRecursos = (dirSubidas, tiendaId) => path.join(dirSubidas, String(tiendaId), 'recursos');
export const urlDeRecurso = (tiendaId, archivo) => `/subidas/${tiendaId}/recursos/${archivo}`;

// Lo que el CSS necesita para usar el archivo, listo para copiar.
export function ejemploDeUso(tiendaId, archivo) {
  const url = urlDeRecurso(tiendaId, archivo);
  const extension = path.extname(archivo).slice(1);
  if (extension === 'webp') return `background-image: url(${url});`;
  const familia = archivo.replace(/-[a-z0-9]{6}\.[a-z0-9]+$/, '').replaceAll('-', ' ');
  return `@font-face {\n  font-family: "${familia}";\n  src: url(${url}) format("${FORMATOS_DE_FUENTE[extension]}");\n  font-display: swap;\n}`;
}

// Los archivos de la tienda, el más nuevo primero. Sin carpeta (la tienda nunca subió nada), lista vacía.
export async function listarRecursos(dirSubidas, tiendaId) {
  const carpeta = carpetaDeRecursos(dirSubidas, tiendaId);
  let nombres;
  try {
    nombres = await readdir(carpeta);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const recursos = [];
  for (const archivo of nombres.filter(esNombreDeRecurso)) {
    const { size, mtimeMs } = await stat(path.join(carpeta, archivo));
    const extension = path.extname(archivo).slice(1);
    recursos.push({
      archivo,
      nombre: archivo.replace(/-[a-z0-9]{6}\.[a-z0-9]+$/, '').replaceAll('-', ' '),
      tipo: extension === 'webp' ? 'imagen' : 'fuente',
      extension,
      url: urlDeRecurso(tiendaId, archivo),
      bytes: size,
      ejemplo: ejemploDeUso(tiendaId, archivo),
      mtimeMs,
    });
  }
  return recursos.sort((a, b) => b.mtimeMs - a.mtimeMs || a.archivo.localeCompare(b.archivo));
}

// Guarda un archivo subido y devuelve cómo quedó. Tira ErrorDeRecurso con un mensaje para el cliente si no se puede.
export async function guardarRecurso(dirSubidas, tiendaId, { buffer, nombreOriginal }) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) throw new ErrorDeRecurso('El archivo está vacío.');
  const carpeta = carpetaDeRecursos(dirSubidas, tiendaId);
  if ((await listarRecursos(dirSubidas, tiendaId)).length >= MAX_RECURSOS) {
    throw new ErrorDeRecurso(`Llegaste al máximo de ${MAX_RECURSOS} archivos. Borrá alguno que ya no uses.`);
  }

  let extension;
  let contenido;
  if (tipoDeImagen(buffer)) {
    if (buffer.length > TAMANO_MAXIMO_IMAGEN) throw new ErrorDeRecurso(`La imagen pesa más de ${TAMANO_MAXIMO_IMAGEN / 1024 / 1024} MB. Achicala y probá de nuevo.`);
    try {
      contenido = await convertirAWebp(buffer, { ancho: 1600, calidad: 82 });
    } catch (error) {
      if (error instanceof ErrorDeImagen) throw new ErrorDeRecurso(error.message);
      throw error;
    }
    extension = 'webp';
  } else {
    const fuente = tipoDeFuente(buffer);
    if (!fuente) throw new ErrorDeRecurso('Solo se pueden subir imágenes (JPG, PNG o WEBP) y tipografías (WOFF2, WOFF, TTF u OTF).');
    if (buffer.length > TAMANO_MAXIMO_FUENTE) throw new ErrorDeRecurso(`La tipografía pesa más de ${TAMANO_MAXIMO_FUENTE / 1024 / 1024} MB.`);
    contenido = buffer;
    extension = fuente;
  }

  const archivo = `${nombreLegible(nombreOriginal)}-${randomBytes(4).toString('hex').slice(0, 6)}.${extension}`;
  await mkdir(carpeta, { recursive: true });
  await writeFile(path.join(carpeta, archivo), contenido);
  const [recurso] = (await listarRecursos(dirSubidas, tiendaId)).filter((r) => r.archivo === archivo);
  return recurso;
}

// Borra un archivo. Devuelve false si no existía o si el nombre no es uno de los que se guardan (nunca sale de la carpeta).
export async function borrarRecurso(dirSubidas, tiendaId, archivo) {
  if (!esNombreDeRecurso(archivo)) return false;
  const ruta = path.join(carpetaDeRecursos(dirSubidas, tiendaId), archivo);
  try {
    await stat(ruta);
  } catch {
    return false;
  }
  await rm(ruta, { force: true });
  return true;
}
