// Ofertas del panel: descuentos en porcentaje para un grupo de productos, con su botón en el menú de la tienda.
import express from 'express';
import { verificarCsrf } from '../csrf.js';
import { MAX_NOMBRE_OFERTA, borrarOferta, guardarOferta, leerOferta, listarOfertas, productosParaOferta, validarOferta } from '../ofertas.js';
import { plural } from '../util/formato.js';

const id = (valor) => (/^\d{1,9}$/.test(String(valor)) ? Number(valor) : null);

export function rutasAdminOfertas({ db }) {
  const router = express.Router();
  const avisar = (req, tipo, texto) => (req.session.aviso = { tipo, texto });

  async function mostrarFormulario(req, res, { oferta, formulario, errores = {}, status = 200 }) {
    res.status(status).render('admin/oferta', {
      oferta,
      formulario,
      errores,
      productos: await productosParaOferta(db, req.session.usuario.tiendaId),
      maxNombre: MAX_NOMBRE_OFERTA,
    });
  }

  router.get('/ofertas', async (req, res) => {
    res.render('admin/ofertas', { ofertas: await listarOfertas(db, req.session.usuario.tiendaId) });
  });

  router.get('/ofertas/nueva', (req, res) =>
    mostrarFormulario(req, res, { oferta: null, formulario: { nombre: '', porcentaje: '', activa: true, productoIds: [] } }),
  );

  async function guardar(req, res, oferta) {
    const { tiendaId } = req.session.usuario;
    const { datos, errores } = await validarOferta(db, tiendaId, oferta?.id ?? null, req.body);
    if (Object.keys(errores).length) {
      return mostrarFormulario(req, res, { oferta, formulario: { ...datos, porcentaje: req.body.porcentaje ?? '' }, errores, status: 400 });
    }
    const guardada = await guardarOferta(db, tiendaId, oferta?.id ?? null, datos);
    if (guardada === null) return res.redirect('/admin/ofertas');
    avisar(req, 'ok', datos.activa
      ? `Guardamos la oferta "${datos.nombre}": ${datos.porcentaje}% en ${plural(datos.productoIds.length, 'producto', 'productos')}.`
      : `Guardamos la oferta "${datos.nombre}". Está desactivada: no se ve en la tienda ni cambia precios.`);
    res.redirect('/admin/ofertas');
  }

  router.post('/ofertas', verificarCsrf, (req, res) => guardar(req, res, null));

  const cargar = async (req, res, next) => {
    const ofertaId = id(req.params.ofertaId);
    req.oferta = ofertaId === null ? null : await leerOferta(db, req.session.usuario.tiendaId, ofertaId);
    next(req.oferta ? undefined : 'route');
  };

  router.get('/ofertas/:ofertaId', cargar, (req, res) =>
    mostrarFormulario(req, res, { oferta: req.oferta, formulario: req.oferta }),
  );
  router.post('/ofertas/:ofertaId', cargar, verificarCsrf, (req, res) => guardar(req, res, req.oferta));

  router.post('/ofertas/:ofertaId/borrar', cargar, verificarCsrf, async (req, res) => {
    await borrarOferta(db, req.session.usuario.tiendaId, req.oferta.id);
    avisar(req, 'ok', `Borramos la oferta "${req.oferta.nombre}" y sacamos sus precios de oferta.`);
    res.redirect('/admin/ofertas');
  });

  return router;
}
