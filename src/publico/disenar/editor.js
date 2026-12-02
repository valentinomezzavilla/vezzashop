// El editor de la página (Diseñar, /admin/disenar). Todo lo que se arma vive acá, en el navegador, hasta que se toca "Guardar": ahí la lista de bloques y el estilo (colores, letra, cabecera,
// pie...) viajan como JSON en el formulario y el servidor los vuelve a validar (src/portada.js, src/diseno-editor.js). Los datos de la página (el catálogo de bloques, el esquema de los ajustes,
// la portada y el estilo actuales, los íconos) llegan en un <script type="application/json">.
//
//  - Los bloques se ordenan arrastrando (mouse, dedo o lápiz), con los botones de subir y bajar, o con las flechas del teclado sobre el asa. Se suman desde la lista de la izquierda y se quitan con la cruz.
//  - La cabecera (con la franja de anuncios) y el pie no son bloques: están dibujados fijos arriba y abajo. Se eligen con un toque para cambiar sus colores y su aspecto, igual que toda la página.
//  - Las propiedades de lo elegido (a la derecha) salen de los campos de cada cosa, así un campo o un bloque nuevo no necesita código acá (ver paneles.js y campos.js).
import { cargarHojas, crearIcono, el, unaVezPorCuadro } from './dom.js';
import { iniciarArrastre } from './arrastre.js';
import { iniciarVista } from './vista.js';
import { dibujarCabecera, dibujarPie, tarjetaDeBloque } from './lienzo.js';
import { panelDeBloque, panelDeElemento, refrescarContrastes } from './paneles.js';
import { hojasDeFuente, temaDe } from './tema.js';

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

  const copiar = (valor) => JSON.parse(JSON.stringify(valor));
  let bloques = copiar(datos.bloques);
  const estilo = copiar(datos.estilo);
  // Lo elegido: un bloque de la portada ({ tipo: 'bloque', id }) o una parte de la página ({ tipo: 'elemento', clave }).
  let seleccion = null;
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
  const propsNuevas = (tipo) => Object.fromEntries(catalogo[tipo].campos.map((campo) => [campo.clave, campo.defecto ?? '']));
  const bloquePorId = (id) => bloques.find((b) => b.id === id);
  const bloqueElegido = () => (seleccion?.tipo === 'bloque' ? bloquePorId(seleccion.id) : null);

  // Qué campos se muestran u ocultan según otro campo (por ejemplo, el color del pie solo con el pie "de otro color"): para saber cuándo hay que rearmar el panel.
  const campoQueMuestraOtros = new Set(Object.values(esquema).flatMap((elemento) => elemento.grupos.flatMap((g) => g.campos.flatMap((c) => Object.keys(c.mostrarSi ?? {})))));
  const elementoDeCampo = Object.fromEntries(Object.entries(esquema).flatMap(([clave, elemento]) => elemento.grupos.flatMap((g) => g.campos.map((c) => [c.clave, clave]))));

  function marcarCambios() {
    const sucio = JSON.stringify({ bloques, estilo }) !== inicial;
    estadoEl.textContent = sucio ? 'Hay cambios sin guardar' : 'Todo guardado';
    estadoEl.classList.toggle('hay-cambios', sucio);
    raiz.dataset.sucio = sucio ? '1' : '';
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
    estado: () => ({ bloques, estilo, seleccion, errores }),
    urlDeImagen,
    anunciar,
    subirImagen,
    cambiarBloque,
    cambiarEstilo,
    token,
    actualizarBanners,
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
    const llena = bloques.length >= datos.maxBloques;
    paleta.replaceChildren(
      ...Object.entries(catalogo)
        .filter(([, def]) => !def.obligatorio)
        .map(([tipo, def]) => {
          const hay = cuantos(tipo);
          const completo = hay >= def.maximo || llena;
          return el('li', { clase: `paleta-item${completo ? ' paleta-completo' : ''}`, 'data-tipo': tipo },
            el('button', { type: 'button', clase: 'paleta-asa', 'data-asa-paleta': true, 'aria-hidden': 'true', tabindex: '-1', disabled: completo, title: 'Arrastrá a tu portada' }, icono('mover')),
            el('strong', { clase: 'paleta-titulo', texto: def.titulo }),
            el('button', { type: 'button', clase: 'boton-icono paleta-agregar', 'data-agregar': true, disabled: completo, 'aria-label': `Agregar «${def.titulo}»`, title: 'Agregar a tu portada' }, icono('mas')),
            el('span', { clase: 'ayuda paleta-ayuda', texto: completo ? (llena ? `Llegaste al máximo de ${datos.maxBloques} bloques` : def.maximo === 1 ? 'Ya está en tu portada' : `Ya tenés ${def.maximo}, el máximo`) : def.ayuda }),
          );
        }),
    );
    elementos.replaceChildren(
      ...ELEMENTOS_DE_LA_PAGINA.map(({ clave, icono: nombre }) => {
        const elegido = seleccion?.tipo === 'elemento' && seleccion.clave === clave;
        return el('li', {}, el('button', { type: 'button', clase: `paleta-elemento${elegido ? ' seleccionado' : ''}`, 'data-elemento': clave, 'aria-pressed': String(elegido) },
          icono(nombre), el('span', { clase: 'paleta-elemento-texto' }, el('strong', { texto: esquema[clave].titulo }), el('span', { clase: 'ayuda', texto: esquema[clave].ayuda }))));
      }),
    );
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

  function agregar(tipo, indice = null, enfocar = true) {
    const def = catalogo[tipo];
    // Sin lugar elegido (con el botón +), queda debajo del bloque que se esté mirando; si no hay ninguno, al final.
    if (indice === null) {
      const elegido = bloques.findIndex((b) => b.id === seleccion?.id);
      indice = seleccion?.tipo !== 'bloque' || elegido === -1 ? bloques.length : elegido + 1;
    }
    if (!def || def.obligatorio || cuantos(tipo) >= def.maximo || bloques.length >= datos.maxBloques) return null;
    const bloque = { id: crearId(), tipo, props: propsNuevas(tipo) };
    bloques.splice(Math.max(0, Math.min(indice, bloques.length)), 0, bloque);
    abrirPaleta(false); // en el celular, que la portada quede a la vista
    seleccionarBloque(bloque.id, { desplazar: true, enfocarCampo: enfocar });
    anunciar(`Agregamos «${def.titulo}» en el lugar ${bloques.indexOf(bloque) + 1} de ${bloques.length}. Completalo en Propiedades.`);
    return bloque;
  }

  function mover(id, indice, { enfocar = null } = {}) {
    const desde = bloques.findIndex((b) => b.id === id);
    if (desde === -1) return;
    const [bloque] = bloques.splice(desde, 1);
    const hasta = Math.max(0, Math.min(indice, bloques.length));
    bloques.splice(hasta, 0, bloque);
    redibujar(enfocar ? { id, donde: enfocar } : null);
    anunciar(`«${catalogo[bloque.tipo].titulo}»: lugar ${hasta + 1} de ${bloques.length}`);
  }

  function quitar(id) {
    const bloque = bloquePorId(id);
    if (!bloque || catalogo[bloque.tipo].obligatorio) return;
    const posicion = bloques.indexOf(bloque);
    bloques.splice(posicion, 1);
    delete errores.bloques[id];
    if (seleccion?.tipo === 'bloque' && seleccion.id === id) seleccion = null;
    redibujar();
    anunciar(`Quitamos «${catalogo[bloque.tipo].titulo}». Podés volver a agregarlo desde la lista de bloques.`);
    lista.children[Math.min(posicion, lista.children.length - 1)]?.querySelector('[data-seleccionar]')?.focus();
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
    bloque.props[campo.clave] = valor;
    if (errores.bloques[bloque.id]) {
      delete errores.bloques[bloque.id][campo.clave];
      entrada.closest('.campo')?.querySelector('.error-campo')?.setAttribute('hidden', '');
      entrada.removeAttribute('aria-invalid');
    }
    // Una imagen que se sube o se quita cambia lo que muestra el panel: se arma de nuevo. Lo demás se actualiza sin tocar el panel (rearmarlo le sacaría el foco al campo).
    if (campo.tipo === 'imagen') {
      redibujar();
      return;
    }
    const tarjeta = lista.querySelector(`[data-id="${bloque.id}"]`);
    if (tarjeta) tarjeta.replaceWith(tarjetaDeBloque(bloque, bloques.indexOf(bloque), ctx));
    refrescarContrastes(panelCampos);
    marcarCambios();
  }

  // Un ajuste de la tienda cambió (color, letra, texto del pie...).
  function cambiarEstilo(campo, valor, entrada) {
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
  panelCampos.addEventListener('click', (evento) => {
    if (evento.target.closest('[data-quitar-panel]') && seleccion?.tipo === 'bloque') quitar(seleccion.id);
  });
  paleta.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-agregar]');
    if (boton && !boton.disabled) agregar(boton.closest('[data-tipo]').dataset.tipo);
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
