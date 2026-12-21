// Quienes aceptaron recibir ofertas por mail de una tienda (ver campanas.js). Solo se suscribe a quien lo pidió o lo aceptó: la caja, el
// checkout y el formulario del pie de la tienda piden ese consentimiento. Cada suscriptor tiene su link de baja.
import { randomBytes } from 'node:crypto';

export const ORIGENES = { mostrador: 'En el local', tienda: 'Formulario de la tienda', pedido: 'Al comprar' };
export const esEmail = (valor) => typeof valor === 'string' && valor.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valor);

// true si quedó suscripto ahora (era nuevo, o se había dado de baja y volvió a pedirlo); false si ya lo estaba o el mail no sirve.
export async function suscribir(db, tiendaId, { email, nombre = '', origen }) {
  const limpio = String(email ?? '').trim().toLowerCase();
  if (!esEmail(limpio) || !Object.hasOwn(ORIGENES, origen)) return false;
  const { changes } = await db
    .prepare(
      `INSERT INTO suscriptores (tienda_id, email, nombre, origen, token) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (tienda_id, email) DO UPDATE SET baja_en = NULL, alta_en = ahora(), origen = EXCLUDED.origen
       WHERE suscriptores.baja_en IS NOT NULL`,
    )
    .run(tiendaId, limpio, String(nombre).trim().slice(0, 100), origen, randomBytes(18).toString('base64url'));
  return changes > 0;
}

export const leerPorToken = (db, tiendaId, token) =>
  typeof token === 'string' && /^[\w-]{10,40}$/.test(token)
    ? db.prepare('SELECT id, email, baja_en AS "bajaEn" FROM suscriptores WHERE tienda_id = ? AND token = ?').get(tiendaId, token)
    : Promise.resolve(null);

export async function darDeBaja(db, tiendaId, { token = null, id = null }) {
  const donde = token === null ? 'id = ?' : 'token = ?';
  return (await db.prepare(`UPDATE suscriptores SET baja_en = ahora() WHERE tienda_id = ? AND ${donde} AND baja_en IS NULL`).run(tiendaId, token ?? id)).changes > 0;
}

export const contarActivos = async (db, tiendaId) =>
  Number((await db.prepare('SELECT count(*) AS n FROM suscriptores WHERE tienda_id = ? AND baja_en IS NULL').get(tiendaId)).n);

// Los que reciben la campaña `campanaId` (los activos a los que todavía no se les mandó), o todos los activos sin ella.
export const pendientesDeCampana = (db, tiendaId, campanaId = null) =>
  db
    .prepare(
      `SELECT id, email, token FROM suscriptores s WHERE tienda_id = ? AND baja_en IS NULL
       AND NOT EXISTS (SELECT 1 FROM campana_envios e WHERE e.campana_id = ? AND e.suscriptor_id = s.id) ORDER BY id`,
    )
    .all(tiendaId, campanaId ?? 0);

export const listarSuscriptores = (db, tiendaId, limite = 1000) =>
  db
    .prepare('SELECT id, email, nombre, origen, alta_en AS "altaEn", baja_en AS "bajaEn" FROM suscriptores WHERE tienda_id = ? ORDER BY id DESC LIMIT ?')
    .all(tiendaId, limite);
