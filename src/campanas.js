// Campañas de mail: la tienda redacta una oferta (asunto, mensaje, botón y archivos adjuntos), la ve tal cual la va a recibir la gente y la manda a
// sus suscriptores (ver suscriptores.js). El mail lo arma esta plataforma —así la vista previa y lo que llega son lo mismo— y lo envía un flujo de n8n
// (n8n/campanas.json), de a lotes. Los adjuntos se guardan en <subidas>/<tienda>/campanas/ y n8n los baja de su link.
import { randomBytes } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pendientesDeCampana } from './suscriptores.js';
import { nombreLegible } from './recursos-css.js';

export const MAX_ADJUNTOS = 3;
export const TAMANO_MAXIMO_ADJUNTO = 5 * 1024 * 1024;
export const TAMANO_MAXIMO_TOTAL = 10 * 1024 * 1024;
// Cuántos destinatarios lleva cada aviso a n8n: el flujo manda de a uno, con una pausa, y no conviene un aviso enorme.
export const LOTE = 25;
// Lo que se reemplaza, destinatario por destinatario, por su link de baja (lo hace el flujo de n8n).
export const MARCA_BAJA = '%%BAJA%%';

export class ErrorDeAdjunto extends Error {}

const esc = (texto) => String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const texto = (valor, largo) => String(valor ?? '').trim().slice(0, largo);

// ---------- Redactar ----------

// Valida el formulario de una campaña. Devuelve { valores, errores }.
export function validarCampana(campos) {
  const valores = {
    asunto: texto(campos.asunto, 150).replace(/\s+/g, ' '),
    mensaje: String(campos.mensaje ?? '').replace(/\r\n/g, '\n').trim().slice(0, 5000),
    botonTexto: texto(campos.botonTexto, 40).replace(/\s+/g, ' '),
    botonUrl: texto(campos.botonUrl, 300),
  };
  const errores = {};
  if (valores.asunto.length < 3) errores.asunto = 'Escribí el asunto del mail (al menos 3 letras)';
  if (valores.mensaje.length < 3) errores.mensaje = 'Escribí el mensaje';
  if (valores.botonUrl && !/^https:\/\/[^\s"'<>]{4,300}$/.test(valores.botonUrl)) errores.botonUrl = 'El enlace tiene que empezar con https://';
  if (valores.botonUrl && !valores.botonTexto) errores.botonTexto = 'Escribí el texto del botón, o borrá el enlace';
  return { valores, errores };
}

// El mail (html y texto). `tienda`: { nombre, url, email, whatsapp } (los dos últimos, el contacto, pueden faltar). `adjuntos`: los nombres de los archivos.
// El link de baja queda como MARCA_BAJA: cada destinatario tiene el suyo.
export function armarMail({ asunto, mensaje, botonTexto, botonUrl }, tienda, adjuntos = []) {
  const parrafos = mensaje.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const enlace = botonTexto ? botonUrl || tienda.url : '';
  const contacto = [
    tienda.email && `<a href="mailto:${esc(tienda.email)}" style="color:#18181B">${esc(tienda.email)}</a>`,
    tienda.whatsapp && `<a href="${esc(tienda.whatsapp)}" style="color:#18181B">WhatsApp</a>`,
  ].filter(Boolean);
  const html = `
<div style="background:#F6F6F7;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#18181B">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:14px">
    <tr><td style="padding:28px 28px 0;font-size:20px;font-weight:800;letter-spacing:-0.4px">${tienda.url ? `<a href="${esc(tienda.url)}" style="color:#18181B;text-decoration:none">${esc(tienda.nombre)}</a>` : esc(tienda.nombre)}</td></tr>
    <tr><td style="padding:22px 28px 14px;font-size:26px;font-weight:800;line-height:1.2">${esc(asunto)}</td></tr>
    ${parrafos.map((p) => `<tr><td style="padding:0 28px 14px;font-size:16px;line-height:1.6;color:#4F4F57">${esc(p).replace(/\n/g, '<br>')}</td></tr>`).join('\n    ')}
    ${enlace ? `<tr><td style="padding:6px 28px 22px"><a href="${esc(enlace)}" style="display:inline-block;background:#18181B;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px">${esc(botonTexto)}</a></td></tr>` : ''}
    ${adjuntos.length ? `<tr><td style="padding:0 28px 18px;font-size:13px;line-height:1.6;color:#6B6B74">Adjuntamos: ${adjuntos.map(esc).join(', ')}</td></tr>` : ''}
    <tr><td style="padding:16px 28px;border-top:1px solid #E7E7EA;font-size:13px;line-height:1.6;color:#6B6B74">${contacto.length ? `Consultas: ${contacto.join(' · ')}<br>` : ''}Recibís este mail porque aceptaste recibir las ofertas de ${esc(tienda.nombre)}. <a href="${MARCA_BAJA}" style="color:#6B6B74">Dejar de recibirlas</a>.</td></tr>
  </table>
</div>`;
  const text = [
    tienda.nombre, '', asunto, '', ...parrafos.flatMap((p) => [p, '']),
    ...(enlace ? [`${botonTexto}: ${enlace}`, ''] : []),
    ...(adjuntos.length ? [`Adjuntamos: ${adjuntos.join(', ')}`, ''] : []),
    `Recibís este mail porque aceptaste recibir las ofertas de ${tienda.nombre}. Para dejar de recibirlas: ${MARCA_BAJA}`,
  ].join('\n');
  return { html, text };
}

// ---------- Guardar ----------

export const urlDeAdjunto = (tiendaId, archivo) => `/subidas/${tiendaId}/campanas/${archivo}`;
const carpeta = (dirSubidas, tiendaId) => path.join(dirSubidas, String(tiendaId), 'campanas');

// El tipo se decide por el contenido, no por el nombre ni por lo que diga el navegador. Solo PDF e imágenes: nada que se pueda ejecutar.
export function tipoDeAdjunto(buffer) {
  if (buffer.length < 12) return null;
  if (buffer.toString('latin1', 0, 5) === '%PDF-') return 'pdf';
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.toString('latin1', 1, 4) === 'PNG' && buffer[0] === 0x89) return 'png';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const campanaAdjuntos = (db, id) =>
  db.prepare('SELECT id, archivo, nombre, tamano FROM campana_adjuntos WHERE campana_id = ? ORDER BY id').all(id);

// Guarda los archivos { buffer, originalname } en la campaña. Si alguno no sirve (tipo, tamaño, cantidad), no guarda ninguno y tira ErrorDeAdjunto.
export async function agregarAdjuntos(db, dirSubidas, tiendaId, campanaId, archivos) {
  if (archivos.length === 0) return;
  const actuales = await campanaAdjuntos(db, campanaId);
  if (actuales.length + archivos.length > MAX_ADJUNTOS) throw new ErrorDeAdjunto(`Cada campaña lleva hasta ${MAX_ADJUNTOS} archivos adjuntos.`);
  let total = actuales.reduce((suma, a) => suma + a.tamano, 0);
  const listos = archivos.map(({ buffer, originalname }) => {
    const tipo = tipoDeAdjunto(buffer);
    const nombre = `${nombreLegible(originalname)}.${tipo}`;
    if (!tipo) throw new ErrorDeAdjunto(`"${path.basename(originalname)}" no sirve: se adjuntan PDF, JPG, PNG o WEBP.`);
    if (buffer.length > TAMANO_MAXIMO_ADJUNTO) throw new ErrorDeAdjunto(`"${nombre}" pesa más de ${TAMANO_MAXIMO_ADJUNTO / 1024 / 1024} MB.`);
    total += buffer.length;
    return { buffer, nombre, archivo: `${randomBytes(6).toString('hex')}-${nombre}` };
  });
  if (total > TAMANO_MAXIMO_TOTAL) throw new ErrorDeAdjunto(`Los adjuntos juntos pesan más de ${TAMANO_MAXIMO_TOTAL / 1024 / 1024} MB.`);
  await mkdir(carpeta(dirSubidas, tiendaId), { recursive: true });
  for (const { buffer, nombre, archivo } of listos) {
    await writeFile(path.join(carpeta(dirSubidas, tiendaId), archivo), buffer);
    await db.prepare('INSERT INTO campana_adjuntos (campana_id, archivo, nombre, tamano) VALUES (?, ?, ?, ?)').run(campanaId, archivo, nombre, buffer.length);
  }
}

export async function borrarAdjunto(db, dirSubidas, tiendaId, campanaId, adjuntoId) {
  const fila = await db
    .prepare(
      `DELETE FROM campana_adjuntos a USING campanas c WHERE a.id = ? AND a.campana_id = c.id AND c.id = ? AND c.tienda_id = ? AND c.estado = 'borrador' RETURNING a.archivo`,
    )
    .get(adjuntoId, campanaId, tiendaId);
  if (fila) await rm(path.join(carpeta(dirSubidas, tiendaId), fila.archivo), { force: true });
  return Boolean(fila);
}

// ---------- Campañas ----------

export async function crearCampana(db, tiendaId, v) {
  return (await db
    .prepare('INSERT INTO campanas (tienda_id, asunto, mensaje, boton_texto, boton_url) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .get(tiendaId, v.asunto, v.mensaje, v.botonTexto, v.botonUrl)).id;
}

// Solo se edita un borrador.
export async function actualizarCampana(db, tiendaId, id, v) {
  return (await db
    .prepare("UPDATE campanas SET asunto = ?, mensaje = ?, boton_texto = ?, boton_url = ? WHERE tienda_id = ? AND id = ? AND estado = 'borrador'")
    .run(v.asunto, v.mensaje, v.botonTexto, v.botonUrl, tiendaId, id)).changes > 0;
}

export async function leerCampana(db, tiendaId, id) {
  const fila = await db
    .prepare(
      `SELECT id, asunto, mensaje, boton_texto AS "botonTexto", boton_url AS "botonUrl", estado, creado_en AS "creadoEn", enviada_en AS "enviadaEn",
              (SELECT count(*) FROM campana_envios e WHERE e.campana_id = campanas.id) AS enviados
       FROM campanas WHERE tienda_id = ? AND id = ?`,
    )
    .get(tiendaId, id);
  return fila ? { ...fila, enviados: Number(fila.enviados), adjuntos: await campanaAdjuntos(db, id) } : null;
}

export async function listarCampanas(db, tiendaId) {
  return (await db
    .prepare(
      `SELECT id, asunto, estado, creado_en AS "creadoEn", enviada_en AS "enviadaEn",
              (SELECT count(*) FROM campana_envios e WHERE e.campana_id = campanas.id) AS enviados
       FROM campanas WHERE tienda_id = ? ORDER BY id DESC LIMIT 200`,
    )
    .all(tiendaId)).map((c) => ({ ...c, enviados: Number(c.enviados) }));
}

// Solo se borra un borrador (lo enviado queda como registro de lo que se mandó).
export async function borrarCampana(db, dirSubidas, tiendaId, id) {
  const campana = await leerCampana(db, tiendaId, id);
  if (!campana || campana.estado !== 'borrador') return false;
  await db.prepare('DELETE FROM campanas WHERE tienda_id = ? AND id = ?').run(tiendaId, id);
  for (const a of campana.adjuntos) await rm(path.join(carpeta(dirSubidas, tiendaId), a.archivo), { force: true });
  return true;
}

// ---------- Enviar ----------

// shortcut: el "ya se está enviando" vive en memoria, vale con una sola instancia de la app; con varias, pasarlo a la base.
const enCurso = new Set();

// El aviso que se le manda a n8n por cada lote. `tienda`: { nombre, url, email }; `adjuntos` ya con link completo.
const avisoDeLote = ({ asunto, mail, tienda, adjuntos, campanaId, prueba }, destinatarios) => ({
  campana: { id: campanaId, prueba },
  asunto: prueba ? `[Prueba] ${asunto}` : asunto,
  html: mail.html,
  text: mail.text,
  tienda,
  adjuntos,
  destinatarios,
});

// Una prueba: el mismo mail, a un solo mail, sin anotar nada. true si n8n lo aceptó.
export const enviarPrueba = (notificar, contexto, email) =>
  notificar('campana', avisoDeLote({ ...contexto, prueba: true }, [{ email, baja: contexto.tienda.url }]));

// Manda la campaña a los suscriptores activos que todavía no la recibieron, de a lotes. `contexto`: { campanaId, asunto, mail, tienda, adjuntos, urlBaja(token) }.
// Cada lote aceptado por n8n se anota: si uno falla se corta, y al reintentar siguen los que faltan. Devuelve { enviados, error }.
export async function enviarCampana({ db, notificar, tiendaId, contexto }) {
  const { campanaId } = contexto;
  if (enCurso.has(campanaId)) return { enviados: 0, error: 'Esta campaña ya se está enviando.' };
  enCurso.add(campanaId);
  try {
    const pendientes = await pendientesDeCampana(db, tiendaId, campanaId);
    let enviados = 0;
    for (let i = 0; i < pendientes.length; i += LOTE) {
      const lote = pendientes.slice(i, i + LOTE);
      const aceptado = await notificar('campana', avisoDeLote({ ...contexto, prueba: false }, lote.map((s) => ({ email: s.email, baja: contexto.urlBaja(s.token) }))));
      if (!aceptado) return { enviados, error: notificar.ultimoFallo || 'no se pudo avisar al flujo de n8n' };
      for (const s of lote) await db.prepare('INSERT INTO campana_envios (campana_id, suscriptor_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(campanaId, s.id);
      enviados += lote.length;
    }
    await db.prepare("UPDATE campanas SET estado = 'enviada', enviada_en = ahora() WHERE tienda_id = ? AND id = ?").run(tiendaId, campanaId);
    return { enviados, error: null };
  } finally {
    enCurso.delete(campanaId);
  }
}
