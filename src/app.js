import express from 'express';
import session from 'express-session';
import compression from 'compression';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { AlmacenSesiones } from './almacen-sesiones.js';
import { rutasAdmin } from './rutas/admin.js';
import { rutasTienda } from './rutas/tienda.js';
import { rutasPlataforma } from './rutas/plataforma.js';
import { rutasWebhooks } from './rutas/webhooks.js';
import { rutasSuscribirse } from './rutas/suscribirse.js';
import { buscarTiendaPorDominio, buscarTiendaPorSlug, enlaceActualDeAnterior } from './tiendas.js';
import { formatearPrecio, formatearPesos, formatearNumero, formatearPorcentaje, formatearDuracion, formatearFecha, plural } from './util/formato.js';
import { telefonoParaWhatsapp } from './pedidos.js';
import { formatearDia, formatearDiaLargo } from './util/fechas.js';
import { icono } from './util/iconos.js';
import { vezza } from './util/vezza.js';
import { datosLanding } from './landing.js';
import { crearClienteMp } from './mercadopago.js';
import { crearNotificador } from './notificaciones.js';
import { isIP } from 'node:net';
import { dominioDeTiendas, slugDeHost, urlPanel, urlTienda } from './util/dominios.js';

const OCHO_HORAS_MS = 8 * 60 * 60 * 1000;
const QUINCE_DIAS_MS = 15 * 24 * 60 * 60 * 1000;

export function crearApp({ db, config }) {
  const app = express();
  app.disable('x-powered-by');
  if (config.produccion) app.set('trust proxy', 1);

  app.set('views', path.join(import.meta.dirname, 'vistas'));
  app.set('view engine', 'ejs');
  Object.assign(app.locals, {
    formatearPrecio,
    formatearPesos,
    formatearNumero,
    formatearPorcentaje,
    formatearDuracion,
    formatearFecha,
    plural,
    telefonoParaWhatsapp,
    formatearDia,
    formatearDiaLargo,
    icono,
    vezza,
    usuario: null,
    aviso: null,
    csrf: '',
    urlMiTienda: null,
    nombreTienda: null,
    urlLogoTienda: null,
    seccionActual: null,
    pedidosNuevos: 0,
  });

  // Para el chequeo de salud de Coolify/Docker: va primero para responder con cualquier host y sin crear sesión.
  app.get('/salud', async (req, res) => {
    await db.prepare('SELECT 1').get();
    res.type('text').send('ok');
  });

  // gzip o brotli para HTML, CSS, JS y JSON. Las imágenes ya vienen comprimidas (WebP) y no se tocan.
  app.use(compression());

  app.use(express.static(path.join(import.meta.dirname, 'publico')));
  // Imágenes subidas por los clientes. Cada archivo tiene un nombre nuevo, así que se pueden cachear para siempre.
  app.use('/subidas', express.static(config.dirSubidas, { immutable: true, maxAge: '365d', index: false }));
  // Las imágenes subidas antes de las miniaturas (<uuid>.jpg) no tienen <uuid>-m.webp ni <uuid>-s.webp: hasta que
  // scripts/migrar-imagenes.js las convierta, se manda al original. El redirect va con caché corta: con `immutable`
  // el navegador se quedaría un año con el original pesado aunque después exista la miniatura.
  app.get('/subidas/:tiendaId/:archivo', async (req, res, next) => {
    const { tiendaId, archivo } = req.params;
    const partes = /^([A-Za-z0-9-]+)-[ms]\.webp$/.exec(archivo);
    if (!partes || !/^\d+$/.test(tiendaId)) return next();
    for (const extension of ['jpg', 'png', 'webp']) {
      const original = `${partes[1]}.${extension}`;
      try {
        await access(path.join(config.dirSubidas, tiendaId, original));
      } catch {
        continue;
      }
      res.set('Cache-Control', 'public, max-age=300');
      return res.redirect(302, `/subidas/${tiendaId}/${original}`);
    }
    next();
  });

  // El aviso por mail a n8n (alta de cuentas, cambios de plan, pedidos): sin N8N_WEBHOOK_URL no manda nada, pero siempre existe.
  const notificar = crearNotificador(config.n8n);
  // El pedido de maquetas web (función del plan) va a su propio flujo de n8n, con su propio webhook (N8N_MAQUETAS_URL).
  const notificarMaquetas = crearNotificador(config.maquetas);
  // Las casillas de mail de las tiendas (función del plan) las crea otro flujo de n8n en Hostinger (N8N_CASILLAS_URL).
  const notificarCasillas = crearNotificador(config.casillas);
  // Las campañas de mail de las tiendas las envía otro flujo de n8n, con su propio webhook (N8N_CAMPANAS_URL).
  const notificarCampanas = crearNotificador(config.campanas);

  // Si el host es el subdominio de una tienda, responde su vidriera. Va antes de las sesiones:
  // la vidriera no las usa y así las visitas no crean sesiones.
  const vidriera = rutasTienda({ db, config, notificar });
  // Responde la vidriera de `req.tienda`, salvo que la hayan suspendido.
  const servirTienda = (req, res, next) => {
    // Tienda suspendida por quien administra la plataforma: los compradores ven un aviso (y los buscadores, que es temporal).
    if (req.tienda.estado === 'suspendida') {
      res.set('Cache-Control', 'no-store').set('Retry-After', '86400');
      return res.status(503).render('tienda/suspendida', { nombre: req.tienda.nombre });
    }
    vidriera(req, res, next);
  };
  // Los hosts de la plataforma (el panel, el dominio de las tiendas, localhost y las IP) nunca son un dominio propio: no hace falta buscarlos.
  const esHostDePlataforma = (host) => host === config.dominio || host === dominioDeTiendas(config) || host === 'localhost' || isIP(host) !== 0;
  app.use(async (req, res, next) => {
    const slug = slugDeHost(req.hostname, dominioDeTiendas(config), config.dominio);
    if (slug === null) {
      // ¿Es el dominio propio de una tienda (plan a medida, ya activo)? Si no, sigue como panel, landing o webhooks.
      req.tienda = esHostDePlataforma(req.hostname) ? null : await buscarTiendaPorDominio(db, req.hostname);
      return req.tienda ? servirTienda(req, res, next) : next();
    }
    req.tienda = await buscarTiendaPorSlug(db, slug);
    if (!req.tienda) {
      // Un link que la tienda usó antes redirige al actual, con el mismo camino y las mismas búsquedas. Sin caché: si el link
      // vuelve a cambiar, nadie se queda con una redirección vieja. Con 308 los pedidos que no son de lectura conservan el método.
      const actual = await enlaceActualDeAnterior(db, slug);
      if (actual) {
        const soloLee = req.method === 'GET' || req.method === 'HEAD';
        res.set('Cache-Control', 'no-store');
        return res.redirect(soloLee ? 301 : 308, `${urlTienda(req, dominioDeTiendas(config), actual)}${req.originalUrl}`);
      }
    }
    if (!req.tienda) return res.status(404).render('tienda/no-existe', { urlPanel: urlPanel(req, config.dominio) });
    // Con dominio propio activo, el subdominio de siempre manda al dominio propio (con el mismo camino y las mismas búsquedas).
    if (req.tienda.dominioPropio && req.tienda.dominioEstado === 'activo') {
      const soloLee = req.method === 'GET' || req.method === 'HEAD';
      res.set('Cache-Control', 'no-store');
      return res.redirect(soloLee ? 301 : 308, `${req.protocol}://${req.tienda.dominioPropio}${req.originalUrl}`);
    }
    servirTienda(req, res, next);
  });

  // Suscripciones a los planes (Mercado Pago): sin MP_ACCESS_TOKEN quedan apagadas y la landing sigue mandando por WhatsApp.
  // Un servicio es lo que necesita src/suscripciones.js: la base, Mercado Pago, el aviso a n8n y el secreto que firma los links.
  const servicios = config.mercadopago
    ? { db, mp: crearClienteMp(config.mercadopago), avisar: notificar, avisarCasillas: notificarCasillas, secreto: config.secretoSesion }
    : null;
  // Los avisos de Mercado Pago no son de ninguna tienda ni de ninguna sesión: van antes de todo eso. Los de las suscripciones a los planes
  // necesitan `servicios`; los de pago de cada tienda solo la base y el aviso por mail.
  app.use('/webhooks', rutasWebhooks({ servicios, config, db, notificar }));

  // Más campos que los 1000 de fábrica: al borrar varios productos, cada uno marcado es un campo "ids".
  app.use(express.urlencoded({ extended: false, parameterLimit: 10_000, limit: '200kb' }));

  // El panel de cada tienda y el de la plataforma tienen cada uno su propia cookie de sesión. Con una sola, quien ingresaba
  // o salía de una tienda en el mismo navegador (por ejemplo, el superadmin probando el panel de un cliente) cerraba la
  // sesión del otro panel. Las dos guardan sus datos en la misma tabla, pero cada una con su propio almacén: express-session
  // le asigna al almacén cómo armar la cookie, así que compartirlo haría que la última configuración pisara a la otra.
  const sesion = ({ name, path, maxAge, rolling = false }) =>
    session({
      name,
      store: new AlmacenSesiones(db),
      secret: config.secretoSesion,
      resave: false,
      saveUninitialized: false,
      rolling,
      cookie: { httpOnly: true, sameSite: 'lax', secure: config.produccion, path, maxAge },
    });

  // Tiendas: 8 horas desde que ingresan.
  app.use('/admin', sesion({ name: 'sesion', path: '/', maxAge: OCHO_HORAS_MS }), rutasAdmin({ db, config, servicios, notificar, notificarMaquetas, notificarCasillas, notificarCampanas, vidriera }));
  // Alta de cuentas nuevas desde la landing. Usa la misma sesión que /admin: al completar el formulario, el cliente queda adentro del panel.
  if (servicios) app.use('/suscribirse', sesion({ name: 'sesion', path: '/', maxAge: OCHO_HORAS_MS }), rutasSuscribirse({ servicios, config }));
  else app.use('/suscribirse', (req, res) => res.redirect('/'));
  // Plataforma: 15 días, y cada uso los renueva: mientras se use, no hay que volver a ingresar.
  app.use('/plataforma', sesion({ name: 'sesion-plataforma', path: '/plataforma', maxAge: QUINCE_DIAS_MS, rolling: true }), rutasPlataforma({ db, config, servicios, notificar, notificarCasillas }));
  // El dominio principal muestra la página de presentación de la plataforma (vistas/landing.ejs, con los planes de la base); el panel
  // sigue en /admin. Sin sesión ni cookies.
  app.get('/', async (req, res) => res.render('landing', await datosLanding(db, { pagos: Boolean(servicios) })));

  app.use((req, res) => {
    res.status(404).render('error', { titulo: 'No encontrado', mensaje: 'Esta página no existe.' });
  });
  app.use((error, req, res, next) => {
    console.error(error);
    if (res.headersSent) return next(error);
    res.status(500).render('error', { titulo: 'Algo salió mal', mensaje: 'Probá de nuevo en un rato.' });
  });

  return app;
}
