// Guardar la portada que arma el cliente en Diseñar (ver portada.js y rutas/admin-disenar.js): la lista de bloques, la versión anterior para volver
// atrás y las imágenes que sube para sus bloques.
//
//  - Guardar es una sola operación, con la tienda bloqueada: lo que había pasa a portada_anterior (una versión por tienda) y la lista nueva queda en
//    los ajustes. "Volver a la versión anterior" intercambia las dos, así que se puede ir y volver.
//  - Las imágenes se suben una a una apenas se eligen (antes de guardar la portada), y quedan anotadas en portada_imagenes. Las que ya no usa ni la
//    portada actual ni la anterior se borran, pero solo pasada una hora de subidas: una imagen recién subida todavía puede estar esperando que se guarde.
import { enTransaccion } from './db.js';
import { actualizarAjustes, leerAjustes } from './diseno.js';
import { borrarImagen, guardarImagen } from './imagenes.js';
import { bloquesDeAjustes, imagenesDeBloques, leerBloques, mismaPortada } from './portada.js';

export const MAX_IMAGENES = 30;
export const MINUTOS_DE_GRACIA = 60;

// Las fechas de la base son texto UTC "2026-11-12 01:03:25".
const comoTexto = (fecha) => fecha.toISOString().slice(0, 19).replace('T', ' ');

// La portada actual (la que ve la vidriera, ya con el orden de antes si nunca se guardó), la versión anterior (o null) y cuándo se guardó.
export async function leerPortada(db, tiendaId) {
  const [ajustes, fila] = await Promise.all([
    leerAjustes(db, tiendaId),
    db.prepare('SELECT bloques, guardada_en AS "guardadaEn" FROM portada_anterior WHERE tienda_id = ?').get(tiendaId),
  ]);
  return { bloques: bloquesDeAjustes(ajustes), anterior: fila ? leerBloques(fila.bloques) : null, guardadaEn: fila?.guardadaEn ?? null };
}

// Guarda la lista de bloques (ya limpia: normalizarBloques). Devuelve { cambio: false } si es la misma que ya había.
export async function guardarPortada({ db, dirSubidas, tiendaId, bloques }) {
  const resultado = await enTransaccion(db, async (tx) => {
    // La tienda se bloquea mientras tanto: dos guardados a la vez (o uno y un "volver atrás") no se pisan.
    await tx.prepare('SELECT id FROM tiendas WHERE id = ? FOR UPDATE').get(tiendaId);
    const actual = bloquesDeAjustes(await leerAjustes(tx, tiendaId));
    if (mismaPortada(actual, bloques)) return { cambio: false };
    await guardarAnterior(tx, tiendaId, actual);
    await actualizarAjustes(tx, tiendaId, { portadaBloques: JSON.stringify(bloques) });
    return { cambio: true };
  });
  if (resultado.cambio) await limpiarImagenes({ db, dirSubidas, tiendaId });
  return resultado;
}

const guardarAnterior = (tx, tiendaId, bloques) =>
  tx
    .prepare(
      `INSERT INTO portada_anterior (tienda_id, bloques, guardada_en) VALUES (?, ?, ahora())
       ON CONFLICT (tienda_id) DO UPDATE SET bloques = excluded.bloques, guardada_en = excluded.guardada_en`,
    )
    .run(tiendaId, JSON.stringify(bloques));

// Vuelve a la versión anterior, y lo que había pasa a ser la "anterior": volver a tocarlo deshace el deshacer. Devuelve { error: 'nada' } si no hay.
export async function deshacerPortada({ db, tiendaId }) {
  return enTransaccion(db, async (tx) => {
    await tx.prepare('SELECT id FROM tiendas WHERE id = ? FOR UPDATE').get(tiendaId);
    const fila = await tx.prepare('SELECT bloques FROM portada_anterior WHERE tienda_id = ?').get(tiendaId);
    const anterior = fila ? leerBloques(fila.bloques) : null;
    if (!anterior) return { error: 'nada' };
    const actual = bloquesDeAjustes(await leerAjustes(tx, tiendaId));
    await guardarAnterior(tx, tiendaId, actual);
    await actualizarAjustes(tx, tiendaId, { portadaBloques: JSON.stringify(anterior) });
    return { ok: true };
  });
}

// ---------- Imágenes de los bloques ----------

// Sube la imagen de un bloque. Devuelve { archivo } o { error: 'limite' }; una imagen que no se puede leer lanza ErrorDeImagen (ver imagenes.js).
export async function subirImagenDeBloque({ db, dirSubidas, tiendaId, buffer }) {
  const contar = async () => Number((await db.prepare('SELECT count(*) AS n FROM portada_imagenes WHERE tienda_id = ?').get(tiendaId)).n);
  if ((await contar()) >= MAX_IMAGENES) {
    await limpiarImagenes({ db, dirSubidas, tiendaId });
    if ((await contar()) >= MAX_IMAGENES) return { error: 'limite' };
  }
  const archivo = await guardarImagen(dirSubidas, tiendaId, buffer, { perfil: 'foto' });
  try {
    await db.prepare('INSERT INTO portada_imagenes (tienda_id, archivo) VALUES (?, ?)').run(tiendaId, archivo);
  } catch (error) {
    await borrarImagen(dirSubidas, tiendaId, archivo);
    throw error;
  }
  return { archivo };
}

// Borra las imágenes anotadas que no usa ni la portada actual ni la anterior y que se subieron hace más de MINUTOS_DE_GRACIA minutos.
export async function limpiarImagenes({ db, dirSubidas, tiendaId, ahora = new Date() }) {
  const { bloques, anterior } = await leerPortada(db, tiendaId);
  const usadas = new Set([...imagenesDeBloques(bloques), ...imagenesDeBloques(anterior ?? [])]);
  const limite = comoTexto(new Date(ahora.getTime() - MINUTOS_DE_GRACIA * 60_000));
  const filas = await db.prepare('SELECT id, archivo FROM portada_imagenes WHERE tienda_id = ? AND creada_en < ?').all(tiendaId, limite);
  const sobrantes = filas.filter((fila) => !usadas.has(fila.archivo));
  for (const fila of sobrantes) {
    await db.prepare('DELETE FROM portada_imagenes WHERE id = ?').run(fila.id);
    await borrarImagen(dirSubidas, tiendaId, fila.archivo);
  }
  return sobrantes.length;
}

// ¿Esta imagen es de esta tienda (la subió desde el editor)? Para no aceptar en un bloque un archivo cualquiera, aunque tenga el formato de los nuestros.
export async function esImagenDeLaTienda(db, tiendaId, archivo) {
  return Boolean(await db.prepare('SELECT 1 FROM portada_imagenes WHERE tienda_id = ? AND archivo = ?').get(tiendaId, archivo));
}
