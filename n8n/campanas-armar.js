// Arma un mail por destinatario: baja los adjuntos una sola vez y los deja en cada item, y pone en cada mail su propio link de baja.
// Si un adjunto no se puede bajar, el flujo falla (y avisa el flujo de errores) antes de mandar nada: no sale un mail sin el archivo que se prometía.
const p = $('Validar el pedido').first().json;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MAX_BYTES = 6 * 1024 * 1024;
const MARCA_BAJA = '%%BAJA%%';

const binario = {};
for (const [n, adjunto] of p.adjuntos.entries()) {
  const extension = adjunto.nombre.split('.').pop().toLowerCase();
  if (!MIME[extension]) throw new Error(`El adjunto ${adjunto.nombre} no es de un tipo permitido`);
  const datos = await this.helpers.httpRequest({ method: 'GET', url: adjunto.url, encoding: 'arraybuffer', returnFullResponse: false, timeout: 20000 });
  const buffer = Buffer.from(datos);
  if (buffer.length === 0 || buffer.length > MAX_BYTES) throw new Error(`El adjunto ${adjunto.nombre} llegó vacío o pesa de más`);
  binario[`adjunto${n}`] = await this.helpers.prepareBinaryData(buffer, adjunto.nombre, MIME[extension]);
}
const nombres = Object.keys(binario).join(',');

// El link va con una función (no con un texto) para que un "$&" en la dirección no se tome como un patrón de reemplazo.
return p.destinatarios.map((d) => ({
  json: {
    para: d.email,
    asunto: p.asunto, // la plataforma ya le pone "[Prueba]" a las pruebas
    html: p.html.replaceAll(MARCA_BAJA, () => esc(d.baja)),
    text: p.text.replaceAll(MARCA_BAJA, () => d.baja),
    desde: p.desde,
    responderA: p.responderA,
    adjuntos: nombres,
  },
  binary: binario,
}));
