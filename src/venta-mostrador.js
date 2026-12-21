// Punto de venta: las ventas hechas con atención al público. Se guardan como pedidos con origen "mostrador" (nacen entregados), así que
// descuentan stock, se pueden anular (devuelven el stock), salen en Pedidos y suman al Dashboard sin código aparte.
import { crearPedido, leerItems } from './pedidos.js';
import { variantesParaCarrito } from './vidriera.js';
import { FORMAS_DE_PAGO } from './pagos.js';
import { avisoDePedido } from './envios.js';
import { hoy, sumarDias } from './util/fechas.js';
import { formatearPrecio } from './util/formato.js';

export { leerItems };
// En el orden en que se ofrecen en la caja.
export const FORMAS_MOSTRADOR = ['efectivo', 'tarjeta', 'transferencia', 'mercadopago'];
export const MAX_RESULTADOS = 30;

const ENTREGA_MOSTRADOR = { tipo: 'retiro', nombre: 'Venta en el local', descripcion: '', costo: 0, gratisDesde: null, aceptaEfectivo: true };
const escaparLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

// Variantes para vender, por nombre, marca o ID (lo que lee el lector de códigos de barras). Incluye los productos ocultos de la tienda.
// Sin texto, las primeras por nombre. Una variante cuyo ID es justo lo escrito va primera.
export async function buscarParaVender(db, tiendaId, busqueda) {
  const texto = String(busqueda ?? '').trim().slice(0, 100);
  const patron = `%${escaparLike(texto)}%`;
  const ids = (await db
    .prepare(
      `SELECT v.id_producto AS id FROM variantes v JOIN productos p ON p.id = v.producto_id
       WHERE v.tienda_id = ? AND (p.nombre ILIKE ? ESCAPE '\\' OR p.marca ILIKE ? ESCAPE '\\' OR v.id_producto ILIKE ? ESCAPE '\\')
       ORDER BY (lower(v.id_producto) = lower(?)) DESC, p.nombre, v.id LIMIT ${MAX_RESULTADOS}`,
    )
    .all(tiendaId, patron, patron, patron, texto)).map((f) => f.id);
  const porId = new Map((await variantesParaCarrito(db, tiendaId, ids, { ocultos: true })).map((v) => [v.idProducto, v]));
  return ids.map((id) => porId.get(id)).filter(Boolean);
}

// Valida y registra la venta. Devuelve { errores } o { pedido: { id, numero, token } }; con stock que cambió tira ErrorDeStock (ver pedidos.js).
export async function registrarVenta(db, tiendaId, items, campos) {
  const errores = {};
  const pago = String(campos.pago ?? '');
  if (!FORMAS_MOSTRADOR.includes(pago)) errores.pago = 'Elegí cómo pagó el cliente';
  const descuento = campos.descuento === undefined || String(campos.descuento).trim() === '' ? 0 : Number(campos.descuento);
  if (!Number.isInteger(descuento) || descuento < 0 || descuento > 100) errores.descuento = 'El descuento va de 0 a 100';
  const email = String(campos.email ?? '').trim().slice(0, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errores.email = 'El email no es válido';
  if (items.length === 0) errores.items = 'Agregá al menos un producto';
  if (Object.keys(errores).length > 0) return { errores };

  const nombre = String(campos.cliente ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
  const pedido = await crearPedido(db, tiendaId, items, {
    origen: 'mostrador',
    cliente: { nombre: nombre || 'Consumidor final', telefono: '', email },
    entrega: ENTREGA_MOSTRADOR,
    direccion: { calle: '', piso: '', ciudad: '', provincia: '', cp: '', referencias: '' },
    pago: { clave: pago, descuento },
    notas: String(campos.notas ?? '').trim().slice(0, 500),
  });
  return { pedido };
}

// El comprobante por mail: el mismo aviso "pedido_actualizado" que ya arma n8n para los pedidos de la tienda, con el título y el texto de una
// compra en el local. El botón del mail lleva al detalle del pedido en la tienda. `datosTienda`: los mismos que pide avisoDePedido.
export function avisoDeComprobante(pedido, datosTienda) {
  const aviso = avisoDePedido(pedido, datosTienda);
  return {
    ...aviso,
    pedido: { ...aviso.pedido, estado: 'Compra en el local' },
    titulo: `Gracias por tu compra #${pedido.numero}`,
    mensaje: `Registramos tu compra en ${datosTienda.tienda} por ${formatearPrecio(pedido.total)}. Acá podés ver el detalle cuando quieras.`,
  };
}

// Lo vendido hoy en el local (día argentino, sin las ventas anuladas), en total y por forma de pago.
export async function resumenDeHoy(db, tiendaId) {
  const desde = `${hoy()} 03:00:00`;
  const hasta = `${sumarDias(hoy(), 1)} 03:00:00`;
  const filas = await db
    .prepare(
      `SELECT pago, count(*) AS ventas, sum(total_centavos) AS total FROM pedidos
       WHERE tienda_id = ? AND origen = 'mostrador' AND estado <> 'cancelado' AND creado_en >= ? AND creado_en < ? GROUP BY pago`,
    )
    .all(tiendaId, desde, hasta);
  const porPago = FORMAS_MOSTRADOR.map((clave) => {
    const f = filas.find((fila) => fila.pago === clave);
    return { clave, titulo: FORMAS_DE_PAGO[clave].corto, ventas: Number(f?.ventas ?? 0), total: Number(f?.total ?? 0) };
  });
  return { ventas: porPago.reduce((s, f) => s + f.ventas, 0), total: porPago.reduce((s, f) => s + f.total, 0), porPago };
}
