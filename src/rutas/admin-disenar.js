// El editor de la página: "Diseñar" (/admin/disenar). El cliente arma la página de inicio de su tienda con bloques (ver portada.js) —los arrastra, agrega y quita— y cambia desde la
// misma pantalla los colores, la letra, la cabecera, la franja de anuncios, el pie, el catálogo y las tarjetas (ver diseno-editor.js). La cabecera va siempre arriba y el pie siempre
// abajo, así que no son bloques. Es la función "Diseño dinámico" del plan: sin ella la pantalla explica qué falta y nada se guarda, aunque se arme el pedido a mano. Cada ajuste de
// estilo, además, sigue la función del plan que lo desbloquea (colores, tipografías, pie...): lo que el plan no incluye se muestra bloqueado y el servidor lo ignora.
import express from 'express';
import multer from 'multer';
import { verificarCsrf, verificarCsrfJson } from '../csrf.js';
import { buscarTienda } from '../tiendas.js';
import { leerMarca } from '../marca.js';
import { agregarBanner, borrarBanner, cambiarImagenMovil, leerAjustes, listarBanners, moverBanner, validarEnlace } from '../diseno.js';
import { ampliarPlan, limitesDeTienda } from '../limites.js';
import { planDeDiseno } from '../plataforma.js';
import { ErrorDeImagen, TAMANO_MAXIMO_IMAGEN, PROPORCION_BANNER, borrarImagen, guardarImagen, urlImagen, urlMiniatura } from '../imagenes.js';
import { BLOQUES, MAX_BLOQUES, RECETAS, SECCIONES, ZONA_HORARIA, categoriasDeBloques, imagenesDeBloque, imagenesDeBloques, normalizarBloques, validarColoresDeBloques } from '../portada.js';
import { paletasParaElEditor, plantillasParaElEditor } from '../plantillas-diseno.js';
import { aplanar, arbolCategoriasAdmin } from '../categorias.js';
import { esquemaParaElEditor, estiloParaElEditor, limpiarEstiloEnviado, validarEstilo } from '../diseno-editor.js';
import { deshacerPortada, esImagenDeLaTienda, guardarDiseno, leerPortada, subirImagenDelEditor } from '../portada-editor.js';
import { icono } from '../util/iconos.js';
import { MODOS, estadoDelDiseno, modoDe } from '../diseno-activo.js';

const MEGAS = TAMANO_MAXIMO_IMAGEN / 1024 / 1024;

// Para meter datos en la página sin que nada pueda cerrar la etiqueta <script> (el JSON va dentro de una).
const aJson = (valor) => JSON.stringify(valor).replace(/</g, '\\u003c');

// Lo que el editor necesita saber de cada tipo de bloque (sin funciones: va como JSON a la página).
const catalogoParaElEditor = () =>
  Object.fromEntries(
    Object.entries(BLOQUES).map(([tipo, b]) => [tipo, { titulo: b.titulo, ayuda: b.ayuda, icono: b.icono, seccion: b.seccion, maximo: b.maximo, obligatorio: Boolean(b.obligatorio), campos: b.campos }]),
  );

// Las categorías de la tienda para elegir en un bloque (la de "Productos de una categoría"), en el orden del árbol y con su camino ("Ropa › Remeras").
async function categoriasParaElEditor(db, tiendaId) {
  const lista = aplanar(await arbolCategoriasAdmin(db, tiendaId));
  const nombres = new Map(lista.map((c) => [c.id, c]));
  const camino = (c) => (c.padreId && nombres.has(c.padreId) ? `${camino(nombres.get(c.padreId))} › ${c.nombre}` : c.nombre);
  return lista.map((c) => ({ id: String(c.id), nombre: camino(c), productos: Number(c.productos) }));
}

// Las categorías que eligieron los bloques y que ya no son de la tienda (borradas, o de otra): para no guardarlas.
async function categoriasAjenas(db, tiendaId, bloques) {
  const pedidas = [...categoriasDeBloques(bloques)];
  if (pedidas.length === 0) return new Set();
  const propias = new Set((await db.prepare('SELECT id FROM categorias WHERE tienda_id = ?').all(tiendaId)).map((f) => Number(f.id)));
  return new Set(pedidas.filter((id) => !propias.has(id)));
}

// Los banners de la tienda como los necesita el editor: dónde está su imagen (y la de celular, si tiene otra), a dónde llevan y su texto.
const bannersParaElEditor = (tiendaId, banners) =>
  banners.map((b) => ({ id: b.id, url: urlImagen(tiendaId, b.imagen), urlMovil: urlImagen(tiendaId, b.imagenMovil), pantalla: b.pantalla, enlace: b.enlace, textoAlternativo: b.textoAlternativo }));

// Un JSON que llegó en un campo de un formulario: lo que sea que haya adentro, o undefined si no se puede leer.
function leerJson(texto) {
  try {
    return JSON.parse(String(texto ?? ''));
  } catch {
    return undefined;
  }
}

// Lo que se agrega a la página de la vista previa: sin links ni formularios vivos (adentro del recuadro no tiene que ir a ningún lado), y nada más.
const SCRIPT_DE_VISTA_PREVIA =
  "<script>document.addEventListener('click',function(e){if(e.target.closest('a[href],form button,form input[type=submit]'))e.preventDefault()},true);document.addEventListener('submit',function(e){e.preventDefault()},true)</script>";

export function rutasAdminDisenar({ db, config, vidriera = null }) {
  const router = express.Router();
  const recibirImagen = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: 1 } }).single('imagen');

  // Un banner nuevo puede traer la imagen de la computadora ('imagen') y, opcional, la del celular ('imagenMovil').
  const recibirImagenesDeBanner = multer({ storage: multer.memoryStorage(), limits: { fileSize: TAMANO_MAXIMO_IMAGEN, files: 2 } }).fields([{ name: 'imagen', maxCount: 1 }, { name: 'imagenMovil', maxCount: 1 }]);

  // Corre multer y, si la imagen es muy grande o viene mal, responde JSON con el error (los pedidos del editor son de JavaScript, no de formularios).
  const conMulter = (recibir) => (req, res, next) =>
    recibir(req, res, (error) => {
      if (error instanceof multer.MulterError) {
        return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? `La imagen pesa más de ${MEGAS} MB. Achicala y probá de nuevo.` : 'No pudimos recibir la imagen.' });
      }
      next(error);
    });
  const imagenes = conMulter(recibirImagen);
  const imagenesDeBanner = conMulter(recibirImagenesDeBanner);

  const volver = (req, res, tipo, texto) => {
    req.session.aviso = { tipo, texto };
    res.redirect('/admin/disenar');
  };
  // Diseñar es el diseño dinámico: con otro diseño en uso (el manual o una maqueta) está desactivado y no guarda nada (ver diseno-activo.js).
  const desactivado = async (tiendaId) => {
    const modo = modoDe(await leerAjustes(db, tiendaId));
    return modo === 'dinamico' ? null : `Diseñar está desactivado: tu tienda usa el ${MODOS[modo].titulo.toLowerCase()}. Para cambiarlo desde acá, primero usá el diseño dinámico.`;
  };
  // Para las acciones: sin la función en el plan, o con otro diseño en uso, vuelve a la pantalla (que explica qué falta) con un aviso.
  async function conPlan(req, res, siguiente) {
    const plan = await planDeDiseno(db, req.session.usuario.tiendaId);
    if (!plan.puede.portada) return volver(req, res, 'error', 'Tu plan no incluye el diseño dinámico.');
    const motivo = await desactivado(req.session.usuario.tiendaId);
    if (motivo) return volver(req, res, 'error', motivo);
    return siguiente(plan);
  }

  // La pantalla. `bloques`, `estilo` y los errores son los de un guardado que no pasó (para no perder lo que el cliente estaba armando).
  async function mostrar(req, res, { bloques = null, estilo = null, errores = [], erroresEstilo = {}, status = 200 } = {}) {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(status).render('admin/disenar', { seccionActual: 'diseno', plan, datos: null });
    const [portada, ajustes, tienda, banners, limites, categorias, marca] = await Promise.all([
      leerPortada(db, tiendaId),
      leerAjustes(db, tiendaId),
      buscarTienda(db, tiendaId),
      listarBanners(db, tiendaId),
      limitesDeTienda(db, tiendaId),
      categoriasParaElEditor(db, tiendaId),
      leerMarca(db, tiendaId),
    ]);
    // Qué diseño usa la tienda: con otro en uso, el editor no se abre (la pantalla lo explica y ofrece usar este).
    const diseno = await estadoDelDiseno(db, tiendaId, { ajustes, funciones: plan.funciones });
    if (diseno.activo !== 'dinamico') return res.status(status).render('admin/disenar', { seccionActual: 'diseno', plan, datos: null, diseno });
    const guardadoEstilo = estiloParaElEditor(ajustes);
    const bloquesEnPantalla = bloques ?? portada.bloques;
    const estiloEnPantalla = { ...guardadoEstilo, ...(estilo ?? {}) };
    // Dónde está cada imagen que se ve en el editor: las de los bloques (miniatura) y el logo.
    const urlsImagenes = Object.fromEntries([...imagenesDeBloques(bloquesEnPantalla)].map((archivo) => [archivo, urlMiniatura(tiendaId, archivo, 'm')]));
    for (const logo of new Set([estiloEnPantalla.logo, guardadoEstilo.logo])) if (logo) urlsImagenes[logo] = urlImagen(tiendaId, logo);
    const datos = {
      catalogo: catalogoParaElEditor(),
      secciones: SECCIONES,
      // Lo que se arma con un toque: bloques ya diseñados, portadas enteras por rubro y combinaciones de colores (ver plantillas-diseno.js).
      recetas: RECETAS,
      plantillas: plantillasParaElEditor(),
      paletas: paletasParaElEditor(),
      categorias,
      // Los colores del kit de marca, para tenerlos a mano en cada selector de color.
      marca: { colorPrincipal: marca.colorPrincipal, colorSecundario: marca.colorSecundario, colorAcento: marca.colorAcento },
      zonaHoraria: ZONA_HORARIA,
      esquema: esquemaParaElEditor(),
      bloques: bloquesEnPantalla,
      // Lo que hay guardado: si el último guardado no pasó, lo que se está armando sigue contando como cambios sin guardar.
      guardados: portada.bloques,
      estilo: estiloEnPantalla,
      guardadoEstilo,
      errores,
      erroresEstilo,
      plan: { puede: plan.puede, incluyen: plan.incluyen, titulos: Object.fromEntries(Object.entries(plan.catalogo).map(([clave, funcion]) => [clave, funcion.titulo])) },
      maxBloques: MAX_BLOQUES,
      tiendaId,
      maxMegas: MEGAS,
      rutaImagen: '/admin/disenar/imagen',
      rutaVista: '/admin/disenar/vista',
      tienda: { nombre: tienda.nombre },
      // Los banners se cargan, ordenan y borran desde acá al instante (no esperan al botón de guardar): son de la tienda, no de la portada que se está armando.
      banners: bannersParaElEditor(tiendaId, banners),
      maxBanners: limites.maxBanners,
      rutaBanners: '/admin/disenar/banners',
      proporcionBanner: PROPORCION_BANNER,
      enlaceBanners: '/admin/diseno#banners',
      hayAnterior: Boolean(portada.anterior),
      urlsImagenes,
      iconos: Object.fromEntries(
        [
          'mover', 'arriba', 'abajo', 'cerrar', 'mas', 'basura', 'candado', 'imagen', 'lapiz', 'lupa', 'bolsa', 'menu', 'instagram', 'facebook', 'tiktok', 'mail', 'ubicacion',
          'telefono', 'reloj', 'check', 'derecha', 'izquierda', 'paleta', 'campana', 'tienda', 'pantalla', 'estrella', 'etiqueta', 'carpeta', 'grafico', 'whatsapp', 'menos', 'camion',
          'tarjeta', 'refrescar', 'escudo', 'chat', 'regalo', 'corazon', 'hoja', 'grilla', 'play', 'pregunta', 'rayo', 'lista', 'columnas', 'copiar', 'ojo', 'ojo-tachado', 'deshacer',
          'rehacer', 'plantilla', 'varita', 'calendario', 'teclado', 'pincel', 'alerta',
        ].map((nombre) => [nombre, icono(nombre, { tamano: 18 })]),
      ),
    };
    res.status(status).render('admin/disenar', { seccionActual: 'diseno', plan, datos, datosJson: aJson(datos), diseno });
  }

  router.get('/disenar', (req, res) => mostrar(req, res));

  // Guardar: la lista de bloques y el estilo llegan como texto (JSON) en dos campos del formulario. Se vuelve a limpiar y validar todo acá: lo que manda el navegador no se confía.
  router.post('/disenar', verificarCsrf, (req, res) =>
    conPlan(req, res, async (plan) => {
      const { tiendaId } = req.session.usuario;
      const lista = leerJson(req.body.bloques);
      // Tiene que ser una lista (puede estar vacía: queda solo el catálogo). Cualquier otra cosa es un pedido roto y no se guarda: si no, un "null" le dejaría la portada vacía.
      if (!Array.isArray(lista)) return volver(req, res, 'error', 'No pudimos leer tu portada. Volvé a cargar la página e intentá de nuevo.');
      // El estilo puede faltar (un pedido de antes del editor de colores): queda todo como estaba. Si viene, tiene que ser un objeto.
      const estiloCrudo = req.body.estilo === undefined ? {} : leerJson(req.body.estilo);
      if (!estiloCrudo || typeof estiloCrudo !== 'object' || Array.isArray(estiloCrudo)) return volver(req, res, 'error', 'No pudimos leer tu diseño. Volvé a cargar la página e intentá de nuevo.');

      const { bloques, errores } = normalizarBloques(lista);
      const actuales = await leerAjustes(db, tiendaId);
      const { ajustes, errores: erroresEstilo, efectivos } = validarEstilo(estiloCrudo, actuales, plan.funciones);

      // El logo: quitarlo, dejar el que está o poner uno que se subió desde acá (un archivo cualquiera, aunque tenga el formato de los nuestros, no).
      const enviado = limpiarEstiloEnviado(estiloCrudo);
      if (Object.hasOwn(enviado, 'logo')) {
        if (enviado.logo === null || enviado.logo === actuales.logo || (await esImagenDeLaTienda(db, tiendaId, enviado.logo))) ajustes.logo = enviado.logo;
        else erroresEstilo.logo = 'Ese logo ya no está: subilo de nuevo';
      }
      // Las imágenes de los bloques tienen que ser de las que se subieron desde acá (todas: la de un bloque de imagen y texto, las seis de una galería...).
      for (const bloque of bloques) {
        for (const [campo, imagen] of imagenesDeBloque(bloque)) {
          if (!(await esImagenDeLaTienda(db, tiendaId, imagen))) errores.push({ id: bloque.id, tipo: bloque.tipo, campo, mensaje: 'Esa imagen ya no está: subila de nuevo' });
        }
      }
      // Las categorías elegidas tienen que ser de la tienda.
      const ajenas = await categoriasAjenas(db, tiendaId, bloques);
      for (const bloque of bloques) {
        if (bloque.tipo === 'coleccion' && ajenas.has(Number(bloque.props.categoria))) errores.push({ id: bloque.id, tipo: bloque.tipo, campo: 'categoria', mensaje: 'Esa categoría ya no existe: elegí otra' });
      }
      // Los colores de los bloques tienen que leerse sobre su fondo (o sobre el de la página, tal como va a quedar).
      errores.push(...validarColoresDeBloques(bloques, { colorPrincipal: efectivos.colorPrincipal, colorFondoPagina: efectivos.colorFondo }));

      if (errores.length > 0 || Object.keys(erroresEstilo).length > 0) return mostrar(req, res, { bloques, estilo: enviado, errores, erroresEstilo, status: 400 });
      const { cambio } = await guardarDiseno({ db, dirSubidas: config.dirSubidas, tiendaId, bloques, ajustes });
      volver(req, res, 'ok', cambio ? 'Listo, guardamos tu diseño. Ya se ve en tu tienda.' : 'No había cambios para guardar.');
    }),
  );

  router.post('/disenar/deshacer', verificarCsrf, (req, res) =>
    conPlan(req, res, async () => {
      const resultado = await deshacerPortada({ db, tiendaId: req.session.usuario.tiendaId, dirSubidas: config.dirSubidas });
      if (resultado.error) return volver(req, res, 'error', 'Todavía no hay una versión anterior para volver.');
      volver(req, res, 'ok', 'Volvimos a la versión anterior de tu diseño. Si querés, tocá de nuevo "Volver a la versión anterior" para dejarlo como estaba.');
    }),
  );

  // ---------- Banners ----------
  // Cargar, ordenar y borrar los banners de bienvenida desde el panel del bloque. Responden JSON con la lista nueva (o { error }). Lo mismo que Diseño, sin el recortador: la imagen se guarda
  // entera (para acomodarla con precisión, Diseño la recorta). Cada cambio vale al instante.
  const respuestaDeBanners = async (res, tiendaId, estado = 200) => res.status(estado).json({ banners: bannersParaElEditor(tiendaId, await listarBanners(db, tiendaId)), maxBanners: (await limitesDeTienda(db, tiendaId)).maxBanners });
  router.post('/disenar/banners', imagenesDeBanner, verificarCsrfJson, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye el diseño dinámico.' });
    const { maxBanners } = await limitesDeTienda(db, tiendaId);
    if ((await listarBanners(db, tiendaId)).length >= maxBanners) {
      return res.status(409).json({ error: maxBanners === 0 ? `Tu plan no incluye banners.${ampliarPlan(config)}` : `Podés tener hasta ${maxBanners} banners. Borrá alguno para agregar otro.${ampliarPlan(config)}` });
    }
    const imagenPc = req.files?.imagen?.[0];
    const imagenCelular = req.files?.imagenMovil?.[0];
    if (!imagenPc && !imagenCelular) return res.status(400).json({ error: 'Elegí la imagen del banner (para PC, para celular o las dos).' });
    const enlace = validarEnlace(req.body.enlace);
    if (enlace.error) return res.status(400).json({ error: `Link del banner: ${enlace.error}` });
    const guardadas = [];
    try {
      // Una sola imagen: el banner es solo de esa pantalla y se guarda como su imagen (con el perfil de esa pantalla). Las dos: un banner para las dos pantallas, cada una con la suya.
      const [archivo, perfil] = imagenPc ? [imagenPc, 'banner'] : [imagenCelular, 'bannerMovil'];
      guardadas.push(await guardarImagen(config.dirSubidas, tiendaId, archivo.buffer, { perfil }));
      if (imagenPc && imagenCelular) guardadas.push(await guardarImagen(config.dirSubidas, tiendaId, imagenCelular.buffer, { perfil: 'bannerMovil' }));
    } catch (error) {
      // Si la segunda imagen no sirve, la primera no queda guardada sin banner.
      for (const archivo of guardadas) await borrarImagen(config.dirSubidas, tiendaId, archivo);
      if (!(error instanceof ErrorDeImagen)) throw error;
      return res.status(422).json({ error: error.message });
    }
    const pantalla = imagenPc && imagenCelular ? 'todas' : imagenPc ? 'pc' : 'celular';
    await agregarBanner(db, tiendaId, { imagen: guardadas[0], imagenMovil: guardadas[1] ?? null, pantalla, enlace: enlace.valor, textoAlternativo: String(req.body.textoAlternativo ?? '').trim().slice(0, 150) });
    respuestaDeBanners(res, tiendaId);
  });
  // Otra imagen para los celulares (de hasta 640 px de ancho, ver portada-banners.ejs): se sube a un banner que ya está, y reemplaza a la que tenía. Se saca con la acción 'quitar-movil'.
  router.post('/disenar/banners/:id/movil', imagenes, verificarCsrfJson, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye el diseño dinámico.' });
    const id = Number(req.params.id);
    const banner = (await listarBanners(db, tiendaId)).find((b) => b.id === id);
    if (!banner) return res.status(404).json({ error: 'Ese banner no existe.' });
    if (banner.pantalla !== 'todas') return res.status(409).json({ error: 'Ese banner es de una sola pantalla: para tener otro en el celular, agregá un banner para celular.' });
    if (!req.file) return res.status(400).json({ error: 'Elegí la imagen para celular.' });
    let archivo;
    try {
      archivo = await guardarImagen(config.dirSubidas, tiendaId, req.file.buffer, { perfil: 'bannerMovil' });
    } catch (error) {
      if (!(error instanceof ErrorDeImagen)) throw error;
      return res.status(422).json({ error: error.message });
    }
    await borrarImagen(config.dirSubidas, tiendaId, await cambiarImagenMovil(db, tiendaId, id, archivo));
    respuestaDeBanners(res, tiendaId);
  });
  router.post('/disenar/banners/:id/:accion', verificarCsrfJson, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye el diseño dinámico.' });
    const id = Number(req.params.id);
    const { accion } = req.params;
    if (!Number.isInteger(id) || !['subir', 'bajar', 'borrar', 'quitar-movil'].includes(accion)) return res.status(404).json({ error: 'Ese banner no existe.' });
    if (accion === 'borrar') {
      const borrado = await borrarBanner(db, tiendaId, id);
      if (!borrado) return res.status(404).json({ error: 'Ese banner no existe.' });
      await borrarImagen(config.dirSubidas, tiendaId, borrado.imagen);
      await borrarImagen(config.dirSubidas, tiendaId, borrado.imagenMovil);
    } else if (accion === 'quitar-movil') {
      const anterior = await cambiarImagenMovil(db, tiendaId, id, null);
      if (anterior === undefined) return res.status(404).json({ error: 'Ese banner no existe.' });
      await borrarImagen(config.dirSubidas, tiendaId, anterior);
    } else {
      await moverBanner(db, tiendaId, id, accion === 'subir' ? -1 : 1);
    }
    respuestaDeBanners(res, tiendaId);
  });

  // La vista previa: la vidriera de verdad, dibujada con lo que el cliente está armando y sin guardarlo. Se limpia igual que al guardar, pero lo que no sirve (un color roto, una
  // imagen que no es suya) no frena nada: queda como estaba. La página se dibuja con el mismo código que la tienda (le pide la portada a `vidriera`), así que lo que se ve es lo que va a ver el visitante.
  router.post('/disenar/vista', verificarCsrfJson, async (req, res, next) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye el diseño dinámico.' });
    const motivo = await desactivado(tiendaId);
    if (motivo) return res.status(409).json({ error: motivo });
    const lista = leerJson(req.body.bloques);
    const estiloCrudo = req.body.estilo === undefined ? {} : leerJson(req.body.estilo);
    if (!vidriera) return res.status(501).json({ error: 'La vista previa no está disponible.' });
    if (!Array.isArray(lista) || !estiloCrudo || typeof estiloCrudo !== 'object' || Array.isArray(estiloCrudo)) return res.status(400).json({ error: 'No pudimos leer tu diseño.' });

    const { bloques } = normalizarBloques(lista);
    const actuales = await leerAjustes(db, tiendaId);
    const { ajustes } = validarEstilo(estiloCrudo, actuales, plan.funciones);
    const enviado = limpiarEstiloEnviado(estiloCrudo);
    if (Object.hasOwn(enviado, 'logo') && (enviado.logo === null || enviado.logo === actuales.logo || (await esImagenDeLaTienda(db, tiendaId, enviado.logo)))) ajustes.logo = enviado.logo;
    for (const bloque of bloques) {
      for (const [campo, imagen] of imagenesDeBloque(bloque)) if (!(await esImagenDeLaTienda(db, tiendaId, imagen))) bloque.props[campo] = '';
    }
    const ajenas = await categoriasAjenas(db, tiendaId, bloques);
    for (const bloque of bloques) if (ajenas.has(Number(bloque.props.categoria))) bloque.props.categoria = '';

    // Se le pide la portada a la vidriera como si fuera un pedido de la tienda: su dirección y su portada de prueba.
    req.tienda = await buscarTienda(db, tiendaId);
    req.vistaPrevia = { ajustes, bloques };
    req.method = 'GET';
    req.url = '/';
    const enviar = res.send.bind(res);
    res.send = (cuerpo) => enviar(typeof cuerpo === 'string' ? cuerpo.replace('</head>', `${SCRIPT_DE_VISTA_PREVIA}</head>`) : cuerpo);
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
    vidriera(req, res, next);
  });

  // Una imagen de Diseñar (la de un bloque o el logo): se sube apenas se elige (antes de guardar) y responde JSON con el nombre del archivo y su dirección.
  router.post('/disenar/imagen', imagenes, verificarCsrfJson, async (req, res) => {
    const { tiendaId } = req.session.usuario;
    const plan = await planDeDiseno(db, tiendaId);
    if (!plan.puede.portada) return res.status(403).json({ error: 'Tu plan no incluye el diseño dinámico.' });
    const motivo = await desactivado(tiendaId);
    if (motivo) return res.status(409).json({ error: motivo });
    if (!req.file) return res.status(400).json({ error: 'Elegí una imagen.' });
    const esLogo = req.body.uso === 'logo';
    try {
      const resultado = await subirImagenDelEditor({ db, dirSubidas: config.dirSubidas, tiendaId, buffer: req.file.buffer, perfil: esLogo ? 'logo' : 'foto' });
      if (resultado.error) return res.status(409).json({ error: 'Ya subiste muchas imágenes. Probá de nuevo en un rato o sacá bloques que no uses.' });
      res.json({ archivo: resultado.archivo, url: esLogo ? urlImagen(tiendaId, resultado.archivo) : urlMiniatura(tiendaId, resultado.archivo, 'm'), urlGrande: urlImagen(tiendaId, resultado.archivo) });
    } catch (error) {
      if (!(error instanceof ErrorDeImagen)) throw error;
      res.status(422).json({ error: error.message });
    }
  });

  return router;
}
