// Ofertas: un descuento en porcentaje para un grupo de productos, con su propio botón en el menú de la tienda.
// Mientras una oferta está activa, las variantes de sus productos llevan el precio de oferta (el porcentaje sobre el precio normal);
// al desactivarla, borrarla o sacar un producto, esa oferta se les quita.
import { enTransaccion } from './db.js';
import { slugificar } from './util/slug.js';
import { aplicarDescuento, quitarOfertas, idsDeFormulario } from './productos.js';

export const MAX_NOMBRE_OFERTA = 40;

export function listarOfertas(db, tiendaId) {
  return db
    .prepare(
      `SELECT o.id, o.nombre, o.slug, o.porcentaje, o.activa = 1 AS activa, count(op.producto_id) AS productos
       FROM ofertas o LEFT JOIN oferta_productos op ON op.oferta_id = o.id
       WHERE o.tienda_id = ? GROUP BY o.id ORDER BY o.id`,
    )
    .all(tiendaId);
}

export async function leerOferta(db, tiendaId, id) {
  const o = await db.prepare('SELECT id, nombre, slug, porcentaje, activa = 1 AS activa FROM ofertas WHERE id = ? AND tienda_id = ?').get(id, tiendaId);
  if (!o) return null;
  const productoIds = (await db.prepare('SELECT producto_id AS id FROM oferta_productos WHERE oferta_id = ?').all(id)).map((f) => f.id);
  return { ...o, productoIds };
}

// Todos los productos de la tienda para elegir, con la oferta en la que ya están (si están en otra).
export function productosParaOferta(db, tiendaId) {
  return db
    .prepare(
      `SELECT p.id, p.nombre, op.oferta_id AS "ofertaId", o.nombre AS "ofertaNombre",
              min(v.precio_centavos) AS precio, bool_or(v.precio_promocional_centavos IS NOT NULL) AS "conOferta"
       FROM productos p JOIN variantes v ON v.producto_id = p.id
       LEFT JOIN oferta_productos op ON op.producto_id = p.id LEFT JOIN ofertas o ON o.id = op.oferta_id
       WHERE p.tienda_id = ? GROUP BY p.id, op.oferta_id, o.nombre ORDER BY lower(p.nombre), p.id`,
    )
    .all(tiendaId);
}

// Los botones del menú de la tienda: las ofertas activas que tienen algún producto visible.
export function ofertasDelMenu(db, tiendaId) {
  return db
    .prepare(
      `SELECT o.nombre, o.slug FROM ofertas o
       WHERE o.tienda_id = ? AND o.activa = 1
         AND EXISTS (SELECT 1 FROM oferta_productos op JOIN productos p ON p.id = op.producto_id WHERE op.oferta_id = o.id AND p.visible = 1)
       ORDER BY o.id`,
    )
    .all(tiendaId);
}

// La oferta activa de la tienda con ese slug y los ids de sus productos, o null.
export async function ofertaPublica(db, tiendaId, slug) {
  const o = await db.prepare('SELECT id, nombre, porcentaje FROM ofertas WHERE tienda_id = ? AND slug = ? AND activa = 1').get(tiendaId, slug);
  if (!o) return null;
  return { ...o, productoIds: (await db.prepare('SELECT producto_id AS id FROM oferta_productos WHERE oferta_id = ?').all(o.id)).map((f) => f.id) };
}

// Devuelve { datos, errores }. `id` es la oferta que se edita (null si es nueva).
export async function validarOferta(db, tiendaId, id, campos) {
  const errores = {};
  const nombre = String(campos.nombre ?? '').replace(/\s+/g, ' ').trim();
  if (!nombre) errores.nombre = 'Poné un nombre para la oferta (por ejemplo, Hot Sale).';
  else if (nombre.length > MAX_NOMBRE_OFERTA) errores.nombre = `El nombre puede tener hasta ${MAX_NOMBRE_OFERTA} letras.`;
  const texto = String(campos.porcentaje ?? '').trim();
  const porcentaje = /^\d{1,2}$/.test(texto) ? Number(texto) : 0;
  if (porcentaje < 1 || porcentaje > 99) errores.porcentaje = 'Poné un porcentaje entre 1 y 99.';

  // Solo productos de esta tienda.
  const pedidos = idsDeFormulario(campos.productoIds);
  const productoIds = pedidos.length
    ? (await db.prepare('SELECT id FROM productos WHERE tienda_id = ? AND id = ANY(?)').all(tiendaId, pedidos)).map((f) => f.id)
    : [];
  return { errores, datos: { nombre, porcentaje, activa: campos.activa === '1' || campos.activa === true, productoIds } };
}

// Un slug libre en la tienda a partir del nombre: remeras, remeras-2...
async function slugLibre(tx, tiendaId, nombre, id) {
  const base = slugificar(nombre) || 'oferta';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const usado = await tx.prepare('SELECT 1 AS x FROM ofertas WHERE tienda_id = ? AND slug = ? AND id <> ?').get(tiendaId, slug, id ?? 0);
    if (!usado) return slug;
  }
}

// Crea o actualiza la oferta y deja los precios de sus productos como corresponde. Devuelve el id.
export function guardarOferta(db, tiendaId, id, { nombre, porcentaje, activa, productoIds }) {
  return enTransaccion(db, async (tx) => {
    let previos = [];
    let estabaActiva = false;
    if (id === null) {
      const slug = await slugLibre(tx, tiendaId, nombre, null);
      id = (await tx.prepare('INSERT INTO ofertas (tienda_id, nombre, slug, porcentaje, activa) VALUES (?, ?, ?, ?, ?) RETURNING id').get(tiendaId, nombre, slug, porcentaje, Number(activa))).id;
    } else {
      const antes = await tx.prepare('SELECT activa FROM ofertas WHERE id = ? AND tienda_id = ?').get(id, tiendaId);
      if (!antes) return null;
      estabaActiva = antes.activa === 1;
      previos = (await tx.prepare('SELECT producto_id AS id FROM oferta_productos WHERE oferta_id = ?').all(id)).map((f) => f.id);
      const slug = await slugLibre(tx, tiendaId, nombre, id);
      await tx.prepare('UPDATE ofertas SET nombre = ?, slug = ?, porcentaje = ?, activa = ? WHERE id = ?').run(nombre, slug, porcentaje, Number(activa), id);
    }
    // Un producto está en una sola oferta: si estaba en otra, pasa a esta.
    if (productoIds.length) await tx.prepare('DELETE FROM oferta_productos WHERE producto_id = ANY(?)').run(productoIds);
    await tx.prepare('DELETE FROM oferta_productos WHERE oferta_id = ?').run(id);
    for (const productoId of productoIds) await tx.prepare('INSERT INTO oferta_productos (oferta_id, producto_id) VALUES (?, ?)').run(id, productoId);
    // Precios: se les saca lo que les puso esta oferta (a los que estaban) y, si está activa, se les pone el descuento de ahora.
    if (estabaActiva) await quitarOfertas(tx, tiendaId, previos);
    if (activa) {
      await quitarOfertas(tx, tiendaId, productoIds);
      await aplicarDescuento(tx, tiendaId, productoIds, porcentaje);
    }
    return id;
  });
}

export function borrarOferta(db, tiendaId, id) {
  return enTransaccion(db, async (tx) => {
    const o = await tx.prepare('SELECT activa FROM ofertas WHERE id = ? AND tienda_id = ?').get(id, tiendaId);
    if (!o) return false;
    if (o.activa === 1) {
      const ids = (await tx.prepare('SELECT producto_id AS id FROM oferta_productos WHERE oferta_id = ?').all(id)).map((f) => f.id);
      await quitarOfertas(tx, tiendaId, ids);
    }
    await tx.prepare('DELETE FROM ofertas WHERE id = ?').run(id);
    return true;
  });
}
