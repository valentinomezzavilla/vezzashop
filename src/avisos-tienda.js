// Los mails que la plataforma le manda a la TIENDA (no a quien le compra): qué pasa en su negocio y cómo recuperar la clave del panel.
// Salen por el mismo flujo de n8n que el resto de los mails (ver notificaciones.js), con los eventos:
//  - aviso_tienda:    { evento, email, tienda: { nombre }, tipo, titulo, mensaje, filas: [[etiqueta, valor]], items: [texto], boton, url, responderA }
//                     tipo: 'pedido_nuevo' | 'pedido_pagado' | 'pedido_estado'. Va a todas las tiendas con un plan que incluye la casilla de mail.
//  - clave_restablecer: { evento, email, nombre, tienda: { nombre }, urlRestablecer, enCasilla, vigenciaMinutos }
//                     El link para elegir una clave nueva. Va a la casilla de la tienda si tiene una activa; si no, al email con el que se suscribió.
//
// A dónde llegan: a la casilla de la tienda (camisetas@vezzadev.com) si está activa. Mientras no la tenga (se está creando, falló, está suspendida),
// al email con el que se suscribió, para que ningún aviso se pierda.
import { leerCasilla } from './casillas.js';
import { datosDeDiseno, tieneFuncion } from './diseno-por-plan.js';
import { formatearPrecio } from './util/formato.js';
import { tituloEstado } from './estados-pedido.js';

const unaLinea = (valor, max) => String(valor ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Dónde mandarle un mail a una tienda: { email, enCasilla, conAvisos }. `emailPersonal`: el de quien usa la cuenta (con el que se suscribió).
//  enCasilla: el mail va a la casilla de la tienda. conAvisos: el plan de la tienda incluye la casilla, y con ella los avisos de lo que pasa en la tienda.
// Una casilla activa de una tienda cuyo plan ya no la incluye no cuenta: en el panel ni se muestra.
export async function destinoDeCorreo(db, tiendaId, emailPersonal = null) {
  const { funciones } = await datosDeDiseno(db, tiendaId);
  const conAvisos = tieneFuncion(funciones, 'casilla');
  const casilla = conAvisos ? await leerCasilla(db, tiendaId) : null;
  if (casilla?.estado === 'activa') return { email: casilla.direccion, enCasilla: true, conAvisos };
  const email = emailPersonal ?? (await db.prepare('SELECT email FROM usuarios WHERE tienda_id = ? ORDER BY id LIMIT 1').get(tiendaId))?.email ?? null;
  return { email, enCasilla: false, conAvisos };
}

// Manda un aviso de lo que pasó en la tienda. `aviso`: { tipo, titulo, mensaje, filas, items, boton, url, responderA }.
// Devuelve true si salió; false si el plan no lo incluye, no hay a dónde mandarlo o n8n no lo recibió. Nunca falla: un aviso que no sale no rompe lo que lo causó.
export async function avisarATienda({ db, notificar, tiendaId, aviso }) {
  try {
    const destino = await destinoDeCorreo(db, tiendaId);
    if (!destino.conAvisos || !destino.email) return false;
    const tienda = await db.prepare('SELECT nombre FROM tiendas WHERE id = ?').get(tiendaId);
    return Boolean(await notificar('aviso_tienda', { email: destino.email, tienda: { nombre: tienda?.nombre ?? '' }, ...aviso }));
  } catch (error) {
    console.error(`No se pudo avisar a la tienda ${tiendaId} ("${aviso?.tipo}"): ${error.message}`);
    return false;
  }
}

// ---------- Armar cada aviso ----------

const MAX_ITEMS = 15;
const textoDeEntrega = (pedido) => [pedido.entrega.nombre, pedido.entrega.tipo === 'domicilio' ? 'a domicilio' : 'retiro'].filter((p, i, todas) => p && todas.indexOf(p) === i).join(' · ');
const direccionDe = ({ calle, piso, ciudad, provincia }) => [calle && (piso ? `${calle}, ${piso}` : calle), ciudad, provincia].filter(Boolean).join(', ');

// `urlPanel`: la dirección del panel ("https://vezzadev.com"); el botón lleva al pedido.
const datosComunes = (pedido, urlPanel) => ({ boton: 'Ver el pedido', url: `${urlPanel}/admin/pedidos/${pedido.id}` });

// Un pedido nuevo: quién compró, qué, cómo lo recibe y paga, y lo que le escribió al comprar. Responder a este mail le contesta al comprador (si dejó su email).
export function avisoPedidoNuevo(pedido, { urlPanel }) {
  const filas = [
    ['Comprador', unaLinea(pedido.cliente.nombre, 100)],
    ['Teléfono', unaLinea(pedido.cliente.telefono, 40)],
    pedido.cliente.email && ['Email', unaLinea(pedido.cliente.email, 120)],
    ['Entrega', unaLinea(textoDeEntrega(pedido), 160)],
    direccionDe(pedido.direccion) && ['Dirección', unaLinea(direccionDe(pedido.direccion), 300)],
    ['Pago', unaLinea(pedido.tituloPago, 60)],
    ['Total', formatearPrecio(pedido.total)],
    pedido.notas && ['Mensaje del comprador', String(pedido.notas).trim().slice(0, 500)],
  ].filter(Boolean);
  const items = pedido.items.slice(0, MAX_ITEMS).map((i) => unaLinea(`${i.cantidad} × ${i.nombre}${i.detalle ? ` (${i.detalle})` : ''}`, 160));
  if (pedido.items.length > MAX_ITEMS) items.push(`… y ${pedido.items.length - MAX_ITEMS} más`);
  return {
    tipo: 'pedido_nuevo',
    titulo: `Pedido nuevo #${pedido.numero} de ${unaLinea(pedido.cliente.nombre, 60)}`,
    mensaje: `Entró un pedido por ${formatearPrecio(pedido.total)}. Lo ves completo en tu panel.`,
    filas,
    items,
    responderA: pedido.cliente.email || '',
    ...datosComunes(pedido, urlPanel),
  };
}

// El pago de un pedido se confirmó (Mercado Pago).
export function avisoPedidoPagado(pedido, { urlPanel }) {
  return {
    tipo: 'pedido_pagado',
    titulo: `Se pagó el pedido #${pedido.numero}`,
    mensaje: `${unaLinea(pedido.cliente.nombre, 60)} pagó con Mercado Pago ${formatearPrecio(pedido.total)}. El pedido quedó como "Pagado": ya podés prepararlo.`,
    filas: [['Comprador', unaLinea(pedido.cliente.nombre, 100)], ['Total', formatearPrecio(pedido.total)]],
    items: [],
    responderA: pedido.cliente.email || '',
    ...datosComunes(pedido, urlPanel),
  };
}

// El pedido cambió de estado (o de paso del envío). `que`: lo que pasó, en una frase ("El envío pasó a En camino").
export function avisoPedidoEstado(pedido, { urlPanel, que }) {
  const estado = tituloEstado(pedido.estado, pedido.entrega.tipo);
  return {
    tipo: 'pedido_estado',
    titulo: `Pedido #${pedido.numero}: ${estado}`,
    mensaje: `${que}.`,
    filas: [['Comprador', unaLinea(pedido.cliente.nombre, 100)], ['Estado', estado], ['Total', formatearPrecio(pedido.total)]],
    items: [],
    responderA: pedido.cliente.email || '',
    ...datosComunes(pedido, urlPanel),
  };
}
