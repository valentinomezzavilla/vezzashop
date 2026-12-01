// Nodo "Validar el pedido" del flujo de n8n "VEZZA Shop · Casillas" (crea y cuida las casillas de mail de las tiendas en Hostinger).
// Valida el aviso que manda VEZZA Shop (evento casilla_pedida, ver src/casillas.js). El secreto ya lo validó el nodo Webhook (Header Auth).
// Devuelve { valido, errores, pedido }. `pedido` es lo único que usan los nodos que siguen (incluida la contraseña, que NO se guarda en ningún lado:
// el flujo no guarda sus ejecuciones).
const b = $input.first().json.body || {};
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);

// ---- Completá esto (una sola vez) ----
// El id del pedido de Hostinger Email donde se crean las casillas (en la API de Hostinger: GET /api/mail/v1/orders). Sin esto el flujo no puede crear nada.
const ID_DEL_PEDIDO_DE_CORREO = '';
// Para que la entrega solo pueda ir a tu plataforma, escribí acá su dominio (por ejemplo 'tiendas.vezzadev.com'). Vacío: sirve cualquier dominio con https.
const DOMINIO_DE_LA_PLATAFORMA = '';
// El dominio de las casillas (por ejemplo 'vezzadev.com'): el flujo no crea casillas en otro. Vacío: sirve el que mande la plataforma.
const DOMINIO_DE_LAS_CASILLAS = '';

const ACCIONES = ['crear', 'clave', 'suspender', 'reactivar'];
// Lo que Hostinger acepta antes de la @: minúsculas, números, guiones y puntos entre medio, hasta 50.
const NOMBRE_VALIDO = /^(?=[a-z0-9])(?=.*[a-z0-9]$)[a-z0-9_-]+(?:\.[a-z0-9_-]+)*$/;
// De 8 a 50 caracteres visibles, con mayúscula, minúscula, número y símbolo (lo que exige Hostinger).
const claveValida = (c) => /^[\x21-\x7e]{8,50}$/.test(c) && /[a-z]/.test(c) && /[A-Z]/.test(c) && /\d/.test(c) && /[^A-Za-z0-9]/.test(c);

const errores = [];
if (b.evento !== 'casilla_pedida') errores.push('evento');
const accion = ACCIONES.includes(b.accion) ? b.accion : '';
if (!accion) errores.push('accion');

const c = obj(b.casilla);
const id = Number(c.id);
const token = String(c.token ?? '');
const respuesta = String(c.respuesta ?? '');
if (!Number.isInteger(id) || id < 1 || id > 2147483647) errores.push('casilla.id');
if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) errores.push('casilla.token');
// La entrega es un POST a esta dirección: tiene que ser la de la plataforma y el camino exacto de esta tienda.
const destino = /^https:\/\/((?:[a-z0-9-]+\.)+[a-z]{2,})\/webhooks\/casillas\/(\d{1,9})$/i.exec(respuesta);
if (!destino || Number(destino[2]) !== id || (DOMINIO_DE_LA_PLATAFORMA && destino[1].toLowerCase() !== DOMINIO_DE_LA_PLATAFORMA.toLowerCase())) errores.push('casilla.respuesta');

// Nada se recorta: un nombre de más de 50 caracteres no se crea "cortado" (sería otra dirección que la que espera la plataforma), se rechaza.
const texto = (v) => (typeof v === 'string' ? v : '');
const usuario = texto(b.usuario);
const dominio = texto(b.dominio);
const clave = texto(b.clave);
const buzonId = texto(b.buzonId);
if (usuario.length > 50 || !NOMBRE_VALIDO.test(usuario)) errores.push('usuario');
if (dominio.length > 120 || !/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(dominio) || (DOMINIO_DE_LAS_CASILLAS && dominio !== DOMINIO_DE_LAS_CASILLAS.toLowerCase())) errores.push('dominio');
if (!claveValida(clave)) errores.push('clave');
if (!/^[A-Za-z0-9_-]{0,100}$/.test(buzonId)) errores.push('buzonId');
if (!ID_DEL_PEDIDO_DE_CORREO) errores.push('Falta completar ID_DEL_PEDIDO_DE_CORREO en el nodo "Validar el pedido"');

const pedido = { accion, id, token, respuesta, usuario, dominio, clave, buzonId, ordenId: clean(ID_DEL_PEDIDO_DE_CORREO, 100) };
return [{ json: { valido: errores.length === 0, errores, pedido } }];
