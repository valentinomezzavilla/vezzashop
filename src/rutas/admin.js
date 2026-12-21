import express from 'express';
import multer from 'multer';
import { mkdir } from 'node:fs/promises';
import { autenticar, buscarTienda, LARGO_MINIMO_CLAVE } from '../tiendas.js';
import { urlPanel, urlPublicaDeTienda } from '../util/dominios.js';
import { pedirRestablecer, leerRestablecer, restablecerClave } from '../restablecer-clave.js';
import { crearLimite } from '../util/limite.js';
import { rutasAdminTienda } from './admin-tienda.js';
import { rutasAdminLote } from './admin-lote.js';
import { rutasAdminPedidos } from './admin-pedidos.js';
import { rutasAdminVenta } from './admin-venta.js';
import { rutasAdminCampanas } from './admin-campanas.js';
import { rutasAdminOfertas } from './admin-ofertas.js';
import { rutasAdminSuscripcion } from './admin-suscripcion.js';
import { rutasAdminMarca } from './admin-marca.js';
import { rutasAdminDisenar } from './admin-disenar.js';
import { contarPedidosNuevos } from '../pedidos.js';
import { tokenCsrf, verificarCsrf, verificarCsrfJson } from '../csrf.js';
import { plural } from '../util/formato.js';
import { interpretarHoja } from '../importacion/interpretar.js';
import { previsualizar, aplicarImportacion, ErrorDeImportacion, claveFoto } from '../importacion/aplicar.js';
import { leerExcel, ErrorDeLectura } from '../importacion/leer-excel.js';
import { generarPlantilla } from '../importacion/plantilla.js';
import { leerFotosExcel } from '../importacion/fotos-excel.js';
import { obtenerFotos, asignarFotos, completarHuellas } from '../importacion/fotos.js';
import { crearDescargador, esDireccionPublica } from '../importacion/descargar.js';
import { guardarPendiente, leerPendiente, borrarPendiente, borrarPendientesViejos } from '../importacion/pendiente.js';
import {
  leerAjustes,
  actualizarAjustes,
  validarAjustes,
  validarEnlace,
  listarBanners,
  agregarBanner,
  moverBanner,
  borrarBanner,
  guardarCategoriasEnMenu,
  ESTILOS_MENU,
  MAX_BANNERS,
  FUENTES,
  SIN_STOCK,
  CATEGORIAS_PORTADA,
} from '../diseno.js';
import {
  LOGO_POSICIONES,
  PIE_ESTILOS,
  TARJETA_ESTILOS,
  TARJETA_TEXTOS,
  BANNERS_ANCHOS,
  MAX_CSS_PROPIO,
  datosDeDiseno,
  validarAvanzados,
} from '../diseno-por-plan.js';
import { arbolCategoriasAdmin } from '../categorias.js';
import { planDeDiseno } from '../plataforma.js';
import { esquemaParaElEditor } from '../diseno-editor.js';
import { MODOS_DE_GAMA } from '../publico/gama.js';
import { plantillasParaElEditor } from '../plantillas-diseno.js';
import { MODOS, activarDiseno, esDeDiseno, esModo, estadoDelDiseno, modoDe, modoPermitido } from '../diseno-activo.js';
import { limitesDeTienda, ampliarPlan } from '../limites.js';
import { guardarImagen, borrarImagen, urlImagen, ErrorDeImagen, TAMANO_MAXIMO_IMAGEN, PROPORCION_BANNER, leerRecorte } from '../imagenes.js';
import { RANGOS, lectura } from '../publico/rangos.js';
import { ORDENES } from '../vidriera.js';
import { generarPlantillaDeCss } from '../plantilla-css.js';
import { listarRecursos, guardarRecurso, borrarRecurso, ErrorDeRecurso, MAX_RECURSOS, TAMANO_MAXIMO_RECURSO } from '../recursos-css.js';

// El Excel puede traer fotos pegadas: por eso el límite es mucho más alto que el de una foto sola.
const TAMANO_MAXIMO = 30 * 1024 * 1024;
const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ERROR_LECTURA =
  'No pudimos leer el archivo. Tiene que ser un Excel (.xlsx). Si lo tenés en otro formato, ' +
  'abrilo en Excel o Google Sheets y guardalo como .xlsx.';

function textoResumen(r) {
  const fotos = r.fotosNuevas > 0 ? ` Se agregaron ${plural(r.fotosNuevas, 'foto', 'fotos')}.` : '';
  const stock = r.stockSumado > 0 ? ` Se sumaron ${plural(r.stockSumado, 'unidad', 'unidades')} de stock a lo que ya había.` : '';
  return (
    `Listo: se cargaron ${plural(r.productosNuevos, 'producto nuevo', 'productos nuevos')} ` +
    `y se actualizaron ${plural(r.productosActualizados, 'producto', 'productos')} ` +
    `(${plural(r.variantesNuevas, 'variante nueva', 'variantes nuevas')}, ` +
    `${plural(r.variantesActualizadas, 'actualizada', 'actualizadas')}).` +
    stock +
    fotos
  );
}

const SIN_PENDIENTE = 'No hay ninguna importación pendiente. Subí el archivo de nuevo.';

const MEGAS_IMAGEN = TAMANO_MAXIMO_IMAGEN / 1024 / 1024;

const regenerarSesion = (req) =>
  new Promise((resolver, rechazar) => req.session.regenerate((error) => (error ? rechazar(error) : resolver())));

// servicios: las suscripciones con Mercado Pago (ver suscripciones.js); null si no están configuradas.
// notificar: el aviso por mail a n8n (notificaciones.js), para los pedidos; sin N8N_WEBHOOK_URL no manda nada.
export function rutasAdmin({ db, config, servicios = null, notificar = async () => false, notificarMaquetas = async () => false, notificarCasillas = async () => false, notificarCampanas = async () => false, vidriera = null }) {
  const router = express.Router();
  // permitirLinksLocales solo lo activan los tests (el servidor de fotos de prueba está en 127.0.0.1).
  const descargar = crearDescargador({ permitirDireccion: config.permitirLinksLocales ? () => true : esDireccionPublica });
  const recibirArchivo = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANO_MAXIMO, files: 1 },
  }).single('archivo');
  const recibirImagenes = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: 2 },
  });

  const recibirRecurso = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: TAMANO_MAXIMO_RECURSO, files: 1 },
  }).single('archivo');

  // Corre multer y, si el archivo es muy grande o viene mal, vuelve a Diseño con un aviso.
  const conImagenes = (middleware) => (req, res, next) =>
    middleware(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        const texto = error.code === 'LIMIT_FILE_SIZE'
          ? `La imagen pesa más de ${MEGAS_IMAGEN} MB. Achicala y probá de nuevo.`
          : 'No pudimos recibir la imagen. Probá de nuevo.';
        req.session.aviso = { tipo: 'error', texto };
        return res.redirect('/admin/diseno');
      }
      next(error);
    });

  async function mostrarDiseno(req, res, { valores = null, errores = {}, status = 200 } = {}) {
    const { tiendaId } = req.session.usuario;
    const [ajustes, planDeLaTienda] = await Promise.all([leerAjustes(db, tiendaId), planDeDiseno(db, tiendaId)]);
    // Lo que el plan permite personalizar (ver diseno-por-plan.js). Acá se muestran los ajustes guardados, aunque el plan no los incluya.
    res.status(status).render('admin/diseno', {
      // Qué diseño usa la tienda: con otro en uso, lo que es del diseño manual se ve desactivado (ver diseno-activo.js).
      diseno: await estadoDelDiseno(db, tiendaId, { ajustes, funciones: planDeLaTienda.funciones }),
      plan: {
        ...planDeLaTienda,
        // Los archivos que subió para su CSS propio (ver recursos-css.js).
        recursos: await listarRecursos(config.dirSubidas, tiendaId),
        maxRecursos: MAX_RECURSOS,
        maxImagenMb: MEGAS_IMAGEN,
        recursosBase: `/subidas/${tiendaId}/recursos/`,
        opciones: {
          logoPosicion: LOGO_POSICIONES,
          pieEstilo: PIE_ESTILOS,
          tarjetaEstilo: TARJETA_ESTILOS,
          tarjetaTexto: TARJETA_TEXTOS,
          bannersAncho: BANNERS_ANCHOS,
          maxCss: MAX_CSS_PROPIO,
        },
      },
      valores: valores ?? ajustes,
      errores,
      urlLogo: urlImagen(tiendaId, ajustes.logo),
      ordenes: ORDENES,
      estilosMenu: ESTILOS_MENU,
      // Las barras (tamaño del logo, esquinas, productos por fila, ancho de la página y proporción de la foto) y cómo se lee lo elegido en cada una.
      rangos: RANGOS,
      lectura,
      opcionesFuente: FUENTES,
      opcionesSinStock: SIN_STOCK,
      opcionesCategoriasPortada: CATEGORIAS_PORTADA,
      // Categorías de primer nivel, para elegir cuáles van en el menú de arriba de la tienda.
      categoriasMenu: await arbolCategoriasAdmin(db, tiendaId),
      banners: (await listarBanners(db, tiendaId)).map((b) => ({ ...b, urlImagen: urlImagen(tiendaId, b.imagen) })),
      maxBanners: (await limitesDeTienda(db, tiendaId)).maxBanners,
      proporcionBanner: PROPORCION_BANNER,
      megasImagen: MEGAS_IMAGEN,
      // Las plantillas de Diseñar, para elegir una también desde acá: en el diseño manual cargan sus colores, su letra y sus tarjetas en el formulario (ver publico/diseno-plantillas.js).
      modosDeGama: MODOS_DE_GAMA,
      plantillasJson: JSON.stringify({ plantillas: plantillasParaElEditor(), esquema: esquemaParaElEditor() }).replace(/</g, '\\u003c'),
    });
  }

  router.use(async (req, res, next) => {
    res.locals.csrf = tokenCsrf(req);
    res.locals.usuario = req.session.usuario ?? null;
    const tienda = req.session.usuario ? await buscarTienda(db, req.session.usuario.tiendaId) : null;
    res.locals.urlMiTienda = tienda ? urlPublicaDeTienda(req, config, tienda) : null;
    res.locals.nombreTienda = tienda?.nombre ?? null;
    // El logo de la tienda (el de Diseño) se muestra en el panel en lugar del ícono genérico; sin logo, queda el ícono.
    res.locals.urlLogoTienda = tienda ? urlImagen(tienda.id, (await leerAjustes(db, tienda.id)).logo) : null;
    // Una tienda suspendida puede entrar a mirar su panel, pero no cambiar nada (ver más abajo).
    res.locals.suspendida = tienda?.estado === 'suspendida';
    res.locals.motivoSuspension = tienda?.motivoSuspension ?? '';
    res.locals.contactoPlataforma = config.contactoPlataforma;
    res.locals.pagosActivos = Boolean(servicios);
    // Para el número al lado de "Pedidos" en el menú.
    res.locals.pedidosNuevos = tienda ? await contarPedidosNuevos(db, tienda.id) : 0;
    // Para marcar en el menú la sección en la que se está: "/productos" -> "productos", "/importar/x" -> "importar".
    res.locals.seccionActual = req.path.split('/')[1] || null;
    res.locals.aviso = req.session.aviso ?? null;
    delete req.session.aviso;
    next();
  });

  router.get('/ingresar', (req, res) => {
    if (req.session.usuario) return res.redirect('/admin/inicio');
    res.render('admin/ingresar', { error: null, email: '' });
  });

  router.post('/ingresar', verificarCsrf, async (req, res) => {
    const usuario = await autenticar(db, req.body.email, req.body.clave);
    if (!usuario) {
      return res.status(401).render('admin/ingresar', { error: 'Email o clave incorrectos', email: req.body.email ?? '' });
    }
    await regenerarSesion(req); // evita que alguien fije la sesión antes del login
    req.session.usuario = usuario;
    res.redirect('/admin/inicio');
  });

  // "Olvidé mi clave": se escribe el email de la cuenta y llega un link para elegir una clave nueva, a la casilla de la tienda si tiene una activa o, si no,
  // a ese mismo email. La respuesta es siempre la misma, exista o no la cuenta, y el mail se manda después de contestar: así tampoco se nota por el tiempo.
  const pedidosDeRestablecer = crearLimite({ maximo: 10, ventanaMs: 60 * 60 * 1000 });
  const sinGuardar = (res) => res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });

  router.get('/olvide', (req, res) => {
    if (req.session.usuario) return res.redirect('/admin/inicio');
    res.render('admin/olvide', { error: null, email: '', enviado: false });
  });

  router.post('/olvide', verificarCsrf, (req, res) => {
    const email = String(req.body.email ?? '').trim().slice(0, 200);
    if (!pedidosDeRestablecer.puede(req.ip)) {
      return res.status(429).render('admin/olvide', { error: 'Hiciste muchos pedidos seguidos. Probá de nuevo en un rato.', email, enviado: false });
    }
    pedidosDeRestablecer.registrar(req.ip);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).render('admin/olvide', { error: 'Escribí el email con el que creaste tu cuenta.', email, enviado: false });
    }
    const urlBase = urlPanel(req, config.dominio);
    pedirRestablecer(db, { email, urlBase, avisar: notificar }).catch((error) => console.error(`Olvidé mi clave: no se pudo preparar el link: ${error.message}`));
    res.render('admin/olvide', { error: null, email, enviado: true });
  });

  router.get('/restablecer/:token', async (req, res) => {
    sinGuardar(res);
    const dueno = await leerRestablecer(db, req.params.token);
    if (!dueno) return res.status(410).render('admin/restablecer', { vencido: true, errores: {}, token: '', largoMinimoClave: LARGO_MINIMO_CLAVE });
    res.render('admin/restablecer', { vencido: false, errores: {}, token: req.params.token, largoMinimoClave: LARGO_MINIMO_CLAVE });
  });

  router.post('/restablecer/:token', verificarCsrf, async (req, res) => {
    sinGuardar(res);
    const resultado = await restablecerClave(db, req.params.token, { nueva: req.body.claveNueva, repetida: req.body.claveRepetida });
    if (resultado.error) return res.status(410).render('admin/restablecer', { vencido: true, errores: {}, token: '', largoMinimoClave: LARGO_MINIMO_CLAVE });
    if (resultado.campo) return res.status(400).render('admin/restablecer', { vencido: false, errores: { [resultado.campo]: resultado.mensaje }, token: req.params.token, largoMinimoClave: LARGO_MINIMO_CLAVE });
    await regenerarSesion(req);
    req.session.aviso = { tipo: 'ok', texto: 'Listo: cambiaste tu clave. Ingresá con la nueva.' };
    res.redirect('/admin/ingresar');
  });

  router.post('/salir', verificarCsrf, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie('sesion').redirect('/admin/ingresar');
    });
  });

  // De acá para abajo, todo requiere haber ingresado.
  router.use((req, res, next) => {
    if (!req.session.usuario) return res.redirect('/admin/ingresar');
    next();
  });

  // Tienda suspendida: solo lectura. Se puede navegar y salir, pero cualquier cambio vuelve con un aviso.
  router.use((req, res, next) => {
    const soloLee = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    // Pagar o cancelar la suscripción también se puede con la tienda suspendida: es justo lo que la reabre cuando el motivo es el pago.
    if (!res.locals.suspendida || soloLee || req.path === '/salir' || req.path.startsWith('/suscripcion/')) return next();
    const contacto = config.contactoPlataforma ? ` Contactanos para reactivarla: ${config.contactoPlataforma}.` : ' Contactanos para reactivarla.';
    req.session.aviso = { tipo: 'error', texto: `Tu tienda está suspendida: por ahora podés ver tus datos, pero no cambiarlos.${contacto}` };
    res.redirect('/admin/inicio');
  });

  router.get('/', (req, res) => res.redirect('/admin/inicio'));
  router.use(rutasAdminTienda({ db, config, servicios, notificarCasillas }));
  router.use(rutasAdminLote({ db, config }));
  router.use(rutasAdminPedidos({ db, config, notificar }));
  router.use(rutasAdminVenta({ db, config, notificar }));
  router.use(rutasAdminCampanas({ db, config, notificarCampanas }));
  router.use(rutasAdminOfertas({ db }));
  router.use(rutasAdminSuscripcion({ db, config, servicios }));
  router.use(rutasAdminMarca({ db, config, notificarMaquetas }));
  router.use(rutasAdminDisenar({ db, config, vidriera }));

  router.get('/importar', (req, res) => res.render('admin/importar', { error: null }));

  router.get('/importar/plantilla.xlsx', async (req, res) => {
    res.type(TIPO_XLSX).attachment('plantilla-productos.xlsx').send(await generarPlantilla());
  });

  router.post(
    '/importar',
    (req, res, next) =>
      recibirArchivo(req, res, (error) => {
        if (error instanceof multer.MulterError) {
          const mensaje = error.code === 'LIMIT_FILE_SIZE' ? `El archivo pesa más de ${TAMANO_MAXIMO / 1024 / 1024} MB.` : ERROR_LECTURA;
          return res.status(400).render('admin/importar', { error: mensaje });
        }
        next(error);
      }),
    verificarCsrf,
    async (req, res) => {
      if (!req.file) return res.status(400).render('admin/importar', { error: 'Elegí un archivo .xlsx para subir.' });
      const { tiendaId } = req.session.usuario;

      let filas;
      let fotosExcel;
      try {
        filas = await leerExcel(req.file.buffer);
        // Si read-excel-file pudo leerlo, es un zip válido; un error acá es un .xlsx con partes rotas.
        fotosExcel = leerFotosExcel(req.file.buffer);
      } catch (error) {
        if (!(error instanceof ErrorDeLectura) && filas === undefined) throw error;
        return res.status(400).render('admin/importar', { error: ERROR_LECTURA });
      }

      // Las fotos se buscan acá (incluidas las descargas), así los links que fallan se ven antes de confirmar.
      const { productos, errores: erroresFormato, columnaImg, sinId, faltaColumnaId } = interpretarHoja(filas);
      const { fotosPorFila, errores: erroresFotos } = await obtenerFotos({ productos, columnaImg, fotosExcel, descargar });
      asignarFotos(productos, fotosPorFila);
      await completarHuellas(db, config.dirSubidas, tiendaId);
      const { resumen, errores: erroresBase, idsGenerados } = await previsualizar(db, tiendaId, productos, await limitesDeTienda(db, tiendaId));
      const filasConError = new Set(erroresFormato.map((e) => e.fila));
      const errores = [
        ...erroresFormato,
        ...erroresFotos,
        ...erroresBase.filter((e) => !filasConError.has(e.fila)),
      ].sort((a, b) => a.fila - b.fila);

      await descartarPendiente(req, config);
      if (errores.length === 0 && productos.length > 0) {
        await mkdir(config.dirImportaciones, { recursive: true });
        await borrarPendientesViejos(config.dirImportaciones);
        const carpeta = await guardarPendiente(config.dirImportaciones, tiendaId, { excel: req.file.buffer, fotosPorFila });
        req.session.importacion = { carpeta, nombreOriginal: req.file.originalname, sinId: sinId.length > 0 };
      }

      res.render('admin/vista-previa', {
        nombreArchivo: req.file.originalname,
        resumen,
        errores,
        vacio: productos.length === 0 && errores.length === 0,
        // Si faltan IDs, no se puede confirmar sin que la persona acepte que se generen.
        idsGenerados: errores.length === 0 ? idsGenerados : [],
        faltaColumnaId,
      });
    },
  );

  router.post('/importar/confirmar', verificarCsrf, async (req, res) => {
    const pendiente = req.session.importacion;
    if (!pendiente?.carpeta) {
      // Sin importación, o una guardada con el formato anterior a las fotos ({ archivo }): hay que subirla de nuevo.
      await descartarPendiente(req, config);
      req.session.aviso = { tipo: 'error', texto: SIN_PENDIENTE };
      return res.redirect('/admin/importar');
    }
    // Filas sin ID: el servidor exige que la persona haya aceptado generarlos (no alcanza con que el botón no se vea).
    if (pendiente.sinId && req.body.generarIds !== '1') {
      req.session.aviso = { tipo: 'error', texto: 'El archivo tiene filas sin ID. Aceptá que los generemos, o completá la columna ID y subilo de nuevo.' };
      return res.redirect('/admin/importar');
    }
    delete req.session.importacion;
    const { tiendaId } = req.session.usuario;
    const guardadas = [];
    let aplicada = false;

    try {
      // La carpeta se borra apenas se lee, antes de responder: pase lo que pase, ya no se va a usar.
      let leida;
      try {
        leida = await leerPendiente(config.dirImportaciones, pendiente.carpeta);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        req.session.aviso = { tipo: 'error', texto: SIN_PENDIENTE };
        return res.redirect('/admin/importar');
      } finally {
        await borrarPendiente(config.dirImportaciones, pendiente.carpeta);
      }
      const { productos, errores: erroresFormato } = interpretarHoja(await leerExcel(leida.excel));
      if (erroresFormato.length > 0) throw new ErrorDeImportacion(erroresFormato);
      asignarFotos(productos, leida.fotosPorFila);
      await completarHuellas(db, config.dirSubidas, tiendaId);
      const limites = await limitesDeTienda(db, tiendaId);
      const { errores, fotosAGuardar } = await previsualizar(db, tiendaId, productos, limites);
      if (errores.length > 0) throw new ErrorDeImportacion(errores);

      // Los archivos se escriben antes de la transacción; si algo falla, se borran.
      const archivos = new Map();
      for (const foto of fotosAGuardar) {
        const archivo = await guardarImagen(config.dirSubidas, tiendaId, foto.contenido);
        guardadas.push(archivo);
        archivos.set(claveFoto(foto.slug, foto.huella), archivo);
      }
      const resumen = await aplicarImportacion(db, tiendaId, productos, archivos, limites);
      aplicada = true;
      // Si entre medio el producto ya recibió esa foto, su archivo quedó sin usar.
      const usado = db.prepare('SELECT 1 FROM producto_fotos WHERE tienda_id = ? AND archivo = ?');
      for (const archivo of guardadas) {
        if (!(await usado.get(tiendaId, archivo))) await borrarImagen(config.dirSubidas, tiendaId, archivo);
      }

      req.session.aviso = { tipo: 'ok', texto: textoResumen(resumen) };
      res.redirect('/admin/productos');
    } catch (error) {
      if (!aplicada) for (const archivo of guardadas) await borrarImagen(config.dirSubidas, tiendaId, archivo);
      // Puede pasar si entre la vista previa y la confirmación cambió algo en la tienda.
      if (!(error instanceof ErrorDeImportacion)) throw error;
      res.status(422).render('admin/vista-previa', {
        nombreArchivo: pendiente.nombreOriginal,
        resumen: null,
        errores: error.errores,
        vacio: false,
        idsGenerados: [],
        faltaColumnaId: false,
      });
    }
  });

  router.get('/diseno', (req, res) => mostrarDiseno(req, res));

  router.post('/diseno', conImagenes(recibirImagenes.single('logo')), verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const { ajustes: basicos, errores: erroresBasicos } = validarAjustes(req.body);
    // Lo que depende del plan: lo que el plan no incluye se ignora aunque llegue en el formulario.
    const { funciones } = await datosDeDiseno(db, tiendaId);
    const guardados = await leerAjustes(db, tiendaId);
    const { ajustes: avanzados, errores: erroresAvanzados } = validarAvanzados(req.body, funciones, guardados);
    let ajustes = { ...basicos, ...avanzados };
    let errores = { ...erroresBasicos, ...erroresAvanzados };
    // Con otro diseño en uso, el manual está desactivado: solo se guarda lo que es de la tienda (logo, catálogo, sobre, contacto), nunca el diseño.
    if (modoDe(guardados) !== 'manual') {
      const deLaTienda = (objeto) => Object.fromEntries(Object.entries(objeto).filter(([clave]) => !esDeDiseno(clave)));
      ajustes = deLaTienda(ajustes);
      errores = deLaTienda(errores);
    }
    if (Object.keys(errores).length > 0) {
      if (req.file) errores.logo = 'Revisá los otros campos y volvé a elegir el logo.';
      return mostrarDiseno(req, res, { valores: req.body, errores, status: 400 });
    }

    const logoAnterior = (await leerAjustes(db, tiendaId)).logo;
    let logo = req.body.quitarLogo ? null : logoAnterior;
    if (req.file) {
      try {
        logo = await guardarImagen(config.dirSubidas, tiendaId, req.file.buffer, { perfil: 'logo' });
      } catch (error) {
        if (!(error instanceof ErrorDeImagen)) throw error;
        return mostrarDiseno(req, res, { valores: req.body, errores: { logo: error.message }, status: 400 });
      }
    }
    await actualizarAjustes(db, tiendaId, { ...ajustes, logo });
    // Las casillas sin marcar no viajan en el formulario: por eso viene un campo que avisa que esa sección se envió.
    if (req.body.menuCategoriasEnviado === '1') await guardarCategoriasEnMenu(db, tiendaId, req.body.menuCategorias ?? []);
    if (logo !== logoAnterior) await borrarImagen(config.dirSubidas, tiendaId, logoAnterior);

    req.session.aviso = { tipo: 'ok', texto: 'Listo, guardamos los cambios. Ya se ven en tu tienda.' };
    res.redirect('/admin/diseno');
  });

  // Archivos para el CSS propio (imágenes y tipografías). Los pide el JavaScript de Diseño y responden JSON; el CSS en sí no se sube: el
  // navegador lo lee y lo pone en el campo, y se guarda con el formulario como cualquier otro texto (y pasa por la misma validación).
  const conRecurso = (req, res, next) =>
    recibirRecurso(req, res, (error) => {
      if (!(error instanceof multer.MulterError)) return next(error);
      const texto = error.code === 'LIMIT_FILE_SIZE' ? `El archivo pesa demasiado (hasta ${TAMANO_MAXIMO_RECURSO / 1024 / 1024} MB).` : 'No pudimos recibir el archivo. Probá de nuevo.';
      res.status(400).json({ error: texto });
    });
  const exigirCssPropio = async (req, res, next) => {
    const { funciones } = await datosDeDiseno(db, req.session.usuario.tiendaId);
    if (!funciones.includes('css')) return res.status(403).json({ error: 'Tu plan no incluye el CSS propio.' });
    next();
  };

  // "Descargar plantilla": el HTML de la tienda tal como se ve hoy, en un .zip, para escribir un CSS propio que coincida (ver plantilla-css.js).
  router.get('/diseno/plantilla.zip', async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const volver = (texto) => {
      req.session.aviso = { tipo: 'error', texto };
      res.redirect('/admin/diseno');
    };
    if (!(await datosDeDiseno(db, tiendaId)).funciones.includes('css')) return volver('Tu plan no incluye el CSS propio.');
    if (!vidriera) return volver('La plantilla no está disponible en este momento.');
    const tienda = await buscarTienda(db, tiendaId);
    let zip;
    try {
      zip = await generarPlantillaDeCss({ db, vidriera, req, res, tienda, origen: urlPublicaDeTienda(req, config, tienda), cssPropio: (await leerAjustes(db, tiendaId)).cssPropio, recursos: await listarRecursos(config.dirSubidas, tiendaId) });
    } catch (error) {
      console.error('No se pudo armar la plantilla:', error);
      return volver('No pudimos armar la plantilla. Probá de nuevo en un momento.');
    }
    res.set('Cache-Control', 'no-store').attachment(`plantilla-${tienda.slug}.zip`).send(zip);
  });

  router.post('/diseno/recursos', conRecurso, verificarCsrfJson, exigirCssPropio, async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Elegí un archivo.' });
    try {
      const recurso = await guardarRecurso(config.dirSubidas, req.session.usuario.tiendaId, { buffer: req.file.buffer, nombreOriginal: req.file.originalname });
      res.status(201).json({ recurso });
    } catch (error) {
      if (!(error instanceof ErrorDeRecurso)) throw error;
      res.status(400).json({ error: error.message });
    }
  });

  router.post('/diseno/recursos/:archivo/borrar', verificarCsrfJson, exigirCssPropio, async (req, res) => {
    const borrado = await borrarRecurso(config.dirSubidas, req.session.usuario.tiendaId, req.params.archivo);
    if (!borrado) return res.status(404).json({ error: 'Ese archivo ya no está.' });
    res.json({ ok: true });
  });

  // Pasa la tienda a usar otro diseño (manual, dinámico o la maqueta que ya usó): ver diseno-activo.js. Las maquetas nuevas se eligen en su pantalla.
  router.post('/diseno/activar', verificarCsrf, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const modo = String(req.body.modo ?? '');
    const volver = (tipo, texto) => {
      req.session.aviso = { tipo, texto };
      res.redirect(esModo(modo) ? MODOS[modo].ruta : '/admin/diseno');
    };
    if (!esModo(modo)) return volver('error', 'Ese diseño no existe.');
    if (!modoPermitido(modo, (await datosDeDiseno(db, tiendaId)).funciones)) return volver('error', `Tu plan no incluye el ${MODOS[modo].titulo.toLowerCase()}.`);
    const resultado = await activarDiseno(db, tiendaId, modo);
    if (resultado.error) return volver('error', 'Todavía no usaste ninguna maqueta: elegí una lista y tocá "Usar este diseño".');
    const otros = Object.keys(MODOS).filter((m) => m !== modo).map((m) => MODOS[m].titulo.toLowerCase());
    volver('ok', resultado.cambio ? `Listo: tu tienda ahora usa el ${MODOS[modo].titulo.toLowerCase()}. El ${otros.join(' y el ')} quedaron desactivados, con lo que tenían guardado.` : `Tu tienda ya usa el ${MODOS[modo].titulo.toLowerCase()}.`);
  });

  router.post(
    '/diseno/banners',
    conImagenes(recibirImagenes.fields([{ name: 'imagen', maxCount: 1 }, { name: 'imagenMovil', maxCount: 1 }])),
    verificarCsrf,
    async (req, res) => {
      const { tiendaId } = req.session.usuario;
      const volverConError = (texto) => {
        req.session.aviso = { tipo: 'error', texto, seccion: 'banners' };
        res.redirect('/admin/diseno#banners');
      };

      const { maxBanners } = await limitesDeTienda(db, tiendaId);
      if ((await listarBanners(db, tiendaId)).length >= maxBanners) {
        return volverConError(
          maxBanners === 0
            ? `Tu plan no incluye banners.${ampliarPlan(config)}`
            : `Podés tener hasta ${maxBanners} banners. Borrá alguno para agregar otro.${maxBanners < MAX_BANNERS ? ampliarPlan(config) : ''}`,
        );
      }
      const imagen = req.files?.imagen?.[0];
      const imagenMovil = req.files?.imagenMovil?.[0];
      if (!imagen && !imagenMovil) return volverConError('Elegí la imagen del banner (para PC, para celular o las dos).');
      const enlace = validarEnlace(req.body.enlace);
      if (enlace.error) return volverConError(`Link del banner: ${enlace.error}`);
      const textoAlternativo = String(req.body.textoAlternativo ?? '').trim().slice(0, 150);

      // El recortador del panel manda qué parte de cada imagen se ve en la tienda. Sin JavaScript no hay recortes y la imagen
      // se guarda entera. Con una sola imagen, el banner es solo de esa pantalla; con las dos, es uno para las dos pantallas.
      const recorteComputadora = leerRecorte(req.body.recorteComputadora);
      const recorteCelular = leerRecorte(req.body.recorteCelular);
      const pantalla = imagen && imagenMovil ? 'todas' : imagen ? 'pc' : 'celular';

      const guardadas = [];
      try {
        for (const [archivo, perfil, recorte] of imagen
          ? [[imagen, 'banner', recorteComputadora], [imagenMovil, 'bannerMovil', recorteCelular]]
          : [[imagenMovil, 'bannerMovil', recorteCelular]]) {
          if (archivo) guardadas.push(await guardarImagen(config.dirSubidas, tiendaId, archivo.buffer, { perfil, recorte }));
        }
      } catch (error) {
        if (!(error instanceof ErrorDeImagen)) throw error;
        for (const archivo of guardadas) await borrarImagen(config.dirSubidas, tiendaId, archivo);
        return volverConError(error.message);
      }
      await agregarBanner(db, tiendaId, {
        imagen: guardadas[0],
        imagenMovil: guardadas[1] ?? null,
        pantalla,
        enlace: enlace.valor,
        textoAlternativo,
      });
      req.session.aviso = { tipo: 'ok', texto: 'Agregamos el banner.', seccion: 'banners' };
      res.redirect('/admin/diseno#banners');
    },
  );

  router.post('/diseno/banners/:id/:accion', verificarCsrf, async (req, res, next) => {
    const { tiendaId } = req.session.usuario;
    const id = Number(req.params.id);
    const { accion } = req.params;
    if (accion === 'subir' || accion === 'bajar') {
      await moverBanner(db, tiendaId, id, accion === 'subir' ? -1 : 1);
    } else if (accion === 'borrar') {
      const borrado = await borrarBanner(db, tiendaId, id);
      if (borrado) {
        await borrarImagen(config.dirSubidas, tiendaId, borrado.imagen);
        await borrarImagen(config.dirSubidas, tiendaId, borrado.imagenMovil);
        req.session.aviso = { tipo: 'ok', texto: 'Borramos el banner.', seccion: 'banners' };
      }
    } else {
      return next();
    }
    res.redirect('/admin/diseno#banners');
  });

  return router;
}

// Borra la importación que esperaba confirmación. Las de antes de las fotos eran un .xlsx suelto ({ archivo }).
async function descartarPendiente(req, config) {
  const pendiente = req.session.importacion;
  if (!pendiente) return;
  delete req.session.importacion;
  const nombre = pendiente.carpeta ?? pendiente.archivo;
  if (nombre) await borrarPendiente(config.dirImportaciones, nombre);
}
