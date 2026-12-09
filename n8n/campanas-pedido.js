// Valida el aviso "campana" que manda VEZZA Shop (src/campanas.js) antes de mandar nada. El secreto ya lo validó el nodo Webhook (Header Auth).
// El mail ya viene armado por la plataforma (html y texto, con %%BAJA%% donde va el link de baja de cada uno): acá se revisa que todo sea razonable,
// porque lo que se mande sale con el correo de VEZZA Shop. Los adjuntos solo pueden ser links https de /subidas/ de la plataforma.
const b = $input.first().json.body || {};
const clean = (v, max) => String(v ?? '').trim().slice(0, max);
// Una sola línea (asunto, nombres): un salto de línea en un asunto o un remitente permitiría meter encabezados.
const linea = (v, max) => clean(v, max).replace(/\s+/g, ' ');
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const esLink = (v) => /^https:\/\/[^\s"'<>]{4,300}$/.test(v);
const esEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120;

const MAX_DESTINATARIOS = 25; // el mismo LOTE de src/campanas.js
const MAX_ADJUNTOS = 3;
const REMITENTE = 'info@vezza.shop';
const CORREO = 'info@vezzadev.com';
// Sin comillas, <>, comas ni saltos de línea: el nombre de la tienda va en el remitente.
const nombreParaRemitente = (s) => s.replace(/[\r\n"<>,;:\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

const errores = [];
const evento = clean(b.evento, 20);
if (evento !== 'campana') errores.push('evento');

const campana = obj(b.campana);
const idCampana = Number.parseInt(campana.id, 10);
if (!Number.isInteger(idCampana) || idCampana < 1) errores.push('campana');
const prueba = campana.prueba === true;

const asunto = linea(b.asunto, 170);
if (asunto.length < 3) errores.push('asunto');
const html = typeof b.html === 'string' ? b.html : '';
const text = typeof b.text === 'string' ? b.text : '';
if (!html || html.length > 200000) errores.push('html');
if (!text || text.length > 50000) errores.push('text');

const tienda = obj(b.tienda);
const tiendaNombre = linea(tienda.nombre, 120);
if (!tiendaNombre) errores.push('tienda');
const contacto = clean(tienda.email, 200).toLowerCase();

const adjuntos = (Array.isArray(b.adjuntos) ? b.adjuntos : []).slice(0, MAX_ADJUNTOS + 1).map((a) => ({ url: clean(obj(a).url, 400), nombre: clean(obj(a).nombre, 90) }));
if (adjuntos.length > MAX_ADJUNTOS) errores.push('adjuntos');
for (const a of adjuntos) {
  if (!esLink(a.url) || !/^https:\/\/[^/]+\/subidas\/\d+\/campanas\/[\w.-]+$/.test(a.url) || !/^[\w.-]{1,90}$/.test(a.nombre)) errores.push('adjunto');
}

const lista = Array.isArray(b.destinatarios) ? b.destinatarios : [];
if (lista.length < 1 || lista.length > MAX_DESTINATARIOS) errores.push('destinatarios');
const destinatarios = lista.slice(0, MAX_DESTINATARIOS).map((d) => ({ email: clean(obj(d).email, 200).toLowerCase(), baja: clean(obj(d).baja, 300) }));
for (const d of destinatarios) {
  if (!esEmail(d.email) || !esLink(d.baja)) errores.push('destinatario');
}

const nombreRemitente = nombreParaRemitente(tiendaNombre);
return [{
  json: {
    valido: errores.length === 0,
    errores: [...new Set(errores)],
    idCampana,
    prueba,
    asunto,
    html,
    text,
    desde: nombreRemitente ? `${nombreRemitente} <${REMITENTE}>` : `VEZZA Shop <${REMITENTE}>`,
    responderA: esEmail(contacto) ? contacto : CORREO,
    adjuntos,
    destinatarios,
  },
}];
