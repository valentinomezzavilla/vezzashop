// Pedidos: del carrito al pedido (checkout) y su seguimiento desde el panel.
import { randomBytes } from 'node:crypto';
import { enTransaccion } from './db.js';
import { variantesParaCarrito } from './vidriera.js';
import { FORMAS_DE_PAGO, costoParaProvincia, dependeDeProvincia } from './pagos.js';
import { PROVINCIAS } from './provincias.js';
import { formatearPrecio } from './util/formato.js';
import { slugificar } from './util/slug.js';
import { ESTADOS, ORDEN_ESTADOS, esEstado, tituloEstado } from './estados-pedido.js';
import { ESTADOS_ENVIO, registrarEvento, sincronizarEnvioConEstado } from './envios.js';

export const MAX_LINEAS = 50;
export const MAX_POR_LINEA = 50;
// Primer número del par de pg_advisory_xact_lock(<este>, <id de tienda>): un candado por tienda para crear pedidos.
const CANDADO_PEDIDOS = 727_002;

// La lista vive en provincias.js; acá se vuelve a exportar para quien ya la importaba de pedidos.js.
export { PROVINCIAS };

// Los estados de un pedido viven en estados-pedido.js; acá se vuelven a exportar para quien ya los importaba de pedidos.js.
export { ESTADOS, esEstado, tituloEstado };

export class ErrorDeStock extends Error {
  constructor(problemas) {
    super('Cambió el stock de algunos productos');
    this.problemas = problemas;
  }
}

const texto = (valor, largo = 200) => String(valor ?? '').trim().replace(/\s+/g, ' ').slice(0, largo);
const lista = (valor) => (Array.isArray(valor) ? valor : valor === undefined ? [] : [valor]);

// ---------- Carrito ----------

// Lo que viene en la URL o en el formulario: id=A&cantidad=2&id=B&cantidad=1. Sin repetidos y con topes.
// (Los links y carritos de antes decían sku=: se siguen entendiendo.)
export function leerItems(campos) {
  const ids = lista(campos.id !== undefined ? campos.id : campos.sku);
  const cantidades = lista(campos.cantidad);
  const items = new Map();
  ids.forEach((id, n) => {
    const limpio = String(id ?? '').trim();
    const cantidad = Number.parseInt(cantidades[n], 10);
    if (!limpio || limpio.length > 100 || !Number.isInteger(cantidad) || cantidad < 1) return;
    items.set(limpio, Math.min((items.get(limpio) ?? 0) + cantidad, MAX_POR_LINEA));
  });
  return [...items].slice(0, MAX_LINEAS).map(([idProducto, cantidad]) => ({ idProducto, cantidad }));
}

// Las líneas del carrito con los precios y el stock de ahora. Lo que ya no está o no tiene stock suficiente
// se ajusta, y se avisa qué cambió.
export async function lineasDelCarrito(db, tiendaId, items, { ocultos = false } = {}) {
  const porId = new Map((await variantesParaCarrito(db, tiendaId, items.map((i) => i.idProducto), { ocultos })).map((v) => [v.idProducto, v]));
  const lineas = [];
  const cambios = [];
  for (const item of items) {
    const variante = porId.get(item.idProducto);
    if (!variante || variante.stock <= 0) {
      cambios.push(`${variante?.nombre ?? 'Un producto'} ya no tiene stock y lo sacamos.`);
      continue;
    }
    const disponibles = Math.min(variante.stock, MAX_POR_LINEA);
    if (item.cantidad > disponibles) {
      cambios.push(`De ${variante.nombre} quedan ${disponibles}: ajustamos la cantidad.`);
    }
    lineas.push({
      idProducto: variante.idProducto,
      nombre: variante.nombre,
      detalle: variante.detalle,
      slug: variante.slug,
      foto: variante.foto,
      precio: variante.precioFinal,
      precioLista: variante.precioFinal < variante.precio ? variante.precio : null,
      cantidad: Math.min(item.cantidad, disponibles),
      disponibles,
    });
  }
  return { lineas, cambios };
}

// ---------- Totales ----------

// Costo del envío para un subtotal y una provincia: null si se coordina después (o si la entrega tiene precios por
// provincia y todavía no se eligió una). El "gratis desde" vale por encima del precio de cualquier provincia.
export function costoEnvio(entrega, subtotal, provincia = '') {
  if (!entrega) return null;
  if (dependeDeProvincia(entrega) && !provincia) return null;
  const costo = costoParaProvincia(entrega, provincia);
  if (costo === null) return null;
  if (entrega.gratisDesde !== null && subtotal >= entrega.gratisDesde) return 0;
  return costo;
}

// El descuento de la forma de pago se aplica sobre los productos, no sobre el envío.
export function calcularTotales(subtotal, entrega, pago, provincia = '') {
  const descuentoPorcentaje = pago?.descuento ?? 0;
  const descuento = Math.round((subtotal * descuentoPorcentaje) / 100);
  const envio = costoEnvio(entrega, subtotal, provincia);
  return { subtotal, descuentoPorcentaje, descuento, envio, total: subtotal - descuento + (envio ?? 0) };
}

export const subtotalDe = (lineas) => lineas.reduce((suma, l) => suma + l.precio * l.cantidad, 0);

// ---------- Validación del checkout ----------

const CAMPOS_TEXTO = {
  nombre: 100, telefono: 30, email: 120, calle: 150, piso: 50, ciudad: 80, provincia: 40, cp: 10, referencias: 200, notas: 500,
};

// Valida lo que completó el cliente. `entregas` y `pagos` son las opciones activas de la tienda.
// Devuelve { datos, valores, errores }; datos solo sirve si no hay errores.
export function validarCheckout(campos, { entregas, pagos }) {
  const valores = Object.fromEntries(Object.entries(CAMPOS_TEXTO).map(([campo, largo]) => [campo, texto(campos[campo], largo)]));
  valores.notas = String(campos.notas ?? '').trim().slice(0, CAMPOS_TEXTO.notas);
  valores.entrega = String(campos.entrega ?? '');
  valores.pago = String(campos.pago ?? '');
  valores.ofertas = campos.ofertas === '1' ? '1' : ''; // si quiere recibir ofertas por mail (ver suscriptores.js)
  const errores = {};

  if (valores.nombre.length < 3) errores.nombre = 'Escribí tu nombre y apellido';
  const digitos = valores.telefono.replace(/\D/g, '');
  if (digitos.length < 8 || digitos.length > 15) errores.telefono = 'Escribí tu teléfono con código de área, por ejemplo 351 123 4567';
  if (valores.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(valores.email)) errores.email = 'El email no es válido';

  const entrega = entregas.find((e) => String(e.id) === valores.entrega);
  if (!entrega) errores.entrega = 'Elegí cómo querés recibir tu pedido';
  if (entrega?.tipo === 'domicilio') {
    if (!valores.calle) errores.calle = 'Escribí la calle y el número';
    if (!valores.ciudad) errores.ciudad = 'Escribí la ciudad o localidad';
    if (!PROVINCIAS.includes(valores.provincia)) errores.provincia = 'Elegí la provincia';
    if (valores.cp && !/^[A-Za-z0-9 ]{4,10}$/.test(valores.cp)) errores.cp = 'El código postal no es válido';
  }

  const pago = pagos.find((p) => p.clave === valores.pago);
  if (!pago) errores.pago = 'Elegí cómo querés pagar';
  else if (pago.clave === 'efectivo' && entrega && !entrega.aceptaEfectivo) {
    errores.pago = `El pago en efectivo no está disponible con "${entrega.nombre}". Elegí otra forma de pago.`;
  } else if (pago.clave === 'mercadopago' && pago.enLinea && entrega && costoParaProvincia(entrega, valores.provincia) === null) {
    // Mercado Pago cobra en el momento y necesita el monto final: con un envío que se coordina después todavía no se sabe
    // (con precios por provincia depende de la provincia elegida).
    errores.pago = `El pago con Mercado Pago no está disponible con "${entrega.nombre}", porque su costo se coordina después. Elegí otra forma de pago.`;
  }

  const conDireccion = entrega?.tipo === 'domicilio';
  return {
    valores,
    errores,
    datos: {
      cliente: { nombre: valores.nombre, telefono: valores.telefono, email: valores.email },
      entrega,
      direccion: conDireccion
        ? { calle: valores.calle, piso: valores.piso, ciudad: valores.ciudad, provincia: valores.provincia, cp: valores.cp, referencias: valores.referencias }
        : { calle: '', piso: '', ciudad: '', provincia: '', cp: '', referencias: '' },
      pago,
      notas: valores.notas,
    },
  };
}

// ---------- Crear el pedido ----------

// Crea el pedido y descuenta el stock, todo junto. Si algo ya no tiene stock suficiente no crea nada
// y tira ErrorDeStock. Los precios salen de la base, nunca de lo que mandó el navegador.
export function crearPedido(db, tiendaId, items, datos) {
  return enTransaccion(db, async (tx) => {
    // Un pedido por vez en cada tienda: el número sale de max(numero) + 1, y dos pedidos simultáneos leerían el mismo.
    // El candado se suelta solo al terminar la transacción. El stock no lo necesita: el UPDATE de abajo es atómico.
    await tx.prepare('SELECT pg_advisory_xact_lock(?, ?)').get(CANDADO_PEDIDOS, tiendaId);
    // Una venta en el local (ver venta-mostrador.js) sale ya entregada, y puede incluir productos ocultos de la tienda.
    const mostrador = datos.origen === 'mostrador';
    const { lineas, cambios } = await lineasDelCarrito(tx, tiendaId, items, { ocultos: mostrador });
    if (cambios.length > 0) throw new ErrorDeStock(cambios);
    if (lineas.length === 0) throw new ErrorDeStock(['Tu carrito está vacío.']);

    const descontar = tx.prepare(
      `UPDATE variantes SET stock = stock - ?, actualizado_en = ahora() WHERE tienda_id = ? AND id_producto = ? AND stock >= ?`,
    );
    for (const linea of lineas) {
      if ((await descontar.run(linea.cantidad, tiendaId, linea.idProducto, linea.cantidad)).changes !== 1) {
        throw new ErrorDeStock([`De ${linea.nombre} ya no hay stock suficiente.`]);
      }
    }

    const totales = calcularTotales(subtotalDe(lineas), datos.entrega, datos.pago, datos.direccion.provincia);
    const token = randomBytes(18).toString('base64url');
    const { cliente, entrega, direccion } = datos;
    const pedido = await tx
      .prepare(
        `INSERT INTO pedidos (tienda_id, numero, token, cliente_nombre, cliente_telefono, cliente_email,
           entrega_tipo, entrega_nombre, entrega_descripcion,
           direccion_calle, direccion_piso, direccion_ciudad, direccion_provincia, direccion_cp, direccion_referencias,
           pago, notas, subtotal_centavos, descuento_porcentaje, descuento_centavos, envio_centavos, total_centavos, origen, estado)
         VALUES (?, (SELECT coalesce(max(numero), 0) + 1 FROM pedidos WHERE tienda_id = ?), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING id, numero, token`,
      )
      .get(
        tiendaId, tiendaId, token, cliente.nombre, cliente.telefono, cliente.email,
        entrega.tipo, entrega.nombre, entrega.descripcion,
        direccion.calle, direccion.piso, direccion.ciudad, direccion.provincia, direccion.cp, direccion.referencias,
        datos.pago.clave, datos.notas, totales.subtotal, totales.descuentoPorcentaje, totales.descuento, totales.envio, totales.total,
        mostrador ? 'mostrador' : 'tienda', mostrador ? 'entregado' : 'nuevo',
      );
    const insertarItem = tx.prepare(
      'INSERT INTO pedido_items (pedido_id, id_producto, nombre, detalle, slug, precio_centavos, cantidad) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const l of lineas) await insertarItem.run(pedido.id, l.idProducto, l.nombre, l.detalle, l.slug, l.precio, l.cantidad);
    await registrarEvento(tx, pedido.id, mostrador ? { paso: 'entregado', titulo: 'Venta en el local' } : { paso: 'recibido', titulo: 'Recibimos tu pedido' });
    return { id: pedido.id, numero: pedido.numero, token: pedido.token };
  });
}

// ---------- Lectura ----------

const SELECCION_PEDIDO = `SELECT id, numero, token, estado, origen, creado_en AS "creadoEn", actualizado_en AS "actualizadoEn",
  cliente_nombre, cliente_telefono, cliente_email, entrega_tipo, entrega_nombre, entrega_descripcion,
  direccion_calle, direccion_piso, direccion_ciudad, direccion_provincia, direccion_cp, direccion_referencias,
  pago, notas, subtotal_centavos AS subtotal, descuento_porcentaje AS "descuentoPorcentaje", descuento_centavos AS descuento,
  envio_centavos AS envio, total_centavos AS total,
  envio_estado, envio_empresa, envio_seguimiento, envio_enlace, envio_detalle, nota_interna,
  mp_preferencia_id, mp_init_point, mp_preferencia_creada_en, mp_pago_id, mp_pago_estado, mp_comision_centavos, mp_neto_centavos, mp_acreditacion,
  (SELECT coalesce(sum(cantidad), 0) FROM pedido_items i WHERE i.pedido_id = pedidos.id) AS unidades
  FROM pedidos`;

function filaAPedido(f) {
  return {
    id: f.id,
    numero: f.numero,
    token: f.token,
    estado: f.estado,
    origen: f.origen,
    creadoEn: f.creadoEn,
    actualizadoEn: f.actualizadoEn,
    cliente: { nombre: f.cliente_nombre, telefono: f.cliente_telefono, email: f.cliente_email },
    entrega: { tipo: f.entrega_tipo, nombre: f.entrega_nombre, descripcion: f.entrega_descripcion },
    direccion: {
      calle: f.direccion_calle, piso: f.direccion_piso, ciudad: f.direccion_ciudad,
      provincia: f.direccion_provincia, cp: f.direccion_cp, referencias: f.direccion_referencias,
    },
    pago: f.pago,
    tituloPago: FORMAS_DE_PAGO[f.pago].titulo,
    notas: f.notas,
    subtotal: f.subtotal,
    descuentoPorcentaje: f.descuentoPorcentaje,
    descuento: f.descuento,
    envio: f.envio,
    total: f.total,
    unidades: f.unidades,
    // El seguimiento de un envío a domicilio (ver envios.js): en qué paso está, con quién, el número y el link. `envio` es el costo.
    despacho: {
      estado: f.envio_estado,
      empresa: f.envio_empresa,
      seguimiento: f.envio_seguimiento,
      enlace: f.envio_enlace,
      detalle: f.envio_detalle,
    },
    notaInterna: f.nota_interna,
    // El cobro con Mercado Pago (ver cobros-mp.js): el pago que se le armó al comprador y, cuando Mercado Pago lo informa, cómo salió y cuánto
    // se quedó y cuánto le llega a la tienda. comision y neto son null mientras no se sabe.
    mp: {
      preferenciaId: f.mp_preferencia_id,
      initPoint: f.mp_init_point,
      preferenciaCreadaEn: f.mp_preferencia_creada_en,
      pagoId: f.mp_pago_id,
      pagoEstado: f.mp_pago_estado,
      comision: f.mp_comision_centavos,
      neto: f.mp_neto_centavos,
      acreditacion: f.mp_acreditacion,
    },
  };
}

async function conItems(db, pedido) {
  if (!pedido) return null;
  pedido.items = await db
    .prepare('SELECT id_producto AS "idProducto", nombre, detalle, slug, precio_centavos AS precio, cantidad FROM pedido_items WHERE pedido_id = ? ORDER BY id')
    .all(pedido.id);
  return pedido;
}

export async function leerPedido(db, tiendaId, id) {
  const fila = await db.prepare(`${SELECCION_PEDIDO} WHERE tienda_id = ? AND id = ?`).get(tiendaId, id);
  return conItems(db, fila ? filaAPedido(fila) : null);
}

export async function leerPedidoPorToken(db, tiendaId, token) {
  if (typeof token !== 'string' || !/^[\w-]{10,40}$/.test(token)) return null;
  const fila = await db.prepare(`${SELECCION_PEDIDO} WHERE tienda_id = ? AND token = ?`).get(tiendaId, token);
  return conItems(db, fila ? filaAPedido(fila) : null);
}

// Filtros del listado del panel. "abiertos" son los que todavía hay que atender.
export const FILTROS_PEDIDOS = {
  abiertos: { titulo: 'Por atender', donde: "estado IN ('nuevo', 'pagado', 'enviado')" },
  nuevo: { titulo: 'Nuevos', donde: "estado = 'nuevo'" },
  pagado: { titulo: 'Pagados', donde: "estado = 'pagado'" },
  enviado: { titulo: 'Enviados', donde: "estado = 'enviado'" },
  entregado: { titulo: 'Entregados', donde: "estado = 'entregado'" },
  mostrador: { titulo: 'En el local', donde: "origen = 'mostrador'" },
  cancelado: { titulo: 'Cancelados', donde: "estado = 'cancelado'" },
  todos: { titulo: 'Todos', donde: 'true' },
};
export const esFiltroPedidos = (valor) => typeof valor === 'string' && Object.hasOwn(FILTROS_PEDIDOS, valor);

// `limite`: cuántos como máximo (los más nuevos primero); el listado del panel muestra 200, el Inicio los últimos pocos.
export async function listarPedidos(db, tiendaId, { filtro = 'abiertos', busqueda = '', limite = 200 } = {}) {
  const parametros = [tiendaId];
  let donde = `tienda_id = ? AND ${FILTROS_PEDIDOS[filtro].donde}`;
  const limpio = busqueda.trim().replace(/^#/, '');
  if (limpio) {
    donde += ' AND (numero = ? OR slugificar(cliente_nombre) LIKE ? OR cliente_telefono ILIKE ? OR cliente_email ILIKE ?)';
    const patron = `%${limpio}%`;
    parametros.push(Number.parseInt(limpio, 10) || -1, `%${slugificar(limpio)}%`, patron, patron);
  }
  return (await db.prepare(`${SELECCION_PEDIDO} WHERE ${donde} ORDER BY numero DESC LIMIT ${Math.max(1, Math.trunc(Number(limite)) || 200)}`).all(...parametros)).map(filaAPedido);
}

export async function contarPedidosPorFiltro(db, tiendaId) {
  const columnas = Object.entries(FILTROS_PEDIDOS).map(([clave, f]) => `sum(CASE WHEN ${f.donde} THEN 1 ELSE 0 END) AS "${clave}"`);
  const fila = await db.prepare(`SELECT ${columnas.join(', ')} FROM pedidos WHERE tienda_id = ?`).get(tiendaId);
  return Object.fromEntries(Object.keys(FILTROS_PEDIDOS).map((clave) => [clave, fila[clave] ?? 0]));
}

export const contarPedidosNuevos = async (db, tiendaId) =>
  (await db.prepare("SELECT count(*) AS n FROM pedidos WHERE tienda_id = ? AND estado = 'nuevo'").get(tiendaId)).n;

// ---------- Cambios de estado ----------

// El paso de la línea de tiempo y el título del movimiento que deja un cambio de estado general.
function movimientoDeEstado(estado, tipoEntrega) {
  const retiro = tipoEntrega === 'retiro';
  switch (estado) {
    case 'nuevo': return { paso: 'recibido', titulo: 'Recibimos tu pedido' };
    case 'pagado': return { paso: 'pagado', titulo: 'Pago confirmado' };
    case 'enviado': return retiro ? { paso: 'listo', titulo: 'Listo para retirar' } : { paso: 'despachado', titulo: 'Despachado' };
    default: return { paso: 'entregado', titulo: retiro ? 'Retirado' : 'Entregado' };
  }
}

// Pasa un pedido a otro estado (salvo cancelar, que tiene su propia función). Un pedido cancelado no vuelve atrás.
// Si es a domicilio, el paso del envío acompaña (ver sincronizarEnvioConEstado), y el movimiento queda en el historial; una vuelta atrás
// (por un error de botón) se anota pero no se le muestra al comprador. Devuelve { cambio } (el movimiento nuevo, o null si ya estaba así) o false.
export function cambiarEstado(db, tiendaId, id, estado) {
  if (!esEstado(estado) || estado === 'cancelado') return Promise.resolve(false);
  return enTransaccion(db, async (tx) => {
    const p = await tx
      .prepare('SELECT id, estado, entrega_tipo AS "entregaTipo", envio_estado AS "envioEstado" FROM pedidos WHERE tienda_id = ? AND id = ? FOR UPDATE')
      .get(tiendaId, id);
    if (!p || p.estado === 'cancelado') return false;
    await tx.prepare('UPDATE pedidos SET estado = ?, actualizado_en = ahora() WHERE id = ?').run(estado, id);
    if (estado === p.estado) return { cambio: null };
    await sincronizarEnvioConEstado(tx, p, estado);
    const retroceso = ORDEN_ESTADOS.indexOf(estado) < ORDEN_ESTADOS.indexOf(p.estado);
    const { paso, titulo } = movimientoDeEstado(estado, p.entregaTipo);
    const cambio = await registrarEvento(tx, id, retroceso
      ? { paso, titulo: `Corrección: pasó a ${tituloEstado(estado, p.entregaTipo)}`, visible: false }
      : { paso, titulo });
    return { cambio: { ...cambio, paso, titulo, retroceso } };
  });
}

// Cancela el pedido y devuelve el stock de lo que todavía existe en el catálogo.
export function cancelarPedido(db, tiendaId, id) {
  return enTransaccion(db, async (tx) => {
    const cancelado = (await tx
      .prepare(
        `UPDATE pedidos SET estado = 'cancelado', actualizado_en = ahora()
         WHERE tienda_id = ? AND id = ? AND (estado = 'nuevo' OR estado = 'pagado' OR estado = 'enviado' OR origen = 'mostrador' AND estado = 'entregado')`,
      )
      .run(tiendaId, id)).changes > 0;
    if (!cancelado) return false;
    await registrarEvento(tx, id, { paso: 'cancelado', titulo: 'Pedido cancelado' });
    const devolver = tx.prepare(`UPDATE variantes SET stock = stock + ?, actualizado_en = ahora() WHERE tienda_id = ? AND id_producto = ?`);
    for (const item of await tx.prepare('SELECT id_producto AS "idProducto", cantidad FROM pedido_items WHERE pedido_id = ?').all(id)) {
      await devolver.run(item.cantidad, tiendaId, item.idProducto);
    }
    return true;
  });
}

// ---------- Ayudas para mostrar ----------

// El paso siguiente de un pedido, para el botón principal del detalle y para el menú de acciones de la lista. Devuelve null si no hay nada más
// que hacer (entregado o cancelado), o uno de:
//   { estado, texto }               un cambio del estado general (POST .../estado)
//   { envio, texto }                un paso del envío, de un clic (POST .../envio)
//   { envio, ancla: 'envio', texto } un paso del envío que pide cargar antes la empresa y el número: lleva a la tarjeta del envío (#envio)
export function siguientePaso(pedido) {
  if (pedido.estado === 'cancelado' || pedido.estado === 'entregado') return null;
  if (pedido.estado === 'nuevo' && pedido.pago !== 'efectivo') return { estado: 'pagado', texto: 'Marcar como pagado' };
  if (pedido.entrega.tipo === 'retiro') {
    return pedido.estado === 'enviado'
      ? { estado: 'entregado', texto: 'Marcar como retirado' }
      : { estado: 'enviado', texto: 'Marcar como listo para retirar' };
  }
  // A domicilio, lo que sigue es el envío.
  switch (pedido.despacho.estado) {
    case null: return { envio: 'preparacion', texto: 'Empezar a preparar el pedido' };
    case 'preparacion': return { envio: 'despachado', ancla: 'envio', texto: 'Marcar como despachado…' };
    case 'despachado': return { envio: 'en_camino', texto: 'Marcar como en camino' };
    case 'en_camino': return { envio: 'entregado', texto: 'Marcar como entregado' };
    default: return null;
  }
}

// Cómo se llama el estado de un pedido para el negocio: en uno a domicilio, el paso del envío ("En camino") si ya empezó; si no, el estado general.
export const tituloVisible = (pedido) =>
  pedido.estado !== 'cancelado' && pedido.despacho.estado ? ESTADOS_ENVIO[pedido.despacho.estado].titulo : tituloEstado(pedido.estado, pedido.entrega.tipo);

// Un pedido se puede cancelar mientras no esté entregado ni cancelado; una venta del local (que nace entregada), mientras no se anule.
export const sePuedeCancelar = (pedido) => pedido.estado !== 'cancelado' && (pedido.estado !== 'entregado' || pedido.origen === 'mostrador');

// Número para wa.me a partir de lo que escribió el cliente: "351 15-123 4567" -> "5493511234567" (lo mejor posible).
export function telefonoParaWhatsapp(telefono) {
  let digitos = String(telefono ?? '').replace(/\D/g, '');
  if (digitos.startsWith('00')) digitos = digitos.slice(2);
  if (digitos.startsWith('54')) return digitos.startsWith('549') ? digitos : `549${digitos.slice(2)}`;
  if (digitos.startsWith('0')) digitos = digitos.slice(1);
  // Celulares escritos con 15 después del código de área (3 o 4 dígitos en el interior, 2 en Buenos Aires).
  const conQuince = digitos.match(/^(\d{2,4})15(\d{6,8})$/);
  if (conQuince && conQuince[1].length + conQuince[2].length === 10) digitos = conQuince[1] + conQuince[2];
  return `549${digitos}`;
}

export function direccionEnUnaLinea(direccion) {
  return [
    [direccion.calle, direccion.piso].filter(Boolean).join(', '),
    direccion.ciudad,
    direccion.provincia,
    direccion.cp && `CP ${direccion.cp}`,
  ].filter(Boolean).join(' · ');
}

// Resumen del pedido en texto, para mandarlo por WhatsApp.
export function resumenEnTexto(pedido, { tienda, urlPedido }) {
  const renglones = pedido.items.map((i) => `• ${i.cantidad} × ${i.nombre}${i.detalle ? ` (${i.detalle})` : ''} — ${formatearPrecio(i.precio * i.cantidad)}`);
  return [
    `¡Hola ${tienda}! Hice el pedido #${pedido.numero}:`,
    '',
    ...renglones,
    '',
    pedido.descuento ? `Descuento ${pedido.descuentoPorcentaje}%: −${formatearPrecio(pedido.descuento)}` : null,
    `Entrega: ${pedido.entrega.nombre}${pedido.envio === null ? ' (costo a coordinar)' : pedido.envio ? ` (${formatearPrecio(pedido.envio)})` : ''}`,
    pedido.entrega.tipo === 'domicilio' ? `Dirección: ${direccionEnUnaLinea(pedido.direccion)}` : null,
    `Pago: ${pedido.tituloPago}`,
    `Total: ${formatearPrecio(pedido.total)}${pedido.envio === null ? ' + envío' : ''}`,
    '',
    `A nombre de ${pedido.cliente.nombre}.`,
    urlPedido ? `Detalle: ${urlPedido}` : null,
  ].filter((r) => r !== null).join('\n');
}
