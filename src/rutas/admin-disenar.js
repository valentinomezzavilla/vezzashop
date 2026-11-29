// El editor de la portada: "Diseñar" (/admin/disenar). El cliente arma la página de inicio de su tienda con bloques (ver portada.js): los arrastra, agrega y quita,
// completa sus textos e imágenes, y guarda. La cabecera va siempre arriba y el pie siempre abajo, así que no son bloques. Es la función "Portada personalizable" del
// plan: sin ella la pantalla explica qué falta y nada se guarda, aunque se arme el pedido a mano.
import express from 'express';
import multer from 'multer';
import { verificarCsrf, verificarCsrfJson } from '../csrf.js';
import { buscarTienda } from '../tiendas.js';
import { leerAjustes, listarBanners } from '../diseno.js';
import { planDeDiseno } from '../plataforma.js';
import { ErrorDeImagen, TAMANO_MAXIMO_IMAGEN, urlImagen, urlMiniatura } from '../imagenes.js';
import { BLOQUES, MAX_BLOQUES, imagenesDeBloques, normalizarBloques } from '../portada.js';
import { deshacerPortada, esImagenDeLaTienda, guardarPortada, leerPortada, subirImagenDeBloque } from '../portada-editor.js';
import { icono } from '../util/iconos.js';

const MEGAS = TAMANO_MAXIMO_IMAGEN / 1024 / 1024;

// Para meter datos en la página sin que nada pueda cerrar la etiqueta <script> (el JSON va dentro de una).
const aJson = (valor) => JSON.stringify(valor).replace(/</g, '\\u003c');

// Lo que el editor necesita saber de cada tipo de bloque (sin funciones: va como JSON a la página).
const catalogoParaElEditor = () =>
  Object.fromEntries(
    Object.entries(BLOQUES).map(([tipo, b]) => [tipo, { titulo: b.titulo, ayuda: b.ayuda, maximo: b.maximo, obligatorio: Boolean(b.obligatorio), campos: b.campos }]),
  );

export function rutasAdminDisenar({ db, config }) {
  const router = express.Router();
  const recibirImagen = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: 1 } }).single('imagen');

  const volver = (req, res, tipo, texto) => {
    req.session.aviso = { tipo, texto };
    res.redirect('/admin/disenar');
  };
  // Para las acciones: sin la función en el plan, vuelve a la pantalla (que explica qué falta) con un aviso.
  async function conPlan(req, res, siguiente) {
    const plan = await planDeDiseno(db, req.session.usuario.tiendaId);
    if (!plan.puede.portada) return volver(req, res, 'error', 'Tu plan no incluye la portada personalizable.');
    return siguiente(plan);
  }

  // La pantalla. `bloques` y `errores` son los de un guardado que no pasó (para no perder lo que el cliente estaba armando).
  async function mostrar(req, res, { bloques = null, errores = [], status = 200 } = {}) {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(status).render('admin/disenar', { seccionActual: 'diseno', plan, datos: null });
    const [portada, ajustes, tienda, banners] = await Promise.all([leerPortada(db, tiendaId), leerAjustes(db, tiendaId), buscarTienda(db, tiendaId), listarBanners(db, tiendaId)]);
    const datos = {
      catalogo: catalogoParaElEditor(),
      bloques: bloques ?? portada.bloques,
      // Lo que hay guardado: si el último guardado no pasó, lo que se está armando sigue contando como cambios sin guardar.
      guardados: portada.bloques,
      errores,
      maxBloques: MAX_BLOQUES,
      tiendaId,
      maxMegas: MEGAS,
      rutaImagen: '/admin/disenar/imagen',
      cantidadBanners: banners.length,
      enlaceBanners: '/admin/diseno#banners',
      hayAnterior: Boolean(portada.anterior),
      cabecera: { nombre: tienda.nombre, urlLogo: urlImagen(tiendaId, ajustes.logo), franja: ajustes.franjaTexto },
      // Las imágenes que ya tienen los bloques (las que se suben en el momento vuelven con su dirección).
      urlsImagenes: Object.fromEntries([...imagenesDeBloques(bloques ?? portada.bloques)].map((archivo) => [archivo, urlMiniatura(tiendaId, archivo, 'm')])),
      iconos: Object.fromEntries(['mover', 'arriba', 'abajo', 'cerrar', 'mas', 'basura', 'candado', 'imagen', 'lapiz'].map((nombre) => [nombre, icono(nombre, { tamano: 18 })])),
    };
    res.status(status).render('admin/disenar', { seccionActual: 'diseno', plan, datos, datosJson: aJson(datos) });
  }

  router.get('/disenar', (req, res) => mostrar(req, res));

  // Guardar: la lista llega como texto (JSON) en un campo del formulario. Se vuelve a limpiar y validar todo acá: lo que manda el navegador no se confía.
  router.post('/disenar', verificarCsrf, (req, res) =>
    conPlan(req, res, async () => {
      const { tiendaId } = req.session.usuario;
      let lista;
      try {
        lista = JSON.parse(String(req.body.bloques ?? ''));
      } catch {
        lista = null;
      }
      // Tiene que ser una lista (puede estar vacía: queda solo el catálogo). Cualquier otra cosa es un pedido roto y no se guarda: si no, un "null" le dejaría la portada vacía.
      if (!Array.isArray(lista)) return volver(req, res, 'error', 'No pudimos leer tu portada. Volvé a cargar la página e intentá de nuevo.');
      const { bloques, errores } = normalizarBloques(lista);
      // Las imágenes de los bloques tienen que ser de las que se subieron desde acá.
      for (const bloque of bloques) {
        const imagen = bloque.props.imagen;
        if (imagen && !(await esImagenDeLaTienda(db, tiendaId, imagen))) errores.push({ id: bloque.id, tipo: bloque.tipo, campo: 'imagen', mensaje: 'Esa imagen ya no está: subila de nuevo' });
      }
      if (errores.length > 0) return mostrar(req, res, { bloques, errores, status: 400 });
      const { cambio } = await guardarPortada({ db, dirSubidas: config.dirSubidas, tiendaId, bloques });
      volver(req, res, 'ok', cambio ? 'Listo, guardamos tu portada. Ya se ve en tu tienda.' : 'No había cambios para guardar.');
    }),
  );

  router.post('/disenar/deshacer', verificarCsrf, (req, res) =>
    conPlan(req, res, async () => {
      const resultado = await deshacerPortada({ db, tiendaId: req.session.usuario.tiendaId });
      if (resultado.error) return volver(req, res, 'error', 'Todavía no hay una versión anterior para volver.');
      volver(req, res, 'ok', 'Volvimos a la versión anterior de tu portada. Si querés, tocá de nuevo "Volver a la versión anterior" para dejarla como estaba.');
    }),
  );

  // La imagen de un bloque: se sube apenas se elige (antes de guardar la portada) y responde JSON con el nombre del archivo y su dirección.
  const imagenes = (req, res, next) =>
    recibirImagen(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? `La imagen pesa más de ${MEGAS} MB. Achicala y probá de nuevo.` : 'No pudimos recibir la imagen.' });
      }
      next(error);
    });
  router.post('/disenar/imagen', imagenes, verificarCsrfJson, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye la portada personalizable.' });
    if (!req.file) return res.status(400).json({ error: 'Elegí una imagen.' });
    try {
      const resultado = await subirImagenDeBloque({ db, dirSubidas: config.dirSubidas, tiendaId, buffer: req.file.buffer });
      if (resultado.error) return res.status(409).json({ error: 'Ya subiste muchas imágenes. Probá de nuevo en un rato o sacá bloques que no uses.' });
      res.json({ archivo: resultado.archivo, url: urlMiniatura(tiendaId, resultado.archivo, 'm'), urlGrande: urlImagen(tiendaId, resultado.archivo) });
    } catch (error) {
      if (!(error instanceof ErrorDeImagen)) throw error;
      res.status(422).json({ error: error.message });
    }
  });

  return router;
}
