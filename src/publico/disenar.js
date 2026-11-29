// El editor de la portada (Diseñar, /admin/disenar). Todo lo que se arma vive acá, en el navegador, hasta que se toca "Guardar": ahí la lista de bloques
// viaja como JSON en el formulario y el servidor la vuelve a validar (src/portada.js). Los datos de la página (el catálogo de bloques, la portada actual,
// los íconos) llegan en un <script type="application/json">.
//
//  - Los bloques se ordenan arrastrando (con el mouse o con el dedo: pointer events), con los botones de subir y bajar, o con las flechas del teclado
//    sobre el asa. Se agregan desde la lista de bloques (arrastrándolos o con "Agregar") y se quitan con la cruz.
//  - La cabecera y el pie no son bloques: están dibujados fijos arriba y abajo, y un bloque que se suelta sobre ellos (o más allá) queda en el primer o
//    en el último lugar de la lista.
//  - Los campos de cada bloque salen de su definición (campos), así un tipo nuevo no necesita código acá.
(() => {
  const raiz = document.querySelector('[data-disenar]');
  const datosEl = document.getElementById('datos-disenar');
  if (!raiz || !datosEl) return;

  const datos = JSON.parse(datosEl.textContent);
  const { catalogo, iconos } = datos;
  const lista = raiz.querySelector('[data-lista]');
  const paleta = raiz.querySelector('[data-paleta]');
  const panelCampos = raiz.querySelector('[data-panel-campos]');
  const panelVacio = raiz.querySelector('[data-panel-vacio]');
  const panel = raiz.querySelector('[data-panel]');
  const vacio = raiz.querySelector('[data-vacio]');
  const estadoEl = raiz.querySelector('[data-estado]');
  const campoJson = raiz.querySelector('[data-bloques-json]');
  const anuncios = document.querySelector('[data-anuncios]');
  const token = raiz.querySelector('input[name="_csrf"]').value;
  const cajaPaleta = raiz.querySelector('[data-paleta-caja]');
  const alternarPaleta = raiz.querySelector('[data-paleta-alternar]');
  const pantallaChica = window.matchMedia('(max-width: 1099px)');

  // Los campos de las propiedades se arman acá y viajan en `bloques`: se les dice que no son de ningún formulario (`form` con un id que no existe), así no se mandan de más
  // y apretar Enter en uno no guarda toda la portada por error.
  const SIN_FORMULARIO = 'sin-formulario';
  const copiar = (valor) => JSON.parse(JSON.stringify(valor));
  let bloques = copiar(datos.bloques);
  const inicial = JSON.stringify(datos.guardados);
  let seleccionado = null;
  // Los errores del último guardado que no pasó: id del bloque -> { campo: mensaje }.
  const errores = {};
  for (const e of datos.errores) (errores[e.id] ??= {})[e.campo ?? ''] = e.mensaje;
  // La dirección de las imágenes recién subidas (las que ya estaban se arman con su nombre).
  const urlsDeImagenes = new Map(Object.entries(datos.urlsImagenes ?? {}));
  const urlDeImagen = (archivo) => urlsDeImagenes.get(archivo) ?? `/subidas/${datos.tiendaId}/${archivo}`;

  // ---------- Ayudas ----------

  function el(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [nombre, valor] of Object.entries(atributos)) {
      if (valor === false || valor === null || valor === undefined) continue;
      if (nombre === 'clase') nodo.className = valor;
      else if (nombre === 'texto') nodo.textContent = valor;
      else nodo.setAttribute(nombre, valor === true ? '' : valor);
    }
    nodo.append(...hijos.flat().filter((hijo) => hijo !== null && hijo !== undefined && hijo !== false));
    return nodo;
  }
  // Los íconos los arma el servidor (SVG de la propia plataforma): se pueden poner tal cual.
  const icono = (nombre, { tamano = null } = {}) => {
    const nodo = el('span', { 'aria-hidden': 'true', clase: 'icono-caja' });
    nodo.innerHTML = iconos[nombre] ?? '';
    if (tamano) nodo.firstElementChild?.setAttribute('width', tamano), nodo.firstElementChild?.setAttribute('height', tamano);
    return nodo;
  };
  const recortar = (texto, largo = 70) => {
    const limpio = String(texto ?? '').replace(/\s+/g, ' ').trim();
    return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
  };
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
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

  // Lo que dice cada tarjeta de la portada: un resumen del contenido, o por qué todavía no se ve.
  function resumen(bloque) {
    const p = bloque.props;
    switch (bloque.tipo) {
      case 'texto':
        return recortar(p.titulo || p.texto) || null;
      case 'imagen_texto':
        return recortar(p.titulo || p.texto) || (p.imagen ? 'Solo la imagen' : null);
      case 'valores': {
        const n = [1, 2, 3].filter((i) => p[`titulo${i}`] || p[`texto${i}`]).length;
        return n ? plural(n, 'punto', 'puntos') : null;
      }
      case 'destacados':
        return p.titulo || 'Los productos que marcaste como destacados';
      case 'ofertas':
        return p.titulo || 'Los productos con precio promocional';
      case 'banners':
        return datos.cantidadBanners ? `${plural(datos.cantidadBanners, 'banner cargado', 'banners cargados')} en Diseño` : 'Todavía no cargaste banners (se cargan en Diseño)';
      default:
        return catalogo[bloque.tipo].ayuda.split('.')[0];
    }
  }


  // ---------- Bocetos: cada bloque se dibuja como una maqueta simple de cómo se ve en la tienda ----------

  const linea = (ancho = 100) => {
    const nodo = el('span', { clase: 'boceto-linea' });
    nodo.style.width = `${ancho}%`;
    return nodo;
  };
  const productos = (cantidad, clase = '') =>
    el('span', { clase: `boceto-productos ${clase}`.trim() }, ...Array.from({ length: cantidad }, () => el('span', { clase: 'boceto-producto' }, el('span', { clase: 'boceto-foto' }), linea(80), linea(45))));
  const textoOLineas = (texto, clase, anchos) => (texto ? el('span', { clase: `boceto-real ${clase}`, texto: recortar(texto, clase === 'boceto-parrafo' ? 140 : 70) }) : el('span', { clase: 'boceto-lineas' }, ...anchos.map((ancho) => linea(ancho))));

  function boceto(bloque) {
    const p = bloque.props;
    switch (bloque.tipo) {
      case 'banners':
        return el('span', { clase: 'boceto boceto-banners' }, el('span', { clase: 'boceto-foto boceto-foto-ancha' }, icono('imagen')), el('span', { clase: 'boceto-puntos' }, el('i'), el('i'), el('i')));
      case 'destacados':
      case 'ofertas':
        return el('span', { clase: 'boceto' }, el('span', { clase: 'boceto-real boceto-titulo', texto: p.titulo || (bloque.tipo === 'ofertas' ? 'Ofertas' : 'Destacados') }), productos(4, bloque.tipo === 'ofertas' ? 'boceto-ofertas' : ''));
      case 'texto':
        return el('span', { clase: `boceto boceto-texto ${p.fondo === 'marca' ? 'boceto-marca' : ''} ${p.alineacion === 'centro' ? 'boceto-centro' : ''}` },
          textoOLineas(p.titulo, 'boceto-titulo', [45]),
          textoOLineas(p.texto, 'boceto-parrafo', [100, 90, 60]),
          p.botonTexto && p.botonEnlace ? el('span', { clase: 'boceto-boton', texto: recortar(p.botonTexto, 24) }) : null,
        );
      case 'imagen_texto':
        return el('span', { clase: `boceto boceto-imagen-texto ${p.lado === 'derecha' ? 'boceto-invertido' : ''}` },
          el('span', { clase: 'boceto-foto' }, p.imagen ? el('img', { src: urlDeImagen(p.imagen), alt: '', loading: 'lazy' }) : icono('imagen')),
          el('span', { clase: 'boceto-columna' },
            textoOLineas(p.titulo, 'boceto-titulo', [60]),
            textoOLineas(p.texto, 'boceto-parrafo', [100, 85, 55]),
            p.botonTexto && p.botonEnlace ? el('span', { clase: 'boceto-boton', texto: recortar(p.botonTexto, 24) }) : null,
          ),
        );
      case 'valores':
        return el('span', { clase: 'boceto boceto-valores' }, ...[1, 2, 3].map((n) => el('span', { clase: 'boceto-valor' }, el('span', { clase: 'boceto-circulo' }), textoOLineas(p[`titulo${n}`], 'boceto-subtitulo', [70]), linea(90))));
      case 'catalogo':
        return el('span', { clase: 'boceto' }, el('span', { clase: 'boceto-filtros' }, el('i'), el('i'), el('i')), productos(4));
      default:
        return null;
    }
  }

  function marcarCambios() {
    const sucio = JSON.stringify(bloques) !== inicial;
    estadoEl.textContent = sucio ? 'Hay cambios sin guardar' : 'Todo guardado';
    estadoEl.classList.toggle('hay-cambios', sucio);
    raiz.dataset.sucio = sucio ? '1' : '';
  }

  // ---------- La lista de bloques ----------

  function tarjeta(bloque, indice) {
    const def = catalogo[bloque.tipo];
    const dicho = resumen(bloque);
    const conErrores = errores[bloque.id] && Object.keys(errores[bloque.id]).length > 0;
    const li = el('li', { clase: `bloque-lienzo${bloque.id === seleccionado ? ' seleccionado' : ''}${conErrores ? ' con-error' : ''}`, 'data-id': bloque.id, 'data-tipo': bloque.tipo });
    const asa = el('button', {
      type: 'button',
      clase: 'bloque-asa',
      'data-asa': true,
      'aria-label': `Mover «${def.titulo}», lugar ${indice + 1} de ${bloques.length}. Con las flechas arriba y abajo lo subís o lo bajás.`,
      title: 'Arrastrá para mover',
    }, icono('mover'));
    // El boceto es solo para mirar (aria-hidden): lo que lee un lector de pantalla es el resumen.
    const cuerpo = el('button', { type: 'button', clase: 'bloque-cuerpo', 'data-seleccionar': true, 'aria-pressed': bloque.id === seleccionado ? 'true' : 'false' },
      el('span', { clase: 'bloque-tipo', texto: def.titulo }),
      el('span', { 'aria-hidden': 'true', clase: 'boceto-caja' }, boceto(bloque)),
      el('span', { clase: `bloque-resumen${dicho ? '' : ' bloque-sin-contenido'}`, texto: dicho ?? 'Sin contenido todavía: completalo para que se vea en tu tienda' }),
      conErrores ? el('span', { clase: 'bloque-error', texto: 'Hay campos para revisar' }) : null,
    );
    const acciones = el('span', { clase: 'bloque-acciones' },
      el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-subir': true, 'aria-label': `Subir «${def.titulo}»`, title: 'Subir', disabled: indice === 0 }, icono('arriba')),
      el('button', { type: 'button', clase: 'boton-icono boton-icono-chico', 'data-bajar': true, 'aria-label': `Bajar «${def.titulo}»`, title: 'Bajar', disabled: indice === bloques.length - 1 }, icono('abajo')),
      def.obligatorio ? null : el('button', { type: 'button', clase: 'boton-icono boton-icono-chico boton-icono-peligro', 'data-quitar': true, 'aria-label': `Quitar «${def.titulo}»`, title: 'Quitar este bloque' }, icono('cerrar')),
    );
    li.append(asa, cuerpo, acciones);
    return li;
  }

  function dibujarLista(enfocar = null) {
    lista.replaceChildren(...bloques.map(tarjeta));
    vacio.hidden = bloques.length > 1; // el catálogo siempre está
    if (enfocar) {
      const tarjetaNueva = lista.querySelector(`[data-id="${enfocar.id}"]`);
      for (const selector of enfocar.donde) {
        const destino = tarjetaNueva?.querySelector(selector);
        if (destino) {
          destino.focus();
          break;
        }
      }
    }
  }

  // ---------- La lista de bloques para agregar ----------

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
  }

  // ---------- Agregar, mover y quitar ----------

  // Solo cuenta en pantallas chicas: en la computadora la lista de bloques está siempre abierta.
  function abrirPaleta(abrir) {
    cajaPaleta.toggleAttribute('data-cerrada', !abrir);
    alternarPaleta.setAttribute('aria-expanded', String(abrir));
  }
  alternarPaleta.addEventListener('click', () => abrirPaleta(cajaPaleta.hasAttribute('data-cerrada')));

  function agregar(tipo, indice = null, enfocar = true) {
    const def = catalogo[tipo];
    // Sin lugar elegido (con el botón Agregar), queda debajo del bloque que se esté mirando; si no hay ninguno, al final.
    if (indice === null) {
      const elegido = bloques.findIndex((b) => b.id === seleccionado);
      indice = elegido === -1 ? bloques.length : elegido + 1;
    }
    if (!def || def.obligatorio || cuantos(tipo) >= def.maximo || bloques.length >= datos.maxBloques) return null;
    const bloque = { id: crearId(), tipo, props: propsNuevas(tipo) };
    bloques.splice(Math.max(0, Math.min(indice, bloques.length)), 0, bloque);
    abrirPaleta(false); // en el celular, que la portada quede a la vista
    seleccionar(bloque.id, { desplazar: true, enfocarCampo: enfocar });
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
    delete errores[id];
    if (seleccionado === id) seleccionado = null;
    redibujar();
    anunciar(`Quitamos «${catalogo[bloque.tipo].titulo}». Podés volver a agregarlo desde la lista de bloques.`);
    (lista.children[Math.min(posicion, lista.children.length - 1)]?.querySelector('[data-seleccionar]'))?.focus();
  }

  function redibujar(enfocar = null) {
    dibujarLista(enfocar);
    dibujarPaleta();
    dibujarPanel();
    marcarCambios();
  }

  // ---------- Propiedades del bloque elegido ----------

  function seleccionar(id, { desplazar = false, enfocarCampo = false } = {}) {
    seleccionado = id;
    redibujar();
    // En pantallas chicas las propiedades quedan debajo de la portada: se baja hasta ellas (salvo que ya se vea su título).
    if (desplazar && pantallaChica.matches) {
      const arriba = panel.getBoundingClientRect().top;
      if (arriba < 0 || arriba > window.innerHeight * 0.6) panel.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    if (enfocarCampo) panelCampos.querySelector('input:not([type="file"]), textarea')?.focus({ preventScroll: true });
  }

  const idCampo = (bloque, campo) => `campo-${bloque.id}-${campo.clave}`;
  function errorDe(bloque, campo) {
    const mensaje = errores[bloque.id]?.[campo.clave];
    return el('p', { clase: 'error-campo', id: `${idCampo(bloque, campo)}-error`, role: 'alert', hidden: !mensaje, texto: mensaje ?? '' });
  }
  function alCambiar(bloque, campo, valor, entrada) {
    bloque.props[campo.clave] = valor;
    if (errores[bloque.id]) {
      delete errores[bloque.id][campo.clave];
      const aviso = entrada.closest('.campo')?.querySelector('.error-campo');
      if (aviso) aviso.hidden = true;
      entrada.removeAttribute('aria-invalid');
    }
    // Solo se actualiza lo que cambia: redibujar todo le sacaría el foco al campo.
    const tarjetaActual = lista.querySelector(`[data-id="${bloque.id}"]`);
    if (tarjetaActual) tarjetaActual.replaceWith(tarjeta(bloque, bloques.indexOf(bloque)));
    marcarCambios();
  }

  function crearCampo(bloque, campo) {
    const id = idCampo(bloque, campo);
    const valor = bloque.props[campo.clave] ?? '';
    const invalido = Boolean(errores[bloque.id]?.[campo.clave]);
    const comunes = { id, form: SIN_FORMULARIO, 'aria-describedby': `${id}-error${campo.ayuda ? ` ${id}-ayuda` : ''}`, 'aria-invalid': invalido ? 'true' : null };
    const ayuda = campo.ayuda ? el('span', { clase: 'ayuda', id: `${id}-ayuda`, texto: campo.ayuda }) : null;

    if (campo.tipo === 'opciones') {
      const grupo = el('fieldset', { clase: 'campo opciones-campo' }, el('legend', { clase: 'etiqueta', texto: campo.etiqueta }));
      for (const [clave, titulo] of Object.entries(campo.opciones)) {
        const radio = el('input', { type: 'radio', form: SIN_FORMULARIO, name: id, value: clave, checked: valor === clave });
        radio.addEventListener('change', () => alCambiar(bloque, campo, clave, radio));
        grupo.append(el('label', { clase: 'casilla' }, radio, ` ${titulo}`));
      }
      grupo.append(errorDe(bloque, campo));
      return grupo;
    }

    if (campo.tipo === 'imagen') return campoImagen(bloque, campo, id, ayuda);

    const entrada = campo.tipo === 'parrafo'
      ? el('textarea', { ...comunes, rows: '5', maxlength: String(campo.max), texto: valor })
      : el('input', { ...comunes, type: 'text', value: valor, maxlength: String(campo.max ?? 300), ...(campo.tipo === 'enlace' ? { inputmode: 'url', placeholder: '/categoria/ofertas o https://…', autocapitalize: 'off', spellcheck: 'false' } : {}) });
    entrada.addEventListener('input', () => alCambiar(bloque, campo, entrada.value, entrada));
    return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), entrada, ayuda, errorDe(bloque, campo));
  }

  function campoImagen(bloque, campo, id, ayuda) {
    const actual = bloque.props[campo.clave];
    const estado = el('p', { clase: 'ayuda imagen-estado', role: 'status' });
    const vista = el('div', { clase: 'imagen-vista' }, actual ? el('img', { src: urlDeImagen(actual), alt: 'Imagen elegida' }) : el('span', { clase: 'ayuda', texto: 'Todavía no elegiste una imagen.' }));
    const archivo = el('input', { type: 'file', id, form: SIN_FORMULARIO, clase: 'visualmente-oculto', accept: 'image/jpeg,image/png,image/webp', 'aria-describedby': `${id}-error ${id}-ayuda` });
    const zona = el('label', { clase: 'zona-archivo zona-archivo-chica', for: id }, icono('imagen'), el('span', { clase: 'zona-archivo-texto', texto: actual ? 'Cambiar la imagen' : 'Elegir una imagen' }), archivo);
    const quitarImagen = el('button', { type: 'button', clase: 'boton boton-chico boton-secundario', hidden: !actual }, 'Quitar la imagen');
    archivo.addEventListener('change', async () => {
      const elegido = archivo.files?.[0];
      if (!elegido) return;
      if (elegido.size > datos.maxMegas * 1024 * 1024) {
        estado.textContent = `La imagen pesa más de ${datos.maxMegas} MB. Achicala y probá de nuevo.`;
        archivo.value = '';
        return;
      }
      estado.textContent = 'Subiendo la imagen…';
      archivo.disabled = true;
      try {
        const formulario = new FormData();
        formulario.set('_csrf', token);
        formulario.set('imagen', elegido);
        const respuesta = await fetch(datos.rutaImagen, { method: 'POST', body: formulario, headers: { accept: 'application/json' }, credentials: 'same-origin' });
        // Si la sesión venció (o la tienda está suspendida) el servidor responde con una redirección a una página, no con JSON.
        if (respuesta.redirected || !(respuesta.headers.get('content-type') ?? '').includes('json')) {
          throw new Error('No pudimos subir la imagen: puede que tu sesión haya vencido. Volvé a cargar la página e intentá de nuevo.');
        }
        const cuerpo = await respuesta.json().catch(() => null);
        if (!respuesta.ok || !cuerpo?.archivo) throw new Error(cuerpo?.error ?? 'No pudimos subir la imagen. Probá de nuevo.');
        urlsDeImagenes.set(cuerpo.archivo, cuerpo.url);
        bloque.props[campo.clave] = cuerpo.archivo;
        if (errores[bloque.id]) delete errores[bloque.id][campo.clave];
        redibujar();
        anunciar('Imagen subida.');
      } catch (error) {
        estado.textContent = error.message;
        archivo.disabled = false;
        archivo.value = '';
      }
    });
    quitarImagen.addEventListener('click', () => {
      bloque.props[campo.clave] = '';
      redibujar();
    });
    return el('div', { clase: 'campo' }, el('span', { clase: 'etiqueta', texto: campo.etiqueta }), vista, zona, quitarImagen, estado, ayuda, errorDe(bloque, campo));
  }

  function dibujarPanel() {
    const bloque = seleccionado ? bloquePorId(seleccionado) : null;
    panelVacio.hidden = Boolean(bloque);
    if (!bloque) {
      panelCampos.replaceChildren();
      return;
    }
    const def = catalogo[bloque.tipo];
    const general = errores[bloque.id]?.[''];
    const enlace = bloque.tipo === 'banners' && datos.enlaceBanners
      ? el('a', { clase: 'boton boton-secundario boton-chico', href: datos.enlaceBanners, target: '_blank', rel: 'noopener' }, 'Cargar o cambiar los banners')
      : null;
    panelCampos.replaceChildren(
      ...[
        el('h3', { clase: 'panel-bloque', texto: def.titulo }),
        el('p', { clase: 'ayuda', texto: def.ayuda }),
        general ? el('p', { clase: 'error-campo', role: 'alert', texto: general }) : null,
        ...def.campos.map((campo) => crearCampo(bloque, campo)),
        def.campos.length === 0 ? el('p', { clase: 'ayuda', texto: 'Este bloque no tiene nada para completar acá.' }) : null,
        enlace,
        def.obligatorio ? null : el('button', { type: 'button', clase: 'boton boton-peligro-suave boton-chico', 'data-quitar-panel': true }, icono('basura'), ' Quitar este bloque'),
      ].filter(Boolean),
    );
  }

  // ---------- Clicks y teclado sobre los bloques ----------

  lista.addEventListener('click', (evento) => {
    const li = evento.target.closest('[data-id]');
    if (!li) return;
    const id = li.dataset.id;
    if (evento.target.closest('[data-subir]')) return mover(id, bloques.findIndex((b) => b.id === id) - 1, { enfocar: ['[data-subir]:not(:disabled)', '[data-bajar]:not(:disabled)', '[data-asa]'] });
    if (evento.target.closest('[data-bajar]')) return mover(id, bloques.findIndex((b) => b.id === id) + 1, { enfocar: ['[data-bajar]:not(:disabled)', '[data-subir]:not(:disabled)', '[data-asa]'] });
    if (evento.target.closest('[data-quitar]')) return quitar(id);
    if (evento.target.closest('[data-seleccionar]')) {
      seleccionar(id, { desplazar: true });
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
    if (evento.target.closest('[data-quitar-panel]') && seleccionado) quitar(seleccionado);
  });
  paleta.addEventListener('click', (evento) => {
    const boton = evento.target.closest('[data-agregar]');
    if (boton && !boton.disabled) agregar(boton.closest('[data-tipo]').dataset.tipo);
  });

  // ---------- Arrastrar ----------

  const indicador = el('div', { clase: 'lienzo-indicador', 'aria-hidden': 'true', hidden: true }, el('span', { clase: 'indicador-nota' }));
  lista.after(indicador);
  const lienzo = lista.parentElement;
  let arrastre = null;
  let desplazando = 0;
  let animando = false;

  function iniciar(evento, { id = null, tipo = null, origen }) {
    if (arrastre || (evento.button !== undefined && evento.button !== 0)) return;
    evento.preventDefault();
    const caja = origen.getBoundingClientRect();
    const fantasma = origen.cloneNode(true);
    fantasma.classList.add('arrastre-fantasma');
    fantasma.style.width = `${Math.min(caja.width, 480)}px`;
    fantasma.setAttribute('aria-hidden', 'true');
    document.body.append(fantasma);
    arrastre = { id, tipo, origen, fantasma, dx: Math.min(evento.clientX - caja.left, 40), dy: Math.min(evento.clientY - caja.top, 30), x: evento.clientX, y: evento.clientY, indice: null, dentro: false, nota: '' };
    if (id) origen.classList.add('arrastrando');
    document.body.classList.add('disenar-arrastrando');
    lienzo.classList.add('recibiendo');
    document.addEventListener('pointermove', alMover);
    document.addEventListener('pointerup', alSoltar);
    document.addEventListener('pointercancel', cancelar);
    document.addEventListener('keydown', alTeclear);
    window.addEventListener('blur', cancelar);
    alMover(evento);
  }

  // Dónde caería el bloque si se soltara en (x, y): el lugar sale de la altura del puntero entre las tarjetas. La cabecera y el pie, que son fijos, cuentan como
  // "antes del primero" y "después del último".
  function ubicar(x, y) {
    const caja = lienzo.getBoundingClientRect();
    // Se puede soltar un poco por encima de la cabecera o por debajo del pie (el bloque queda primero o último); más lejos, o al costado, no cuenta y se cancela.
    arrastre.dentro = x >= caja.left - 24 && x <= caja.right + 24 && y >= caja.top - 160 && y <= caja.bottom + 160;
    const otras = [...lista.children].filter((li) => li !== arrastre.origen);
    let indice = otras.length;
    for (const [n, li] of otras.entries()) {
      const c = li.getBoundingClientRect();
      if (y < c.top + c.height / 2) {
        indice = n;
        break;
      }
    }
    arrastre.indice = indice;
    const cabecera = lienzo.querySelector('.lienzo-cabecera').getBoundingClientRect();
    const pie = lienzo.querySelector('.lienzo-pie').getBoundingClientRect();
    arrastre.nota = y < cabecera.bottom ? 'La cabecera siempre va arriba: queda primero, debajo de ella' : y > pie.top ? 'El pie siempre va abajo: queda último, arriba de él' : '';
    indicador.hidden = !arrastre.dentro;
    if (arrastre.dentro) {
      const posicion = indice < otras.length ? otras[indice].offsetTop - 7 : otras.length ? otras.at(-1).offsetTop + otras.at(-1).offsetHeight + 1 : lista.offsetTop;
      indicador.style.top = `${posicion}px`;
      indicador.firstChild.textContent = arrastre.nota;
      indicador.firstChild.hidden = !arrastre.nota;
    }
  }

  function alMover(evento) {
    if (!arrastre) return;
    arrastre.x = evento.clientX;
    arrastre.y = evento.clientY;
    arrastre.fantasma.style.transform = `translate(${evento.clientX - arrastre.dx}px, ${evento.clientY - arrastre.dy}px)`;
    // Cerca del borde de la pantalla, la página se desplaza sola (con una sola animación, no una por cada movimiento del puntero).
    const margen = 80;
    desplazando = evento.clientY < margen ? -1 : evento.clientY > window.innerHeight - margen ? 1 : 0;
    if (desplazando && !animando) {
      animando = true;
      requestAnimationFrame(desplazar);
    }
    ubicar(evento.clientX, evento.clientY);
  }

  function desplazar() {
    if (!arrastre || !desplazando) {
      animando = false;
      return;
    }
    window.scrollBy(0, desplazando * 14);
    ubicar(arrastre.x, arrastre.y); // la página se movió debajo del puntero quieto
    requestAnimationFrame(desplazar);
  }

  function terminar() {
    document.removeEventListener('pointermove', alMover);
    document.removeEventListener('pointerup', alSoltar);
    document.removeEventListener('pointercancel', cancelar);
    document.removeEventListener('keydown', alTeclear);
    window.removeEventListener('blur', cancelar);
    arrastre?.fantasma.remove();
    arrastre?.origen.classList.remove('arrastrando');
    document.body.classList.remove('disenar-arrastrando');
    lienzo.classList.remove('recibiendo');
    indicador.hidden = true;
    desplazando = 0;
    const hecho = arrastre;
    arrastre = null;
    return hecho;
  }
  function alSoltar(evento) {
    if (arrastre) ubicar(evento.clientX, evento.clientY);
    const hecho = terminar();
    if (!hecho?.dentro) return;
    if (hecho.id) mover(hecho.id, hecho.indice, { enfocar: ['[data-asa]'] });
    else agregar(hecho.tipo, hecho.indice);
  }
  const cancelar = () => terminar();
  function alTeclear(evento) {
    if (evento.key === 'Escape') cancelar();
  }

  lista.addEventListener('pointerdown', (evento) => {
    const asa = evento.target.closest('[data-asa]');
    if (asa) iniciar(evento, { id: asa.closest('[data-id]').dataset.id, origen: asa.closest('[data-id]') });
  });
  paleta.addEventListener('pointerdown', (evento) => {
    const asa = evento.target.closest('[data-asa-paleta]:not(:disabled)');
    if (asa) iniciar(evento, { tipo: asa.closest('[data-tipo]').dataset.tipo, origen: asa.closest('[data-tipo]') });
  });

  // ---------- Guardar ----------

  raiz.addEventListener('submit', () => {
    campoJson.value = JSON.stringify(bloques);
    raiz.dataset.guardando = '1';
  });
  window.addEventListener('beforeunload', (evento) => {
    if (raiz.dataset.sucio === '1' && !raiz.dataset.guardando) {
      evento.preventDefault();
      evento.returnValue = '';
    }
  });

  // ---------- Arranque ----------

  const primeroConError = bloques.find((b) => errores[b.id] && Object.keys(errores[b.id]).length > 0);
  seleccionado = primeroConError?.id ?? null;
  redibujar();
  if (primeroConError) panel.scrollIntoView({ block: 'nearest' });
})();
