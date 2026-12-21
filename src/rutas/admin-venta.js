// Panel: punto de venta, para las ventas con atención al público (ver venta-mostrador.js). La caja es una página con JavaScript:
// arma el carrito en el navegador y manda la venta con fetch, para no perderlo si algo falla (stock que cambió, por ejemplo).
import express from 'express';
import { verificarCsrfJson } from '../csrf.js';
import { ErrorDeStock, leerPedido } from '../pedidos.js';
import { FORMAS_DE_PAGO } from '../pagos.js';
import { FORMAS_MOSTRADOR, avisoDeComprobante, buscarParaVender, leerItems, registrarVenta, resumenDeHoy } from '../venta-mostrador.js';
import { leerAjustes } from '../diseno.js';
import { buscarTienda } from '../tiendas.js';
import { urlPublicaDeTienda } from '../util/dominios.js';
import { suscribir } from '../suscriptores.js';
import { formatearPrecio } from '../util/formato.js';

// notificar: el aviso por mail a n8n (notificaciones.js); sin N8N_WEBHOOK_URL no manda nada, pero siempre existe.
export function rutasAdminVenta({ db, config, notificar = async () => false }) {
  const router = express.Router();

  router.get('/venta', async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const ultima = /^\d+$/.test(String(req.query.ultima)) ? await leerPedido(db, tiendaId, Number(req.query.ultima)) : null;
    res.render('admin/venta', {
      formas: FORMAS_MOSTRADOR.map((clave) => ({ clave, titulo: FORMAS_DE_PAGO[clave].titulo })),
      hoy: await resumenDeHoy(db, tiendaId),
      ultima: ultima?.origen === 'mostrador' ? ultima : null,
    });
  });

  router.get('/venta/buscar', async (req, res) => {
    const resultados = await buscarParaVender(db, req.session.usuario.tiendaId, req.query.q);
    res.set('Cache-Control', 'no-store').json({ resultados });
  });

  router.post('/venta', verificarCsrfJson, async (req, res) => {
    try {
      const { errores, pedido } = await registrarVenta(db, req.session.usuario.tiendaId, leerItems(req.body), req.body);
      if (errores) return res.status(422).json({ error: Object.values(errores).join('. ') });
      const { tiendaId } = req.session.usuario;
      const venta = await leerPedido(db, tiendaId, pedido.id);
      // Solo si el cliente aceptó (la casilla de la caja) queda suscripto a las ofertas; el comprobante no lo suscribe.
      if (venta.cliente.email && req.body.ofertas === '1') await suscribir(db, tiendaId, { email: venta.cliente.email, nombre: req.body.cliente, origen: 'mostrador' });
      // Con email, el comprobante sale ya. El resultado se cuenta en la pantalla que sigue.
      if (venta.cliente.email) {
        const tienda = await buscarTienda(db, tiendaId);
        const ajustes = await leerAjustes(db, tiendaId);
        const urlBaseTienda = urlPublicaDeTienda(req, config, tienda);
        const salio = await notificar('pedido_actualizado', avisoDeComprobante(venta, {
          tienda: tienda.nombre,
          urlTienda: urlBaseTienda,
          emailTienda: ajustes.emailContacto,
          whatsappTienda: ajustes.whatsapp ? `https://wa.me/${ajustes.whatsapp}` : '',
          urlPedido: `${urlBaseTienda}/pedido/${venta.token}`,
          direccionTienda: ajustes.direccion,
        }));
        req.session.aviso = salio
          ? { tipo: 'ok', texto: `Le mandamos el comprobante a ${venta.cliente.email}.` }
          : { tipo: 'error', texto: `No pudimos mandar el comprobante a ${venta.cliente.email} (revisá que el flujo de n8n esté activo). Podés reenviarlo desde el pedido.` };
      }
      res.json({ id: pedido.id, numero: pedido.numero, total: formatearPrecio(venta.total) });
    } catch (error) {
      if (error instanceof ErrorDeStock) return res.status(409).json({ error: error.problemas.join(' ') });
      throw error;
    }
  });

  return router;
}
