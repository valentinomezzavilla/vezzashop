// Panel: campañas de mail (redactar, ver cómo queda, probar y enviar) y la lista de suscriptores. Ver campanas.js y suscriptores.js.
import express from 'express';
import multer from 'multer';
import { verificarCsrf, verificarCsrfJson } from '../csrf.js';
import {
  ErrorDeAdjunto, MARCA_BAJA, MAX_ADJUNTOS, TAMANO_MAXIMO_ADJUNTO, actualizarCampana, agregarAdjuntos, armarMail, borrarAdjunto, borrarCampana,
  crearCampana, enviarCampana, enviarPrueba, leerCampana, listarCampanas, urlDeAdjunto, validarCampana,
} from '../campanas.js';
import { ORIGENES, contarActivos, darDeBaja, esEmail, listarSuscriptores, pendientesDeCampana } from '../suscriptores.js';
import { leerAjustes } from '../diseno.js';
import { leerCasilla } from '../casillas.js';
import { buscarTienda } from '../tiendas.js';
import { urlPublicaDeTienda } from '../util/dominios.js';
import { formatearFecha, plural } from '../util/formato.js';

const id = (valor) => (/^\d+$/.test(String(valor)) ? Number(valor) : null);

// notificarCampanas: el aviso al flujo de n8n que envía las campañas (notificaciones.js); sin N8N_CAMPANAS_URL no manda nada, pero siempre existe.
export function rutasAdminCampanas({ db, config, notificarCampanas = async () => false }) {
  const router = express.Router();
  const avisar = (req, tipo, texto) => (req.session.aviso = { tipo, texto });
  const envioActivo = Boolean(config.campanas);

  const recibirAdjuntos = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANO_MAXIMO_ADJUNTO, files: MAX_ADJUNTOS } }).array('adjuntos', MAX_ADJUNTOS);
  // Corre multer; si el archivo es muy grande o sobran archivos, vuelve a donde estaba con un aviso.
  const conAdjuntos = (req, res, next) =>
    recibirAdjuntos(req, res, (error) => {
      if (!(error instanceof multer.MulterError)) return next(error);
      avisar(req, 'error', error.code === 'LIMIT_FILE_SIZE' ? `Un archivo pesa más de ${TAMANO_MAXIMO_ADJUNTO / 1024 / 1024} MB.` : `Cada campaña lleva hasta ${MAX_ADJUNTOS} archivos adjuntos.`);
      res.redirect(req.originalUrl === '/admin/campanas' ? '/admin/campanas/nueva' : req.originalUrl);
    });

  // Lo de la tienda que lleva el mail y el aviso a n8n.
  async function datosDeTienda(req) {
    const { tiendaId } = req.session.usuario;
    const [tienda, ajustes, casilla] = await Promise.all([buscarTienda(db, tiendaId), leerAjustes(db, tiendaId), leerCasilla(db, tiendaId)]);
    const url = urlPublicaDeTienda(req, config, tienda);
    // Los mails salen siempre de info@vezza.shop (ver n8n/campanas-pedido.js), con el nombre de la tienda; las respuestas van a su casilla si la tiene activa.
    const respuestas = casilla?.estado === 'activa' ? casilla.direccion : ajustes.emailContacto;
    return { url, datos: { nombre: tienda.nombre, url, email: respuestas, whatsapp: ajustes.whatsapp ? `https://wa.me/${ajustes.whatsapp}` : '' } };
  }

  async function contextoDe(req, campana) {
    const { tiendaId } = req.session.usuario;
    const { url, datos } = await datosDeTienda(req);
    return {
      campanaId: campana.id,
      asunto: campana.asunto,
      mail: armarMail(campana, datos, campana.adjuntos.map((a) => a.nombre)),
      tienda: { nombre: datos.nombre, url: datos.url, email: datos.email },
      adjuntos: campana.adjuntos.map((a) => ({ url: `${url}${urlDeAdjunto(tiendaId, a.archivo)}`, nombre: a.nombre })),
      urlBaja: (token) => `${url}/baja/${token}`,
    };
  }

  const menu = async (tiendaId, seccion) => ({ seccion, activos: await contarActivos(db, tiendaId), envioActivo });

  router.get('/campanas', async (req, res) => {
    const { tiendaId } = req.session.usuario;
    res.render('admin/campanas', {
      ...(await menu(tiendaId, 'campanas')),
      campanas: (await listarCampanas(db, tiendaId)).map((c) => ({ ...c, fecha: formatearFecha(c.enviadaEn ?? c.creadoEn) })),
    });
  });

  router.get('/campanas/suscriptores', async (req, res) => {
    const { tiendaId } = req.session.usuario;
    res.render('admin/suscriptores', {
      ...(await menu(tiendaId, 'suscriptores')),
      suscriptores: (await listarSuscriptores(db, tiendaId)).map((s) => ({ ...s, origenTexto: ORIGENES[s.origen], fecha: formatearFecha(s.altaEn) })),
    });
  });

  router.post('/campanas/suscriptores/:suscriptorId/baja', verificarCsrf, async (req, res) => {
    const suscriptorId = id(req.params.suscriptorId);
    if (suscriptorId !== null && (await darDeBaja(db, req.session.usuario.tiendaId, { id: suscriptorId }))) avisar(req, 'ok', 'Lo dimos de baja: no le llegan más campañas.');
    res.redirect('/admin/campanas/suscriptores');
  });

  // El editor. `valores`/`errores`: los del formulario cuando se vuelve con algo para corregir.
  async function mostrarEditor(req, res, campana, { valores = null, errores = {}, status = 200 } = {}) {
    const { tiendaId, email } = req.session.usuario;
    const { datos } = await datosDeTienda(req);
    const mostrado = valores ?? campana ?? { asunto: '', mensaje: '', botonTexto: '', botonUrl: '' };
    res.status(status).render('admin/campana', {
      ...(await menu(tiendaId, 'campanas')),
      campana,
      valores: mostrado,
      errores,
      adjuntos: campana?.adjuntos ?? [],
      maxAdjuntos: MAX_ADJUNTOS,
      megasAdjunto: TAMANO_MAXIMO_ADJUNTO / 1024 / 1024,
      vistaPrevia: armarMail({ asunto: mostrado.asunto || 'Asunto de tu campaña', mensaje: mostrado.mensaje || 'Acá va el mensaje.', botonTexto: mostrado.botonTexto, botonUrl: mostrado.botonUrl }, datos, (campana?.adjuntos ?? []).map((a) => a.nombre)).html.replaceAll(MARCA_BAJA, '#'),
      emailPrueba: email,
      sinEnviar: campana && campana.estado === 'borrador' ? (await pendientesDeCampana(db, tiendaId, campana.id)).length : 0,
      tituloPagina: campana ? 'Campaña' : 'Nueva campaña',
    });
  }

  router.get('/campanas/nueva', (req, res) => mostrarEditor(req, res, null));

  // Lo que va dentro de la vista previa mientras se escribe (la pide el JavaScript del editor con fetch).
  router.post('/campanas/vista-previa', express.urlencoded({ extended: false, limit: '64kb' }), verificarCsrfJson, async (req, res) => {
    const { valores } = validarCampana(req.body);
    const { datos } = await datosDeTienda(req);
    const nombres = [].concat(req.body.archivo ?? []).map((n) => String(n).slice(0, 80)).slice(0, MAX_ADJUNTOS);
    const { html } = armarMail({ ...valores, asunto: valores.asunto || 'Asunto de tu campaña', mensaje: valores.mensaje || 'Acá va el mensaje.' }, datos, nombres);
    res.set('Cache-Control', 'no-store').json({ html: html.replaceAll(MARCA_BAJA, '#') });
  });

  router.post('/campanas', conAdjuntos, verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const { valores, errores } = validarCampana(req.body);
    if (Object.keys(errores).length > 0) return mostrarEditor(req, res, null, { valores, errores, status: 400 });
    const campanaId = await crearCampana(db, tiendaId, valores);
    try {
      await agregarAdjuntos(db, config.dirSubidas, tiendaId, campanaId, req.files ?? []);
      avisar(req, 'ok', 'Guardamos la campaña como borrador. Probala y, cuando esté lista, enviala.');
    } catch (error) {
      if (!(error instanceof ErrorDeAdjunto)) throw error;
      avisar(req, 'error', `Guardamos la campaña, pero no los archivos: ${error.message}`);
    }
    res.redirect(`/admin/campanas/${campanaId}`);
  });

  const cargarCampana = async (req, res, next) => {
    const campanaId = id(req.params.campanaId);
    req.campana = campanaId === null ? null : await leerCampana(db, req.session.usuario.tiendaId, campanaId);
    next(req.campana ? undefined : 'route');
  };

  router.get('/campanas/:campanaId', cargarCampana, (req, res) => mostrarEditor(req, res, req.campana));

  router.post('/campanas/:campanaId', cargarCampana, conAdjuntos, verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const { campana } = req;
    const volver = `/admin/campanas/${campana.id}`;
    if (campana.estado !== 'borrador') {
      avisar(req, 'error', 'Esta campaña ya se envió: no se puede cambiar.');
      return res.redirect(volver);
    }
    const { valores, errores } = validarCampana(req.body);
    if (Object.keys(errores).length > 0) return mostrarEditor(req, res, campana, { valores, errores, status: 400 });
    await actualizarCampana(db, tiendaId, campana.id, valores);
    try {
      await agregarAdjuntos(db, config.dirSubidas, tiendaId, campana.id, req.files ?? []);
      avisar(req, 'ok', 'Guardamos los cambios.');
    } catch (error) {
      if (!(error instanceof ErrorDeAdjunto)) throw error;
      avisar(req, 'error', `Guardamos el texto, pero no los archivos: ${error.message}`);
    }
    res.redirect(volver);
  });

  router.post('/campanas/:campanaId/adjuntos/:adjuntoId/borrar', cargarCampana, verificarCsrf, async (req, res) => {
    const adjuntoId = id(req.params.adjuntoId);
    if (adjuntoId !== null && (await borrarAdjunto(db, config.dirSubidas, req.session.usuario.tiendaId, req.campana.id, adjuntoId))) avisar(req, 'ok', 'Sacamos el archivo.');
    res.redirect(`/admin/campanas/${req.campana.id}`);
  });

  // Una prueba: el mismo mail, a una sola casilla (por defecto la del que está en el panel), sin contar como envío.
  router.post('/campanas/:campanaId/prueba', cargarCampana, verificarCsrf, async (req, res) => {
    const volver = `/admin/campanas/${req.campana.id}`;
    const email = String(req.body.email ?? '').trim().toLowerCase();
    if (!envioActivo) avisar(req, 'error', 'El envío de campañas todavía no está activado en la plataforma.');
    else if (!esEmail(email)) avisar(req, 'error', 'Escribí un email válido para la prueba.');
    else if (await enviarPrueba(notificarCampanas, await contextoDe(req, req.campana), email)) avisar(req, 'ok', `Te mandamos una prueba a ${email}. Puede tardar un minuto.`);
    else avisar(req, 'error', `No pudimos mandar la prueba (revisá que el flujo de n8n esté activo): ${notificarCampanas.ultimoFallo || 'sin detalle'}.`);
    res.redirect(volver);
  });

  router.post('/campanas/:campanaId/enviar', cargarCampana, verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const { campana } = req;
    const volver = `/admin/campanas/${campana.id}`;
    if (campana.estado !== 'borrador') avisar(req, 'error', 'Esta campaña ya se envió.');
    else if (!envioActivo) avisar(req, 'error', 'El envío de campañas todavía no está activado en la plataforma.');
    else if (req.body.confirmo !== '1') avisar(req, 'error', 'Marcá la casilla para confirmar el envío.');
    else if ((await pendientesDeCampana(db, tiendaId, campana.id)).length === 0) avisar(req, 'error', 'Todavía no tenés suscriptores a quienes enviarla.');
    else {
      const { enviados, error } = await enviarCampana({ db, notificar: notificarCampanas, tiendaId, contexto: await contextoDe(req, campana) });
      if (error) avisar(req, 'error', `El envío se cortó después de ${plural(enviados, 'mail', 'mails')}: ${error}. Volvé a enviarla: sigue por quienes faltan, sin repetir.`);
      else avisar(req, 'ok', `Enviamos la campaña a ${plural(enviados, 'persona', 'personas')}. Los mails salen de a poco.`);
    }
    res.redirect(volver);
  });

  router.post('/campanas/:campanaId/borrar', cargarCampana, verificarCsrf, async (req, res) => {
    if (await borrarCampana(db, config.dirSubidas, req.session.usuario.tiendaId, req.campana.id)) avisar(req, 'ok', 'Borramos la campaña.');
    else avisar(req, 'error', 'Una campaña enviada no se borra: queda como registro.');
    res.redirect('/admin/campanas');
  });

  return router;
}
