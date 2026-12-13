// Fotos en lote: el cliente sube muchas fotos juntas, cada una queda como borrador y, a medida que le completa los datos
// (nombre, ID, precio, stock), se convierte en un producto y se publica. Mientras tanto no aparece en la tienda.
import path from 'node:path';
import { enTransaccion } from './db.js';
import { agregarFoto, guardarProducto, validarProducto } from './productos.js';
import { borrarImagen, guardarImagen, huellaDe, ErrorDeImagen } from './imagenes.js';

// Cuántas fotos pueden esperar a la vez, para que la pantalla siga siendo manejable.
export const MAX_BORRADORES = 300;
// Cuántas fotos entran en un mismo envío (las demás las manda el navegador en otro envío).
export const MAX_POR_ENVIO = 20;

// "remera-azul_01.JPG" -> "Remera azul 01": una sugerencia de nombre para que el cliente la corrija.
export function nombreDesdeArchivo(archivo) {
  const base = path.basename(String(archivo ?? '')).replace(/\.[^.]+$/, '');
  const texto = base.replace(/[-_.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
  return texto ? texto[0].toUpperCase() + texto.slice(1) : '';
}

// "Remera azul 01" -> "REMERA-AZUL-01": una sugerencia de ID (el mismo criterio que usa el formulario del producto).
export function idDesdeNombre(nombre) {
  return String(nombre ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export async function contarBorradores(db, tiendaId) {
  return (await db.prepare('SELECT count(*) AS n FROM fotos_en_lote WHERE tienda_id = ?').get(tiendaId)).n;
}

export function listarBorradores(db, tiendaId) {
  return db
    .prepare('SELECT id, archivo, nombre_archivo AS "nombreArchivo" FROM fotos_en_lote WHERE tienda_id = ? ORDER BY id')
    .all(tiendaId);
}

export function leerBorrador(db, tiendaId, id) {
  return db
    .prepare('SELECT id, archivo, huella, nombre_archivo AS "nombreArchivo" FROM fotos_en_lote WHERE id = ? AND tienda_id = ?')
    .get(id, tiendaId);
}

// Guarda las fotos como borradores. Las que ya están esperando (mismo contenido) se saltean.
// Si alguna no es una imagen, no se guarda ninguna. Devuelve { agregadas, repetidas, sinLugar }.
export async function agregarBorradores(db, dirSubidas, tiendaId, archivos) {
  const esperando = await contarBorradores(db, tiendaId);
  const yaEstan = new Set(
    (await db.prepare('SELECT huella FROM fotos_en_lote WHERE tienda_id = ? AND huella IS NOT NULL').all(tiendaId)).map((f) => f.huella),
  );
  const nuevas = [];
  let repetidas = 0;
  let sinLugar = 0;
  for (const archivo of archivos) {
    const huella = huellaDe(archivo.buffer);
    if (yaEstan.has(huella)) {
      repetidas++;
      continue;
    }
    if (esperando + nuevas.length >= MAX_BORRADORES) {
      sinLugar++;
      continue;
    }
    yaEstan.add(huella);
    nuevas.push({ archivo, huella });
  }

  const guardadas = [];
  try {
    for (const { archivo, huella } of nuevas) {
      guardadas.push({ nombre: await guardarImagen(dirSubidas, tiendaId, archivo.buffer), huella, original: archivo.originalname });
    }
  } catch (error) {
    for (const { nombre } of guardadas) await borrarImagen(dirSubidas, tiendaId, nombre);
    throw error;
  }
  const insertar = db.prepare('INSERT INTO fotos_en_lote (tienda_id, archivo, huella, nombre_archivo) VALUES (?, ?, ?, ?)');
  for (const { nombre, huella, original } of guardadas) {
    await insertar.run(tiendaId, nombre, huella, String(original ?? '').slice(0, 200));
  }
  return { agregadas: guardadas.length, repetidas, sinLugar };
}

// Borra el borrador y su archivo. Devuelve false si no es de la tienda.
export async function descartarBorrador(db, dirSubidas, tiendaId, id) {
  const borrador = await db.prepare('DELETE FROM fotos_en_lote WHERE id = ? AND tienda_id = ? RETURNING archivo').get(id, tiendaId);
  if (!borrador) return false;
  await borrarImagen(dirSubidas, tiendaId, borrador.archivo);
  return true;
}

// Lo que se muestra en la fila de un borrador: sugerencias a partir del nombre del archivo, o lo que se mandó si hubo errores.
export function filaDesdeBorrador(borrador) {
  const nombre = nombreDesdeArchivo(borrador.nombreArchivo);
  return { nombre, idProducto: idDesdeNombre(nombre), precio: '', stock: '1', categorias: [] };
}

// Convierte el borrador en un producto de una sola variante, con la foto, y lo deja visible u oculto.
// Devuelve { errores } si falta algo (no se guarda nada) o { productoId }.
export async function publicarBorrador(db, tiendaId, borrador, campos, { visible }) {
  const { datos, errores } = await validarProducto(db, tiendaId, null, {
    nombre: campos.nombre,
    idProducto: campos.idProducto,
    precio: campos.precio,
    precioPromocional: '',
    stock: campos.stock,
    categorias: campos.categorias,
    visible: visible ? '1' : '',
  });
  if (Object.keys(errores).length > 0) return { errores };
  const productoId = await guardarProducto(db, tiendaId, null, datos);
  await enTransaccion(db, async (tx) => {
    await agregarFoto(tx, tiendaId, productoId, borrador.archivo, borrador.huella);
    await tx.prepare('DELETE FROM fotos_en_lote WHERE id = ?').run(borrador.id);
  });
  return { productoId };
}

export { ErrorDeImagen };
