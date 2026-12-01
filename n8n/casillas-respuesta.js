// Nodo "Armar la respuesta" del flujo de n8n "VEZZA Shop · Casillas". Convierte lo que contestó Hostinger (crear la casilla o cambiarle la clave)
// en lo que se le entrega a VEZZA Shop: { respuesta, token, ok, buzonId, error }. Nunca lleva la contraseña: si Hostinger la repitiera en un mensaje, se tapa.
const pedido = $('Validar el pedido').first().json.pedido;
const r = $input.first().json;
const codigo = Number(r.statusCode);
const cuerpo = r.body && typeof r.body === 'object' ? r.body : {};
const ok = codigo >= 200 && codigo < 300;

const soloId = (v) => String(v ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100);
// Al crear, el id sale de la respuesta; en los demás casos se devuelve el que ya se conocía (o el que se buscó) para que la plataforma lo guarde.
const buzonId = ok && pedido.accion === 'crear' ? soloId(cuerpo.id ?? cuerpo.data?.id ?? cuerpo.mailbox?.id ?? cuerpo.mailbox_id ?? '') : pedido.buzonId;

let detalle = '';
if (!ok) {
  const texto = cuerpo.message ?? cuerpo.error ?? cuerpo.detail ?? (typeof r.body === 'string' ? r.body : '');
  detalle = String(typeof texto === 'string' ? texto : JSON.stringify(texto ?? ''))
    .split(pedido.clave).join('***')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
}
const sinId = !ok && pedido.accion !== 'crear' && !pedido.buzonId && codigo === 404;
const error = ok ? '' : sinId ? 'No encontramos la casilla en el servidor de mail.' : `Hostinger respondió ${Number.isFinite(codigo) ? codigo : 'con un error'}${detalle ? `: ${detalle}` : ''}.`;
return [{ json: { respuesta: pedido.respuesta, token: pedido.token, ok, buzonId, error } }];
