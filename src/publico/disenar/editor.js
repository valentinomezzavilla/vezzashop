// El editor de la página (Diseñar, /admin/disenar). Todo lo que se arma vive acá, en el navegador, hasta que se toca "Guardar": ahí la lista de bloques y el estilo (colores, letra, cabecera,
// pie...) viajan como JSON en el formulario y el servidor los vuelve a validar (src/portada.js, src/diseno-editor.js). Los datos de la página (el catálogo de bloques, el esquema de los ajustes,
// la portada y el estilo actuales, los íconos) llegan en un <script type="application/json">.
//
//  - Los bloques se ordenan arrastrando (mouse, dedo o lápiz), con los botones de subir y bajar, o con las flechas del teclado sobre el asa. Se suman desde la lista de la izquierda y se quitan con la cruz.
//  - La cabecera (con la franja de anuncios) y el pie no son bloques: están dibujados fijos arriba y abajo. Se eligen con un toque para cambiar sus colores y su aspecto, igual que toda la página.
//  - Las propiedades de lo elegido (a la derecha) salen de los campos de cada cosa, así un campo o un bloque nuevo no necesita código acá (ver paneles.js y campos.js).
//  - Cada bloque se duplica, se oculta sin borrarlo, copia su diseño a otro o toma un estilo rápido. La lista de la izquierda trae, además, bloques ya diseñados (recetas) y
//    las plantillas arman la portada entera con un toque. Todo se deshace y se rehace (Ctrl+Z, Ctrl+Y) y la portada se mira como en la computadora o como en el celular.
import { cargarHojas, crearIcono, el, unaVezPorCuadro } from './dom.js';
import { iniciarArrastre } from './arrastre.js';
import { iniciarVista } from './vista.js';
import { dibujarCabecera, dibujarPie, tarjetaDeBloque } from './lienzo.js';
import { controlDeColorPrincipal, panelDeBloque, panelDeElemento, refrescarAvisosDeDiseno, refrescarContrastes } from './paneles.js';
import { hojasDeFuente, temaDe } from './tema.js';
import { dibujarPaleta as dibujarListaDeBloques, filtrarPaleta } from './paleta.js';
import { hojasDePlantillas, tarjetasDePlantillas } from './plantillas.js';
import { gamaDesdeColor, modoDeGama, recolorearBloques } from '../gama.js';
import {
  aplicarAjustes,
  arreglarColores,
  bloqueDeReceta,
  cambiosDePaleta,
  copiarDiseno,
  crearHistorial,
  duplicarBloque,
  estilosRapidos,
  pegarDiseno,
  portadaDePlantilla,
  propsNuevas,
} from './acciones.js';

// Las partes de la página que se eligen con un toque (el resto de lo que se cambia está adentro de los bloques del catálogo y de los banners).
const ELEMENTOS_DE_LA_PAGINA = [
  { clave: 'pagina', icono: 'paleta' },
  { clave: 'franja', icono: 'campana' },
  { clave: 'cabecera', icono: 'menu' },
  { clave: 'pie', icono: 'tienda' },
];

function iniciar(raiz, datos) {
  const { catalogo, esquema } = datos;
  const lienzo = raiz.querySelector('[data-lienzo]');
  const lista = raiz.querySelector('[data-lista]');
  const paleta = raiz.querySelector('[data-paleta]');
  const elementos = raiz.querySelector('[data-elementos]');
  const cabecera = raiz.querySelector('[data-cabecera]');
  const pie = raiz.querySelector('[data-pie]');
  const panelCampos = raiz.querySelector('[data-panel-campos]');
  const panelVacio = raiz.querySelector('[data-panel-vacio]');
  const colorRapido = raiz.querySelector('[data-color-principal]');
  const panel = raiz.querySelector('[data-panel]');
  const vacio = raiz.querySelector('[data-vacio]');
  const estadoEl = raiz.querySelector('[data-estado]');
  const campoBloques = raiz.querySelector('[data-bloques-json]');
  const campoEstilo = raiz.querySelector('[data-estilo-json]');
  const anuncios = document.querySelector('[data-anuncios]');
  const token = raiz.querySelector('input[name="_csrf"]').value;
  const cajaPaleta = raiz.querySelector('[data-paleta-caja]');
  const alternarPaleta = raiz.querySelector('[data-paleta-alternar]');
  const pantallaChica = window.matchMedia('(max-width: 1099px)');
  const icono = crearIcono(datos.iconos);
  const buscador = raiz.querySelector('[data-buscar-bloque]');
  const sinResultados = raiz.querySelector('[data-sin-resultados]');
  const botonDeshacer = raiz.querySelector('[data-deshacer]');
  const botonRehacer = raiz.querySelector('[data-rehacer]');
  const aviso = raiz.querySelector('[data-aviso]');
  const dialogoPlantillas = document.querySelector('[data-plantillas-dialogo]');
  const dialogoAtajos = document.querySelector('[data-atajos-dialogo]');
  const botonesPantalla = [...raiz.querySelectorAll('[data-pantalla]')];

  const copiar = (valor) => JSON.parse(JSON.stringify(valor));
  let bloques = copiar(datos.bloques);
  const estilo = copiar(datos.estilo);
  // Lo elegido: un bloque de la portada ({ tipo: 'bloque', id }) o una parte de la página ({ tipo: 'elemento', clave }).
  let seleccion = null;
  // Cómo se mira la portada en el lienzo: 'computadora' o 'celular' (lo que no se ve en esa pantalla queda apagado).
  let pantalla = 'computadora';
  // El diseño copiado de un bloque, para pegarlo en otro: { titulo, diseno }.
  let portapapeles = null;
  // Deshacer y rehacer: antes de cada cambio se guarda cómo estaba todo.
  const historial = crearHistorial();
  // Los errores del último guardado que no pasó: de cada bloque (id -> { campo: mensaje }) y de los ajustes de la tienda (campo -> mensaje).
  const errores = { bloques: {}, estilo: { ...datos.erroresEstilo } };
  for (const e of datos.errores) (errores.bloques[e.id] ??= {})[e.campo ?? ''] = e.mensaje;
  const inicial = JSON.stringify({ bloques: datos.guardados, estilo: datos.guardadoEstilo });
  // La dirección de las imágenes (las que ya estaban vienen del servidor; las que se suben ahora, con su respuesta).
  const urlsDeImagenes = new Map(Object.entries(datos.urlsImagenes ?? {}));
  const urlDeImagen = (archivo) => urlsDeImagenes.get(archivo) ?? `/subidas/${datos.tiendaId}/${archivo}`;

  // ---------- Ayudas ----------

  const anunciar = (texto) => {
    if (anuncios) anuncios.textContent = texto;
  };
  const crearId = () => {
    let id;
    do id = `b${Math.random().toString(36).slice(2, 9)}`;
    while (bloques.some((b) => b.id === id));
    return id;
  };
  const cuantos = (tipo) => bloques.filter((b) => b.tipo === tipo).length;
  const bloquePorId = (id) => bloques.find((b) => b.id === id);
  const bloqueElegido = () => (seleccion?.tipo === 'bloque' ? bloquePorId(seleccion.id) : null);

  // Qué campos se muestran u ocultan según otro campo (por ejemplo, el color del pie solo con el pie "de otro color"): para saber cuándo hay que rearmar el panel.
  const campoQueMuestraOtros = new Set(Object.values(esquema).flatMap((elemento) => elemento.grupos.flatMap((g) => g.campos.flatMap((c) => Object.keys(c.mostrarSi ?? {})))));
  const elementoDeCampo = Object.fromEntries(Object.entries(esquema).flatMap(([clave, elemento]) => elemento.grupos.flatMap((g) => g.campos.map((c) => [c.clave, clave]))));

  function marcarCambios() {
    const sucio = JSON.stringify({ bloques, estilo }) !== inicial;
    // En el celular la barra es angosta: se ve la versión corta (el lector de pantalla siempre dice la larga).
    estadoEl.replaceChildren(
      el('span', { clase: 'estado-largo', texto: sucio ? 'Hay cambios sin guardar' : 'Todo guardado' }),
      el('span', { clase: 'estado-corto', 'aria-hidden': 'true', texto: sucio ? 'Sin guardar' : 'Guardado' }),
    );
    estadoEl.classList.toggle('hay-cambios', sucio);
    raiz.dataset.sucio = sucio ? '1' : '';
    botonDeshacer.disabled = !historial.puedeDeshacer;
    botonRehacer.disabled = !historial.puedeRehacer;
  }

  // Los colores con los que se revisa que los bloques se lean: los de la tienda tal como van a quedar (el principal y el fondo de la página).
  const opcionesDeColor = () => {
    const tema = temaDe(estilo, esquema);
    return { colorPrincipal: tema['--pv-acento'], colorFondoPagina: tema['--pv-fondo'] };
  };

  // ---------- Deshacer y rehacer ----------

  // Cómo está todo ahora, en texto (para volver a esto después).
  const foto = () => JSON.stringify({ bloques, estilo });
  // Antes de cambiar algo: `clave` junta los cambios seguidos de un mismo campo (escribir letra por letra) en uno solo.
  const registrar = (clave = null) => historial.antes(foto(), clave);
  // Hace un cambio de un toque (duplicar, una plantilla, una combinación de colores...) y lo guarda en la historia solo si de verdad cambió algo.
  function conHistoria(cambio) {
    const antes = foto();
    const resultado = cambio();
    if (foto() !== antes) historial.antes(antes);
    return resultado;
  }
  function restaurar(texto) {
    const previo = JSON.parse(texto);
    bloques = previo.bloques;
    for (const clave of Object.keys(estilo)) delete estilo[clave];
    Object.assign(estilo, previo.estilo);
    if (seleccion?.tipo === 'bloque' && !bloquePorId(seleccion.id)) seleccion = null;
    redibujar();
  }
  function deshacer() {
    const previo = historial.deshacer(foto());
    if (!previo) return;
    restaurar(previo);
    avisar('Deshiciste el último cambio.');
  }
  function rehacer() {
    const siguiente = historial.rehacer(foto());
    if (!siguiente) return;
    restaurar(siguiente);
    avisar('Volviste a hacer el cambio.');
  }

  // ---------- Avisos ----------

  // Un aviso abajo de la pantalla, por unos segundos (con un botón para deshacer, si lo que se hizo fue grande). También lo dice el lector de pantalla.
  let tiempoDelAviso = 0;
  function avisar(texto, { conDeshacer = false } = {}) {
    anunciar(texto);
    if (!aviso) return;
    aviso.querySelector('[data-aviso-texto]').textContent = texto;
    aviso.querySelector('[data-aviso-deshacer]').hidden = !conDeshacer;
    aviso.hidden = false;
    clearTimeout(tiempoDelAviso);
    tiempoDelAviso = setTimeout(() => (aviso.hidden = true), conDeshacer ? 9000 : 5000);
  }

  // El tema con el que se dibujan los bocetos: los colores, la letra y las esquinas que se van eligiendo.
  function aplicarTema() {
    for (const [variable, valor] of Object.entries(temaDe(estilo, esquema))) lienzo.style.setProperty(variable, valor);
    cargarHojas(hojasDeFuente(estilo, esquema));
  }

  const ctx = {
    gruposCerrados: new Set(),
    datos,
    catalogo,
    esquema,
    icono,
    estado: () => ({ bloques, estilo, seleccion, errores, pantalla, portapapeles }),
    urlDeImagen,
    anunciar,
    subirImagen,
    cambiarBloque,
    cambiarEstilo,
    token,
    actualizarBanners,
    aplicarGama,
  };

  // Los banners cambiaron (se subió, ordenó o borró uno): el servidor manda la lista nueva.
  function actualizarBanners({ banners, maxBanners }) {
    datos.banners = banners;
    datos.maxBanners = maxBanners;
    redibujar();
  }

  // ---------- Dibujar ----------

  function dibujarLista(enfocar = null) {
    lista.replaceChildren(...bloques.map((bloque, indice) => tarjetaDeBloque(bloque, indice, ctx)));
    vacio.hidden = bloques.length > 1; // el catálogo siempre está
    if (enfocar) {
      const tarjeta = lista.querySelector(`[data-id="${enfocar.id}"]`);
      for (const selector of enfocar.donde) {
        const destino = tarjeta?.querySelector(selector);
        if (destino) {
          destino.focus();
          break;
        }
      }
    }
  }

  function dibujarMarcos() {
    dibujarCabecera(cabecera, ctx);
    dibujarPie(pie, ctx);
  }

  function dibujarPaleta() {
    // Si el foco estaba en un + de la lista, vuelve al mismo (o al primero que se pueda usar) después de dibujarla de nuevo.
    const enfocado = paleta.contains(document.activeElement) ? document.activeElement.closest('[data-tipo]') : null;
    const clave = enfocado ? `[data-tipo="${enfocado.dataset.tipo}"]${enfocado.dataset.receta ? `[data-receta="${enfocado.dataset.receta}"]` : ':not([data-receta])'}` : null;
    dibujarListaDeBloques(paleta, ctx);
    filtrarPaleta(paleta, buscador?.value ?? '', sinResultados);
    if (clave) (paleta.querySelector(`${clave} [data-agregar]:not(:disabled)`) ?? paleta.querySelector('[data-agregar]:not(:disabled)'))?.focus({ preventScroll: true });
    elementos.replaceChildren(
      ...ELEMENTOS_DE_LA_PAGINA.map(({ clave, icono: nombre }) => {
        const elegido = seleccion?.tipo === 'elemento' && seleccion.clave === clave;
        return el('li', {}, el('button', { type: 'button', clase: `paleta-elemento${elegido ? ' seleccionado' : ''}`, 'data-elemento': clave, 'aria-pressed': String(elegido) },
          icono(nombre), el('span', { clase: 'paleta-elemento-texto' }, el('strong', { texto: esquema[clave].titulo }), el('span', { clase: 'ayuda', texto: esquema[clave].ayuda }))));
      }),
    );
  }

  // El color principal que siempre está a la vista (ver controlDeColorPrincipal en paneles.js).
  function dibujarColorPrincipal() {
    if (!colorRapido) return;
    const control = controlDeColorPrincipal(ctx);
    colorRapido.replaceChildren(...(control ? [control] : []));
  }

  function dibujarPanel() {
    const bloque = bloqueElegido();
    const hayElemento = seleccion?.tipo === 'elemento' && esquema[seleccion.clave];
    panelVacio.hidden = Boolean(bloque || hayElemento);
    if (!bloque && !hayElemento) {
      panelCampos.replaceChildren();
      return;
    }
    panelCampos.replaceChildren(...(bloque ? panelDeBloque(bloque, ctx) : panelDeElemento(seleccion.clave, ctx)));
  }

  function redibujar(enfocar = null) {
    aplicarTema();
    dibujarLista(enfocar);
    dibujarMarcos();
    dibujarPaleta();
    dibujarColorPrincipal();
    dibujarPanel();
    marcarCambios();
  }

  // Lo que se ve en el lienzo mientras se cambia un color o un texto de la página: una vez por cuadro de pantalla, aunque el selector de color mande cien cambios por segundo.
  const redibujarLienzo = unaVezPorCuadro(() => {
    aplicarTema();
    dibujarLista();
    dibujarMarcos();
  });

  // Rearma solo el panel (cuando un campo muestra u oculta a otros), dejando el foco donde estaba: en el campo con ese id o, si es una opción, en la elegida de ese grupo.
  function refrescarPanel({ id = '', nombre = '' } = {}) {
    dibujarPanel();
    const destino = (id && document.getElementById(id)) || (nombre && panelCampos.querySelector(`input[name="${nombre}"]:checked`));
    destino?.focus({ preventScroll: true });
  }

  // ---------- Agregar, mover y quitar bloques ----------

  // Solo cuenta en pantallas chicas: en la computadora la lista de bloques está siempre abierta.
  function abrirPaleta(abrir) {
    cajaPaleta.toggleAttribute('data-cerrada', !abrir);
    alternarPaleta.setAttribute('aria-expanded', String(abrir));
  }
  alternarPaleta.addEventListener('click', () => abrirPaleta(cajaPaleta.hasAttribute('data-cerrada')));

  // Suma un bloque vacío de ese tipo o, con `receta`, uno ya diseñado (con sus colores, su fondo y su movimiento).
  function agregar(tipo, indice = null, { enfocar = true, receta = null } = {}) {
    const def = catalogo[tipo];
    // Sin lugar elegido (con el botón +), queda debajo del bloque que se esté mirando; si no hay ninguno, al final.
    if (indice === null) {
      const elegido = bloques.findIndex((b) => b.id === seleccion?.id);
      indice = seleccion?.tipo !== 'bloque' || elegido === -1 ? bloques.length : elegido + 1;
    }
    if (!def || def.obligatorio || cuantos(tipo) >= def.maximo || bloques.length >= datos.maxBloques) return null;
    const diseno = receta ? (datos.recetas ?? []).find((r) => r.clave === receta && r.tipo === tipo) : null;
    registrar();
    const bloque = diseno ? bloqueDeReceta(diseno, catalogo, crearId(), opcionesDeColor()) : { id: crearId(), tipo, props: propsNuevas(catalogo, tipo) };
    bloques.splice(Math.max(0, Math.min(indice, bloques.length)), 0, bloque);
    abrirPaleta(false); // en el celular, que la portada quede a la vista
    seleccionarBloque(bloque.id, { desplazar: true, enfocarCampo: enfocar });
    anunciar(`Agregamos «${diseno?.titulo ?? def.titulo}» en el lugar ${bloques.indexOf(bloque) + 1} de ${bloques.length}. Completalo en Propiedades.`);
    return bloque;
  }

  function mover(id, indice, { enfocar = null } = {}) {
    const desde = bloques.findIndex((b) => b.id === id);
    if (desde === -1) return;
    // Ya está ahí (el primero que se quiere subir, o el último que se quiere bajar): no cambia nada, pero se dice dónde está.
    const hasta = Math.max(0, Math.min(indice, bloques.length - 1));
    if (hasta === desde) {
      anunciar(`«${catalogo[bloques[desde].tipo].titulo}»: lugar ${desde + 1} de ${bloques.length}`);
      return;
    }
    registrar();
    const [bloque] = bloques.splice(desde, 1);
    bloques.splice(hasta, 0, bloque);
    redibujar(enfocar ? { id, donde: enfocar } : null);
    anunciar(`«${catalogo[bloque.tipo].titulo}»: lugar ${hasta + 1} de ${bloques.length}`);
  }

  function quitar(id) {
    const bloque = bloquePorId(id);
    if (!bloque || catalogo[bloque.tipo].obligatorio) return;
    const posicion = bloques.indexOf(bloque);
    registrar();
    bloques.splice(posicion, 1);
    delete errores.bloques[id];
    if (seleccion?.tipo === 'bloque' && seleccion.id === id) seleccion = null;
    redibujar();
    avisar(`Quitamos «${catalogo[bloque.tipo].titulo}».`, { conDeshacer: true });
    lista.children[Math.min(posicion, lista.children.length - 1)]?.querySelector('[data-seleccionar]')?.focus();
  }

  // Una copia del bloque, justo debajo (con todo lo que tiene: textos, fotos y diseño).
  function duplicar(id) {
    const bloque = bloquePorId(id);
    if (!bloque) return;
    const def = catalogo[bloque.tipo];
    if (def.obligatorio) return;
    if (cuantos(bloque.tipo) >= def.maximo || bloques.length >= datos.maxBloques) {
      avisar(bloques.length >= datos.maxBloques ? `Llegaste al máximo de ${datos.maxBloques} bloques.` : `Ya tenés ${def.maximo} de «${def.titulo}», el máximo.`);
      return;
    }
    registrar();
    const copia = duplicarBloque(bloque, crearId());
    bloques.splice(bloques.indexOf(bloque) + 1, 0, copia);
    seleccion = { tipo: 'bloque', id: copia.id };
    redibujar({ id: copia.id, donde: ['[data-seleccionar]'] });
    avisar(`Duplicamos «${def.titulo}»: la copia quedó justo debajo.`, { conDeshacer: true });
  }

  // Ocultar un bloque lo saca de la tienda sin borrarlo (con todo lo que tiene); mostrarlo lo trae de vuelta.
  function alternarOculto(id) {
    const bloque = bloquePorId(id);
    if (!bloque || !catalogo[bloque.tipo].campos.some((c) => c.clave === 'oculto')) return;
    registrar();
    bloque.props.oculto = !bloque.props.oculto;
    redibujar();
    const titulo = catalogo[bloque.tipo].titulo;
    avisar(bloque.props.oculto ? `«${titulo}» quedó oculto: no se ve en tu tienda, pero no lo borramos.` : `«${titulo}» vuelve a verse en tu tienda.`);
  }

  // Copiar el diseño de un bloque (colores, fondo, aire, forma y movimiento) y pegarlo en otro.
  function copiarDisenoDe(bloque) {
    portapapeles = { titulo: catalogo[bloque.tipo].titulo, diseno: copiarDiseno(bloque, catalogo) };
    dibujarPanel();
    avisar(`Copiamos el diseño de «${portapapeles.titulo}». Elegí otro bloque y tocá «Pegar diseño».`);
  }
  function pegarDisenoEn(bloque) {
    if (!portapapeles) return;
    const cambios = conHistoria(() => {
      const n = pegarDiseno(bloque, portapapeles.diseno, catalogo);
      arreglarColores([bloque], opcionesDeColor());
      return n;
    });
    redibujar();
    avisar(cambios ? `Pegamos el diseño de «${portapapeles.titulo}» en «${catalogo[bloque.tipo].titulo}».` : 'Este bloque ya tenía ese mismo diseño.', { conDeshacer: cambios > 0 });
  }

  // Un estilo rápido (sin fondo, suave, recuadro, tu marca, oscuro, degradé) en el bloque elegido: cambia sus colores y su fondo de una vez.
  function aplicarEstiloRapido(bloque, clave) {
    const opcion = estilosRapidos(estilo).find((e) => e.clave === clave);
    if (!opcion) return;
    const campos = new Set(catalogo[bloque.tipo].campos.map((c) => c.clave));
    conHistoria(() => {
      for (const [campo, valor] of Object.entries(opcion.props)) if (campos.has(campo)) bloque.props[campo] = valor;
      arreglarColores([bloque], opcionesDeColor());
    });
    redibujar();
    anunciar(`Estilo «${opcion.titulo}» aplicado.`);
  }

  // Lo que el plan no deja cambiar, dicho con los nombres de las funciones.
  const queFalta = (funciones) =>
    funciones.length ? ` Tu plan no incluye ${funciones.map((f) => `«${datos.plan.titulos?.[f] ?? f}»`).join(' ni ')}: eso quedó como estaba.` : '';

  // Una combinación de colores para toda la tienda (lo que el plan incluye). Los bloques que dejarían de leerse se acomodan solos.
  function aplicarCombinacion(clave) {
    const paleta = datos.paletas?.[clave];
    if (!paleta) return;
    let faltan = [];
    conHistoria(() => {
      faltan = aplicarAjustes(estilo, cambiosDePaleta(paleta), esquema, datos.plan.puede);
      arreglarColores(bloques, opcionesDeColor());
    });
    redibujar();
    avisar(`Listo: tu tienda usa los colores «${paleta.titulo}».${queFalta(faltan)}`, { conDeshacer: true });
  }

  // Un color principal y el sistema arma el resto de la gama (ver publico/gama.js). Los bloques que dejarían de leerse se acomodan solos.
  function aplicarGama(color, modo) {
    const gama = gamaDesdeColor(color, modo);
    if (!gama) return;
    let faltan = [];
    conHistoria(() => {
      faltan = aplicarAjustes(estilo, cambiosDePaleta(gama), esquema, datos.plan.puede);
      arreglarColores(bloques, opcionesDeColor());
    });
    redibujar();
    avisar(`Listo: armamos la gama de tu tienda a partir de tu color principal.${queFalta(faltan)}`, { conDeshacer: true });
  }

  // Una plantilla: arma la portada entera (y, si se pidió, cambia los colores, la letra y las tarjetas). Lo que la tienda ya escribió o subió pasa a los bloques del mismo tipo.
  // `color`: un color principal propio; la plantilla se viste con la gama de ese color (en su mismo modo) en vez de la suya, y sus bloques siguen la gama nueva.
  function aplicarPlantilla(clave, { conEstilo = true, color = null } = {}) {
    let plantilla = datos.plantillas?.[clave];
    if (!plantilla) return;
    const propia = conEstilo && color ? gamaDesdeColor(color, modoDeGama(plantilla.estilo)) : null;
    if (propia) plantilla = { ...plantilla, estilo: { ...plantilla.estilo, ...propia }, bloques: recolorearBloques(plantilla.bloques, plantilla.estilo, propia) };
    const nuevos = new Set();
    const idNuevo = () => {
      let id;
      do id = crearId();
      while (nuevos.has(id));
      nuevos.add(id);
      return id;
    };
    let quitados = [];
    let faltan = [];
    conHistoria(() => {
      const armada = portadaDePlantilla(plantilla, bloques, catalogo, idNuevo);
      quitados = armada.quitados;
      bloques = armada.bloques;
      if (conEstilo) faltan = aplicarAjustes(estilo, plantilla.estilo, esquema, datos.plan.puede);
      arreglarColores(bloques, opcionesDeColor());
    });
    seleccion = null;
    for (const id of Object.keys(errores.bloques)) delete errores.bloques[id];
    redibujar();
    lienzo.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const sacados = quitados.length ? ` Quedaron afuera: ${quitados.map((t) => `«${t}»`).join(', ')}.` : '';
    avisar(`Listo: tu portada usa «${plantilla.titulo}». Tocá cada bloque para poner tus textos y fotos.${sacados}${queFalta(faltan)}`, { conDeshacer: true });
  }

  // ---------- Pantalla: computadora o celular ----------

  function elegirPantalla(valor) {
    pantalla = valor === 'celular' ? 'celular' : 'computadora';
    lienzo.classList.toggle('lienzo-celular', pantalla === 'celular');
    for (const boton of botonesPantalla) boton.setAttribute('aria-pressed', String(boton.dataset.pantalla === pantalla));
    dibujarLista();
    anunciar(pantalla === 'celular' ? 'Ahora ves tu portada como en un celular. Lo que es solo para la computadora queda apagado.' : 'Ahora ves tu portada como en una computadora.');
  }

  // ---------- Elegir y cambiar propiedades ----------

  // En pantallas chicas las propiedades quedan debajo de la portada: se baja hasta ellas (salvo que ya se vea su título).
  function llevarAlPanel() {
    if (!pantallaChica.matches) return;
    const arriba = panel.getBoundingClientRect().top;
    if (arriba < 0 || arriba > window.innerHeight * 0.6) panel.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  const enfocarPrimerCampo = () => panelCampos.querySelector('input:not([type="file"]):not([type="color"]):not([disabled]), textarea:not([disabled])')?.focus({ preventScroll: true });

  function seleccionarBloque(id, { desplazar = false, enfocarCampo = false } = {}) {
    seleccion = { tipo: 'bloque', id };
    redibujar();
    if (desplazar) llevarAlPanel();
    if (enfocarCampo) enfocarPrimerCampo();
  }

  function seleccionarElemento(clave, { desplazar = false } = {}) {
    seleccion = { tipo: 'elemento', clave };
    redibujar();
    if (desplazar) llevarAlPanel();
  }

  // Un campo de un bloque cambió.
  function cambiarBloque(bloque, campo, valor, entrada) {
    registrar(`bloque:${bloque.id}:${campo.clave}`);
    bloque.props[campo.clave] = valor;
    if (errores.bloques[bloque.id]) {
      delete errores.bloques[bloque.id][campo.clave];
      entrada.closest('.campo')?.querySelector('.error-campo')?.setAttribute('hidden', '');
      entrada.removeAttribute('aria-invalid');
    }
    // Una imagen que se sube o se quita cambia lo que muestra el panel: se arma de nuevo. Lo demás se actualiza sin tocar el panel (rearmarlo le sacaría el foco al campo).
    // Ocultar o mostrar un bloque desde su interruptor también cambia los botones de arriba del panel.
    if (campo.tipo === 'imagen' || campo.clave === 'oculto') {
      redibujar();
      if (campo.clave === 'oculto') document.getElementById(entrada.id)?.focus({ preventScroll: true });
      return;
    }
    // Un borde con forma o un fondo de punta a punta solo existen con color de fondo: sin uno, se pone el de la marca (todo en un mismo paso para deshacer) y se dice.
    const pideFondo = (campo.clave === 'forma' && valor !== 'recta') || (campo.clave === 'ancho' && valor === 'completo');
    if (pideFondo && !bloque.props.colorFondo && catalogo[bloque.tipo].campos.some((c) => c.clave === 'colorFondo')) {
      bloque.props.colorFondo = 'marca';
      arreglarColores([bloque], opcionesDeColor());
      redibujar();
      document.getElementById(entrada.id)?.focus({ preventScroll: true });
      avisar('Para que se note, le puse de fondo el color de tu marca. Podés cambiarlo en «Colores y fondo».', { conDeshacer: true });
      return;
    }
    const tarjeta = lista.querySelector(`[data-id="${bloque.id}"]`);
    if (tarjeta) tarjeta.replaceWith(tarjetaDeBloque(bloque, bloques.indexOf(bloque), ctx));
    refrescarContrastes(panelCampos);
    const avisosDiseno = panelCampos.querySelector('[data-avisos-diseno]');
    if (avisosDiseno) refrescarAvisosDeDiseno(avisosDiseno, bloque, ctx);
    marcarCambios();
  }

  // Un ajuste de la tienda cambió (color, letra, texto del pie...).
  function cambiarEstilo(campo, valor, entrada) {
    registrar(`estilo:${campo.clave}`);
    estilo[campo.clave] = valor;
    delete errores.estilo[campo.clave];
    entrada.closest('.campo')?.querySelector('.error-campo')?.setAttribute('hidden', '');
    entrada.removeAttribute?.('aria-invalid');
    if (campo.tipo === 'logo') {
      redibujar();
      return;
    }
    redibujarLienzo();
    refrescarContrastes(panelCampos);
    marcarCambios();
    if (campoQueMuestraOtros.has(campo.clave)) refrescarPanel({ id: entrada.id, nombre: entrada.name });
    // El color principal está en dos lugares (a la izquierda y en «Toda la página»): el que no se tocó se pone al día.
    if (campo.clave === 'colorPrincipal') {
      const desdeLaIzquierda = Boolean(colorRapido?.contains(entrada));
      if (desdeLaIzquierda && seleccion?.tipo === 'elemento' && seleccion.clave === 'pagina') refrescarPanel();
      else if (!desdeLaIzquierda) dibujarColorPrincipal();
    }
  }

  // Sube la imagen de un bloque o el logo apenas se elige (antes de guardar).
  async function subirImagen(archivo, uso) {
    const formulario = new FormData();
    formulario.set('_csrf', token);
    formulario.set('uso', uso);
    formulario.set('imagen', archivo);
    const respuesta = await fetch(datos.rutaImagen, { method: 'POST', body: formulario, headers: { accept: 'application/json' }, credentials: 'same-origin' });
    // Si la sesión venció (o la tienda está suspendida) el servidor responde con una redirección a una página, no con JSON.
    if (respuesta.redirected || !(respuesta.headers.get('content-type') ?? '').includes('json')) {
      throw new Error('No pudimos subir la imagen: puede que tu sesión haya vencido. Volvé a cargar la página e intentá de nuevo.');
    }
    const cuerpo = await respuesta.json().catch(() => null);
    if (!respuesta.ok || !cuerpo?.archivo) throw new Error(cuerpo?.error ?? 'No pudimos subir la imagen. Probá de nuevo.');
    urlsDeImagenes.set(cuerpo.archivo, cuerpo.url);
    return cuerpo;
  }

  // ---------- Clicks y teclado ----------

  lista.addEventListener('click', (evento) => {
    const li = evento.target.closest('[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    if (evento.target.closest('[data-subir]')) return mover(id, bloques.findIndex((b) => b.id === id) - 1, { enfocar: ['[data-subir]:not(:disabled)', '[data-bajar]:not(:disabled)', '[data-asa]'] });
    if (evento.target.closest('[data-bajar]')) return mover(id, bloques.findIndex((b) => b.id === id) + 1, { enfocar: ['[data-bajar]:not(:disabled)', '[data-subir]:not(:disabled)', '[data-asa]'] });
    if (evento.target.closest('[data-quitar]')) return quitar(id);
    if (evento.target.closest('[data-duplicar]')) return duplicar(id);
    if (evento.target.closest('[data-ocultar]')) {
      alternarOculto(id);
      lista.querySelector(`[data-id="${id}"] [data-ocultar]`)?.focus({ preventScroll: true });
      return;
    }
    if (evento.target.closest('[data-seleccionar]')) {
      seleccionarBloque(id, { desplazar: true });
      lista.querySelector(`[data-id="${id}"] [data-seleccionar]`)?.focus({ preventScroll: true }); // se redibuja: el foco vuelve al mismo bloque
    }
  });
  lista.addEventListener('keydown', (evento) => {
    const asa = evento.target.closest('[data-asa]');
    if (!asa || (evento.key !== 'ArrowUp' && evento.key !== 'ArrowDown')) return;
    evento.preventDefault();
    const id = asa.closest('[data-id]').dataset.id;
    mover(id, bloques.findIndex((b) => b.id === id) + (evento.key === 'ArrowUp' ? -1 : 1), { enfocar: ['[data-asa]'] });
  });
  // El foco vuelve al mismo botón del panel después de dibujarlo de nuevo.
  const volverAlBoton = (selector) => panelCampos.querySelector(selector)?.focus({ preventScroll: true });
  panelCampos.addEventListener('click', (evento) => {
    const bloque = bloqueElegido();
    if (evento.target.closest('[data-quitar-panel]') && bloque) return quitar(bloque.id);
    const accion = evento.target.closest('[data-accion]');
    if (accion && bloque && !accion.disabled) {
      const cual = accion.dataset.accion;
      if (cual === 'duplicar') return duplicar(bloque.id);
      if (cual === 'ocultar') alternarOculto(bloque.id);
      else if (cual === 'copiar-diseno') copiarDisenoDe(bloque);
      else if (cual === 'pegar-diseno') pegarDisenoEn(bloque);
      return volverAlBoton(`[data-accion="${cual}"]`);
    }
    // El atajo de un aviso de diseño: ponerle al bloque el color de la marca de fondo.
    if (evento.target.closest('[data-poner-fondo]') && bloque) {
      conHistoria(() => {
        bloque.props.colorFondo = 'marca';
        arreglarColores([bloque], opcionesDeColor());
      });
      redibujar();
      return anunciar('Listo: el bloque tiene de fondo el color de tu marca.');
    }
    const rapido = evento.target.closest('[data-estilo-rapido]');
    if (rapido && bloque) {
      aplicarEstiloRapido(bloque, rapido.dataset.estiloRapido);
      return volverAlBoton(`[data-estilo-rapido="${rapido.dataset.estiloRapido}"]`);
    }
    const combinacion = evento.target.closest('[data-paleta-colores]');
    if (combinacion) {
      aplicarCombinacion(combinacion.dataset.paletaColores);
      return volverAlBoton(`[data-paleta-colores="${combinacion.dataset.paletaColores}"]`);
    }
    // Un atajo a otra parte de la página (por ejemplo, al pie para cargar el WhatsApp): la elige y lleva al campo.
    const ir = evento.target.closest('[data-ir-elemento]');
    if (ir) {
      seleccionarElemento(ir.dataset.irElemento, { desplazar: true });
      const campo = ir.dataset.irCampo ? document.getElementById(`estilo-${ir.dataset.irCampo}`) : null;
      (campo ?? panelCampos.querySelector('input, textarea, button'))?.focus();
    }
  });
  paleta.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-agregar]');
    if (!boton || boton.disabled) return;
    const fila = boton.closest('[data-tipo]');
    agregar(fila.dataset.tipo, null, { receta: fila.dataset.receta ?? null });
  });
  buscador?.addEventListener('input', () => filtrarPaleta(paleta, buscador.value, sinResultados));
  // Escape en el buscador lo vacía (si ya está vacío, hace lo de siempre).
  buscador?.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || !buscador.value) return;
    evento.stopPropagation();
    buscador.value = '';
    filtrarPaleta(paleta, '', sinResultados);
  });
  // La cabecera, la franja y el pie del lienzo, y la lista de partes de la página: un toque elige esa parte.
  const alElegirElemento = (evento) => {
    const boton = evento.target.closest('[data-elemento]');
    if (!boton) return false;
    seleccionarElemento(boton.dataset.elemento, { desplazar: true });
    // Se redibuja: el foco vuelve al mismo botón (de la lista o del lienzo).
    raiz.querySelector(`${boton.closest('[data-elementos]') ? '[data-elementos]' : '[data-lienzo]'} [data-elemento="${boton.dataset.elemento}"]`)?.focus({ preventScroll: true });
    return true;
  };
  elementos.addEventListener('click', alElegirElemento);
  lienzo.addEventListener('click', (evento) => {
    if (alElegirElemento(evento)) return;
    // Un toque en el fondo de la portada (no en un bloque) elige toda la página.
    if (evento.target === lienzo || evento.target === lista) seleccionarElemento('pagina', { desplazar: true });
  });

  iniciarArrastre({ lista, paleta, mover, agregar });
  iniciarVista({ ruta: datos.rutaVista, token, estado: () => ({ bloques, estilo }) });

  // ---------- Barra: deshacer, rehacer, pantalla, plantillas y atajos ----------

  botonDeshacer.addEventListener('click', deshacer);
  botonRehacer.addEventListener('click', rehacer);
  aviso?.querySelector('[data-aviso-deshacer]').addEventListener('click', () => {
    deshacer();
    aviso.hidden = true;
  });
  aviso?.querySelector('[data-aviso-cerrar]')?.addEventListener('click', () => (aviso.hidden = true));
  for (const boton of botonesPantalla) boton.addEventListener('click', () => elegirPantalla(boton.dataset.pantalla));

  // Una ventana (plantillas o atajos): se abre encima del editor y se cierra con su botón, con Escape o tocando afuera.
  function prepararDialogo(dialogo, cerrar) {
    if (!dialogo) return;
    dialogo.querySelector(cerrar)?.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) dialogo.close();
    });
  }
  prepararDialogo(dialogoPlantillas, '[data-plantillas-cerrar]');
  prepararDialogo(dialogoAtajos, '[data-atajos-cerrar]');
  const abrirAtajos = () => dialogoAtajos?.showModal();
  for (const boton of raiz.querySelectorAll('[data-abrir-atajos]')) boton.addEventListener('click', abrirAtajos);
  for (const boton of document.querySelectorAll('[data-abrir-plantillas]')) {
    boton.addEventListener('click', () => {
      if (!dialogoPlantillas) return;
      const listaDePlantillas = dialogoPlantillas.querySelector('[data-plantillas-lista]');
      if (!listaDePlantillas.childElementCount) {
        cargarHojas(hojasDePlantillas(ctx));
        listaDePlantillas.replaceChildren(...tarjetasDePlantillas(ctx));
      }
      dialogoPlantillas.showModal();
    });
  }
  dialogoPlantillas?.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-plantilla]');
    if (!boton) return;
    const conEstilo = dialogoPlantillas.querySelector('[data-plantilla-estilo]')?.checked ?? true;
    const conColor = conEstilo && dialogoPlantillas.querySelector('[data-plantilla-color-propio]')?.checked;
    const color = conColor ? dialogoPlantillas.querySelector('[data-plantilla-color]').value : null;
    dialogoPlantillas.close();
    aplicarPlantilla(boton.dataset.plantilla, { conEstilo, color });
  });

  // Los atajos de teclado. Dentro de un campo de texto, Ctrl+Z y Ctrl+Y son los del campo (deshacen lo escrito); el resto de los atajos de bloque no cuentan ahí.
  const escribiendo = (nodo) => Boolean(nodo?.closest?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="color"]), textarea, select, [contenteditable="true"]'));
  document.addEventListener('keydown', (evento) => {
    if (evento.defaultPrevented || document.querySelector('dialog[open]')) return;
    const control = evento.ctrlKey || evento.metaKey;
    const tecla = evento.key.toLowerCase();
    const enCampo = escribiendo(evento.target);
    const bloque = bloqueElegido();
    if (control && tecla === 's') {
      evento.preventDefault();
      raiz.requestSubmit(raiz.querySelector('[data-guardar]'));
      return;
    }
    if (control && !evento.altKey && (tecla === 'z' || tecla === 'y') && !enCampo) {
      evento.preventDefault();
      if (tecla === 'y' || evento.shiftKey) rehacer();
      else deshacer();
      return;
    }
    if (control && tecla === 'd' && bloque) {
      evento.preventDefault();
      duplicar(bloque.id);
      return;
    }
    if (enCampo || control) return;
    if (evento.altKey && (evento.key === 'ArrowUp' || evento.key === 'ArrowDown') && bloque) {
      evento.preventDefault();
      mover(bloque.id, bloques.indexOf(bloque) + (evento.key === 'ArrowUp' ? -1 : 1), { enfocar: ['[data-seleccionar]'] });
      return;
    }
    // Quitar con Supr (o la tecla de borrar de la Mac) solo si se está en la portada o en ningún lado: en el panel sería muy fácil hacerlo sin querer.
    const enLaPortada = lienzo.contains(evento.target) || evento.target === document.body;
    if ((evento.key === 'Delete' || evento.key === 'Backspace') && bloque && enLaPortada && !catalogo[bloque.tipo].obligatorio) {
      evento.preventDefault();
      quitar(bloque.id);
      return;
    }
    if (evento.key === 'Escape' && seleccion) {
      const id = seleccion.tipo === 'bloque' ? seleccion.id : null;
      seleccion = null;
      redibujar();
      if (id) lista.querySelector(`[data-id="${id}"] [data-seleccionar]`)?.focus({ preventScroll: true });
      return;
    }
    if (evento.key === '?') {
      evento.preventDefault();
      abrirAtajos();
    }
  });

  // ---------- Guardar ----------

  raiz.addEventListener('submit', () => {
    campoBloques.value = JSON.stringify(bloques);
    campoEstilo.value = JSON.stringify(estilo);
    raiz.dataset.guardando = '1';
    estadoEl.textContent = 'Guardando…';
  });
  window.addEventListener('beforeunload', (evento) => {
    if (raiz.dataset.sucio === '1' && !raiz.dataset.guardando) {
      evento.preventDefault();
      evento.returnValue = '';
    }
  });

  // ---------- Arranque ----------

  // Si el guardado anterior no pasó, se abre lo primero que quedó con errores: un bloque, o la parte de la página a la que pertenece el campo.
  const bloqueConError = bloques.find((b) => errores.bloques[b.id] && Object.keys(errores.bloques[b.id]).length > 0);
  const campoConError = Object.keys(errores.estilo)[0];
  if (bloqueConError) {
    seleccion = { tipo: 'bloque', id: bloqueConError.id };
  } else if (campoConError) {
    const clave = elementoDeCampo[campoConError];
    // Lo del catálogo y los banners se cambia desde su bloque.
    const delBloque = bloques.find((b) => b.tipo === clave);
    seleccion = delBloque ? { tipo: 'bloque', id: delBloque.id } : { tipo: 'elemento', clave: clave ?? 'pagina' };
  }
  redibujar();
  if (seleccion) panel.scrollIntoView({ block: 'nearest' });
}

const raiz = document.querySelector('[data-disenar]');
const datosEl = document.getElementById('datos-disenar');
if (raiz && datosEl) iniciar(raiz, JSON.parse(datosEl.textContent));
