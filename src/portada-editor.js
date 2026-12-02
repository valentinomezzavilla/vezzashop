// Guardar lo que arma el cliente en Diseñar (ver portada.js, diseno-editor.js y rutas/admin-disenar.js): la lista de bloques de la portada junto con los ajustes de
// diseño de la tienda (colores, letra, cabecera, pie...), la versión anterior para volver atrás y las imágenes que sube (de los bloques y el logo).
//
//  - Guardar es una sola operación, con la tienda bloqueada: lo que había (los bloques y esos ajustes) pasa a portada_anterior (una versión por tienda) y lo nuevo
//    queda en los ajustes. "Volver a la versión anterior" intercambia las dos, así que se puede ir y volver.
//  - Las imágenes se suben una a una apenas se eligen (antes de guardar), y quedan anotadas en portada_imagenes. Las que ya no usa ni lo actual ni la versión anterior
//    (en bloques o como logo) se borran, pero solo pasada una hora de subidas: una imagen recién subida todavía puede estar esperando que se guarde.
import { existsSync } from 'node:fs';
import path from 'node:path';
import { enTransaccion } from './db.js';
import { actualizarAjustes, leerAjustes } from './diseno.js';
import { imagenesDeDisenosGuardados } from './diseno-activo.js';
import { CLAVES_DE_FUNCIONES } from './diseno-por-plan.js';
import { CLAVES_DEL_ESTILO, limpiarEstiloEnviado, validarEstilo } from './diseno-editor.js';
import { borrarImagen, guardarImagen } from './imagenes.js';
import { bloquesDeAjustes, imagenesDeBloques, leerBloques, mismaPortada } from './portada.js';

export const MAX_IMAGENES = 30;
export const MINUTOS_DE_GRACIA = 60;

// Las fechas de la base son texto UTC "2026-11-12 01:03:25".
const comoTexto = (fecha) => fecha.toISOString().slice(0, 19).replace('T', ' ');

// De unos ajustes, solo los que se cambian desde Diseñar (para guardar la versión anterior y para ver si algo cambió).
const soloEstilo = (ajustes) => Object.fromEntries(CLAVES_DEL_ESTILO.map((clave) => [clave, ajustes[clave] ?? null]));

// El estilo de la versión anterior: lo guardado como JSON, limpio. Vacío (o roto) es "no tiene": solo se vuelve a los bloques.
function leerEstiloGuardado(texto) {
  if (typeof texto !== 'string' || texto.trim() === '') return null;
  try {
    const crudo = JSON.parse(texto);
    return crudo && typeof crudo === 'object' && !Array.isArray(crudo) ? limpiarEstiloEnviado(crudo) : null;
  } catch {
    return null;
  }
}

// La portada actual (la que ve la vidriera, ya con el orden de antes si nunca se guardó), la versión anterior (o null) con su estilo, y cuándo se guardó.
export async function leerPortada(db, tiendaId) {
  const [ajustes, fila] = await Promise.all([
    leerAjustes(db, tiendaId),
    db.prepare('SELECT bloques, ajustes, guardada_en AS "guardadaEn" FROM portada_anterior WHERE tienda_id = ?').get(tiendaId),
  ]);
  return {
    bloques: bloquesDeAjustes(ajustes),
    anterior: fila ? leerBloques(fila.bloques) : null,
    anteriorEstilo: fila ? leerEstiloGuardado(fila.ajustes) : null,
    guardadaEn: fila?.guardadaEn ?? null,
  };
}

// Anota un archivo como "de Diseñar" si todavía no lo estaba (por ejemplo el logo de antes, que se subió desde Diseño): así se puede borrar cuando ya no lo use nadie.
const anotarImagen = (tx, tiendaId, archivo) =>
  archivo ? tx.prepare('INSERT INTO portada_imagenes (tienda_id, archivo) VALUES (?, ?) ON CONFLICT (tienda_id, archivo) DO NOTHING').run(tiendaId, archivo) : null;

// Guarda la portada y el estilo. `bloques` ya viene limpio (normalizarBloques) y `ajustes` ya validado (validarEstilo, más `logo` si cambió): solo lo que se cambia.
// Devuelve { cambio: false } si no hay nada distinto de lo que ya estaba.
export async function guardarDiseno({ db, dirSubidas, tiendaId, bloques, ajustes = {} }) {
  const resultado = await enTransaccion(db, async (tx) => {
    // La tienda se bloquea mientras tanto: dos guardados a la vez (o uno y un "volver atrás") no se pisan.
    await tx.prepare('SELECT id FROM tiendas WHERE id = ? FOR UPDATE').get(tiendaId);
    const guardados = await leerAjustes(tx, tiendaId);
    const bloquesActuales = bloquesDeAjustes(guardados);
    const estiloActual = soloEstilo(guardados);
    const estiloNuevo = soloEstilo({ ...guardados, ...ajustes });
    if (mismaPortada(bloquesActuales, bloques) && JSON.stringify(estiloActual) === JSON.stringify(estiloNuevo)) return { cambio: false };
    await guardarAnterior(tx, tiendaId, bloquesActuales, estiloActual);
    if (Object.hasOwn(ajustes, 'logo') && guardados.logo && ajustes.logo !== guardados.logo) await anotarImagen(tx, tiendaId, guardados.logo);
    await actualizarAjustes(tx, tiendaId, { ...ajustes, portadaBloques: JSON.stringify(bloques) });
    return { cambio: true };
  });
  if (resultado.cambio) await limpiarImagenes({ db, dirSubidas, tiendaId });
  return resultado;
}

// Solo los bloques (el estilo queda como estaba).
export const guardarPortada = ({ db, dirSubidas, tiendaId, bloques }) => guardarDiseno({ db, dirSubidas, tiendaId, bloques });

const guardarAnterior = (tx, tiendaId, bloques, estilo) =>
  tx
    .prepare(
      `INSERT INTO portada_anterior (tienda_id, bloques, ajustes, guardada_en) VALUES (?, ?, ?, ahora())
       ON CONFLICT (tienda_id) DO UPDATE SET bloques = excluded.bloques, ajustes = excluded.ajustes, guardada_en = excluded.guardada_en`,
    )
    .run(tiendaId, JSON.stringify(bloques), JSON.stringify(estilo));

// Lo del estilo de la versión anterior que se puede volver a poner: lo que sigue siendo válido (con todas las funciones: es lo que la tienda ya tenía guardado) y,
// del logo, solo si el archivo todavía existe (el panel de Diseño borra el logo que reemplaza).
function estiloParaRestaurar(anterior, guardados, { dirSubidas, tiendaId }) {
  if (!anterior) return {};
  const { logo, ...resto } = anterior;
  const { ajustes } = validarEstilo(resto, guardados, CLAVES_DE_FUNCIONES);
  // Lo que no pasó la validación (un valor que ya no sirve) queda como está: validarEstilo solo devuelve lo bueno de lo que vino en `resto`.
  const cambios = Object.fromEntries(Object.entries(ajustes).filter(([clave]) => Object.hasOwn(resto, clave)));
  if (Object.hasOwn(anterior, 'logo') && (logo === null || !dirSubidas || existsSync(path.join(dirSubidas, String(tiendaId), logo)))) cambios.logo = logo;
  return cambios;
}

// Vuelve a la versión anterior, y lo que había pasa a ser la "anterior": volver a tocarlo deshace el deshacer. Devuelve { error: 'nada' } si no hay.
export async function deshacerPortada({ db, tiendaId, dirSubidas = null }) {
  return enTransaccion(db, async (tx) => {
    await tx.prepare('SELECT id FROM tiendas WHERE id = ? FOR UPDATE').get(tiendaId);
    const fila = await tx.prepare('SELECT bloques, ajustes FROM portada_anterior WHERE tienda_id = ?').get(tiendaId);
    const anterior = fila ? leerBloques(fila.bloques) : null;
    if (!anterior) return { error: 'nada' };
    const guardados = await leerAjustes(tx, tiendaId);
    await guardarAnterior(tx, tiendaId, bloquesDeAjustes(guardados), soloEstilo(guardados));
    const estilo = estiloParaRestaurar(leerEstiloGuardado(fila.ajustes), guardados, { dirSubidas, tiendaId });
    if (Object.hasOwn(estilo, 'logo') && guardados.logo && estilo.logo !== guardados.logo) await anotarImagen(tx, tiendaId, guardados.logo);
    await actualizarAjustes(tx, tiendaId, { ...estilo, portadaBloques: JSON.stringify(anterior) });
    return { ok: true };
  });
}

// ---------- Imágenes ----------

// Sube una imagen desde Diseñar (la de un bloque o el logo). Devuelve { archivo } o { error: 'limite' }; una imagen que no se puede leer lanza ErrorDeImagen (ver imagenes.js).
export async function subirImagenDelEditor({ db, dirSubidas, tiendaId, buffer, perfil = 'foto' }) {
  const contar = async () => Number((await db.prepare('SELECT count(*) AS n FROM portada_imagenes WHERE tienda_id = ?').get(tiendaId)).n);
  if ((await contar()) >= MAX_IMAGENES) {
    await limpiarImagenes({ db, dirSubidas, tiendaId });
    if ((await contar()) >= MAX_IMAGENES) return { error: 'limite' };
  }
  const archivo = await guardarImagen(dirSubidas, tiendaId, buffer, { perfil });
  try {
    await db.prepare('INSERT INTO portada_imagenes (tienda_id, archivo) VALUES (?, ?)').run(tiendaId, archivo);
  } catch (error) {
    await borrarImagen(dirSubidas, tiendaId, archivo);
    throw error;
  }
  return { archivo };
}
// La imagen de un bloque.
export const subirImagenDeBloque = (datos) => subirImagenDelEditor({ ...datos, perfil: 'foto' });

// Borra las imágenes anotadas que no usa ni lo actual ni la versión anterior (en bloques o como logo) ni un diseño guardado (ver diseno-activo.js), y que se
// subieron hace más de MINUTOS_DE_GRACIA minutos.
export async function limpiarImagenes({ db, dirSubidas, tiendaId, ahora = new Date() }) {
  const [{ bloques, anterior, anteriorEstilo }, ajustes, guardadas] = await Promise.all([leerPortada(db, tiendaId), leerAjustes(db, tiendaId), imagenesDeDisenosGuardados(db, tiendaId)]);
  const usadas = new Set([...imagenesDeBloques(bloques), ...imagenesDeBloques(anterior ?? []), ...guardadas, ajustes.logo, anteriorEstilo?.logo].filter(Boolean));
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
