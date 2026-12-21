// Panel: fotos en lote. Se suben muchas fotos juntas, cada una espera como borrador y se convierte en un producto
// cuando el cliente le completa los datos (ver fotos-en-lote.js).
import express from 'express';
import multer from 'multer';
import { verificarCsrf } from '../csrf.js';
import { arbolCategoriasAdmin, aplanar } from '../categorias.js';
import { ErrorDeImagen, TAMANO_MAXIMO_IMAGEN, urlMiniatura } from '../imagenes.js';
import { limitesDeTienda, llegoAlTopeDeProductos, ampliarPlan } from '../limites.js';
import { plural } from '../util/formato.js';
import {
  MAX_BORRADORES,
  MAX_POR_ENVIO,
  agregarBorradores,
  contarBorradores,
  descartarBorrador,
  filaDesdeBorrador,
  leerBorrador,
  listarBorradores,
  publicarBorrador,
} from '../fotos-en-lote.js';

const MEGAS_IMAGEN = TAMANO_MAXIMO_IMAGEN / 1024 / 1024;
const id = (valor) => (/^\d+$/.test(String(valor)) ? Number(valor) : null);
const lista = (valor) => (valor === undefined ? [] : Array.isArray(valor) ? valor : [valor]);

export function rutasAdminLote({ db, config }) {
  const router = express.Router();
  const recibirFotos = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: MAX_POR_ENVIO },
  }).array('fotos', MAX_POR_ENVIO);

  const avisar = (req, tipo, texto) => (req.session.aviso = { tipo, texto });

  // filaConError: { id, valores, errores } de la fila que no se pudo guardar (se muestra con lo que se escribió).
  async function mostrar(req, res, { filaConError = null, status = 200 } = {}) {
    const { tiendaId } = req.session.usuario;
    const borradores = await listarBorradores(db, tiendaId);
    res.status(status).render('admin/fotos-en-lote', {
      filas: borradores.map((b) => ({
        id: b.id,
        nombreArchivo: b.nombreArchivo,
        urlFoto: urlMiniatura(tiendaId, b.archivo, 'm'),
        valores: filaConError?.id === b.id ? filaConError.valores : filaDesdeBorrador(b),
        errores: filaConError?.id === b.id ? filaConError.errores : [],
      })),
      categorias: aplanar(await arbolCategoriasAdmin(db, tiendaId)),
      maxBorradores: MAX_BORRADORES,
      maxPorEnvio: MAX_POR_ENVIO,
      megasImagen: MEGAS_IMAGEN,
    });
  }

  router.get('/fotos-en-lote', (req, res) => mostrar(req, res));

  // Lo que se cuenta después de subir. El navegador con JavaScript manda las fotos de a tandas y arma el resumen con los números.
  const textoResumen = ({ agregadas, repetidas, sinLugar }) =>
    [
      agregadas && `Subimos ${plural(agregadas, 'foto', 'fotos')}.`,
      repetidas && `${plural(repetidas, 'foto', 'fotos')} ya ${repetidas === 1 ? 'estaba esperando y no la repetimos' : 'estaban esperando y no las repetimos'}.`,
      sinLugar && `No entraron ${plural(sinLugar, 'foto', 'fotos')}: pueden esperar hasta ${MAX_BORRADORES} a la vez. Completá algunas y subí el resto.`,
    ].filter(Boolean).join(' ');

  // Con X-Lote (las tandas que manda lote.js) se responde JSON; sin él, se avisa y se vuelve a la pantalla.
  const esTanda = (req) => req.get('x-lote') === '1';
  const responder = (req, res, { tipo, texto, numeros = null, status = 200 }) => {
    if (esTanda(req)) return res.status(status).json({ tipo, texto, ...numeros });
    avisar(req, tipo, texto);
    res.redirect('/admin/fotos-en-lote');
  };

  router.post(
    '/fotos-en-lote',
    (req, res, next) =>
      recibirFotos(req, res, (error) => {
        if (error instanceof multer.MulterError) {
          const texto = error.code === 'LIMIT_FILE_SIZE'
            ? `Alguna foto pesa más de ${MEGAS_IMAGEN} MB. Achicala y probá de nuevo.`
            : `Podés subir hasta ${MAX_POR_ENVIO} fotos por vez.`;
          return responder(req, res, { tipo: 'error', texto, status: 413 });
        }
        next(error);
      }),
    verificarCsrf,
    async (req, res) => {
      const { tiendaId } = req.session.usuario;
      const archivos = req.files ?? [];
      if (archivos.length === 0) return responder(req, res, { tipo: 'error', texto: 'Elegí al menos una foto.', status: 400 });
      try {
        const numeros = await agregarBorradores(db, config.dirSubidas, tiendaId, archivos);
        responder(req, res, { tipo: numeros.agregadas || !numeros.sinLugar ? 'ok' : 'error', texto: textoResumen(numeros), numeros });
      } catch (error) {
        if (!(error instanceof ErrorDeImagen)) throw error;
        responder(req, res, { tipo: 'error', texto: `No subimos nada: ${error.message}`, status: 422 });
      }
    },
  );

  // Guarda la fila como producto. El botón "Guardar y publicar" lo deja visible; "Guardar oculto", sin mostrarlo en la tienda.
  router.post('/fotos-en-lote/:borradorId', verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const borrador = id(req.params.borradorId) === null ? null : await leerBorrador(db, tiendaId, id(req.params.borradorId));
    if (!borrador) {
      avisar(req, 'error', 'Esa foto ya no está esperando. Puede que ya la hayas guardado.');
      return res.redirect('/admin/fotos-en-lote');
    }
    const limites = await limitesDeTienda(db, tiendaId);
    if (await llegoAlTopeDeProductos(db, tiendaId, limites)) {
      avisar(req, 'error', `Llegaste al máximo de tu plan: hasta ${limites.maxProductos} productos.${ampliarPlan(config)}`);
      return res.redirect('/admin/fotos-en-lote');
    }
    const visible = req.body.accion !== 'oculto';
    const valores = {
      nombre: String(req.body.nombre ?? ''),
      idProducto: String(req.body.idProducto ?? ''),
      precio: String(req.body.precio ?? ''),
      stock: String(req.body.stock ?? ''),
      categorias: lista(req.body.categorias),
    };
    const resultado = await publicarBorrador(db, tiendaId, borrador, valores, { visible });
    if (resultado.errores) {
      const e = resultado.errores;
      const mensajes = [e.nombre, e.variantes, ...Object.values(e.filas ?? {}).flat()].filter(Boolean);
      return mostrar(req, res, { filaConError: { id: borrador.id, valores, errores: mensajes }, status: 400 });
    }
    const quedan = await contarBorradores(db, tiendaId);
    avisar(
      req,
      'ok',
      `${visible ? 'Publicamos' : 'Guardamos oculto'} "${valores.nombre.trim()}".${quedan ? ` Te ${quedan === 1 ? 'queda 1 foto' : `quedan ${quedan} fotos`} por completar.` : ' No te quedan fotos por completar.'}`,
    );
    res.redirect('/admin/fotos-en-lote');
  });

  router.post('/fotos-en-lote/:borradorId/descartar', verificarCsrf, async (req, res) => {
    const borradorId = id(req.params.borradorId);
    const descartada = borradorId !== null && (await descartarBorrador(db, config.dirSubidas, req.session.usuario.tiendaId, borradorId));
    avisar(req, descartada ? 'ok' : 'error', descartada ? 'Descartamos la foto.' : 'Esa foto ya no estaba.');
    res.redirect('/admin/fotos-en-lote');
  });

  return router;
}
