// Nodo "Elegir la casilla" del flujo de n8n "VEZZA Shop · Casillas". Solo se usa cuando la plataforma no sabe el id de la casilla en Hostinger
// (por ejemplo si la respuesta de la creación no lo traía): busca la casilla por su nombre en la lista de las casillas del pedido de correo.
// Devuelve el mismo { pedido } con `buzonId` completo (o vacío si no la encontró: el cambio falla con un mensaje claro).
const pedido = $('Validar el pedido').first().json.pedido;
const respuesta = $input.first().json;
const cuerpo = respuesta.body ?? respuesta;
// Hostinger puede devolver la lista sola o adentro de un campo: se busca en los lugares habituales.
const lista = [cuerpo, cuerpo?.data, cuerpo?.mailboxes, cuerpo?.items, cuerpo?.results].find(Array.isArray) ?? [];
const buscada = pedido.usuario.toLowerCase();
const casilla = lista.find((m) => {
  const nombre = String(m?.local_part ?? m?.username ?? m?.email ?? m?.address ?? '').toLowerCase();
  return nombre.split('@')[0] === buscada;
});
const id = casilla ? String(casilla.id ?? casilla.mailbox_id ?? '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100) : '';
return [{ json: { pedido: { ...pedido, buzonId: id } } }];
