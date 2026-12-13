// Comportamiento de la vidriera. Navegar, filtrar y buscar funciona sin JavaScript;
// esto suma el carrito, las sugerencias del buscador, la galería y los atajos.

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];
const PESOS = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const pesos = (centavos) => PESOS.format(centavos / 100);
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Crea un elemento con atributos e hijos. Los textos van siempre como texto, nunca como HTML.
function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(atributos)) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (clave === 'texto') nodo.textContent = valor;
    else if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? '' : valor);
  }
  nodo.append(...hijos.filter(Boolean));
  return nodo;
}

// Anuncia un cambio a los lectores de pantalla sin mover el foco ("2 productos en el carrito").
function anunciar(texto) {
  const region = $('[data-anuncio]');
  if (!region) return;
  region.textContent = '';
  setTimeout(() => (region.textContent = texto), 50);
}

// Los paneles (<dialog>) se cierran con sus botones [data-cerrar], con Escape o tocando afuera.
function prepararPanel(dialogo) {
  if (!dialogo) return;
  for (const boton of $$('[data-cerrar]', dialogo)) boton.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close();
  });
}

// ---------- Carrito (vive en el navegador; termina en /checkout o, si la tienda no lo usa, en WhatsApp) ----------

const carrito = (() => {
  const CLAVE = 'carrito';
  const MAXIMO = 50;
  const leer = () => {
    try {
      const datos = JSON.parse(localStorage.getItem(CLAVE) ?? '[]');
      // Los carritos guardados antes del cambio de SKU a ID traen el código en "sku": se leen igual.
      const actuales = Array.isArray(datos) ? datos.map((i) => (typeof i?.idProducto !== 'string' && typeof i?.sku === 'string' ? { cantidad: i.cantidad, idProducto: i.sku } : i)) : [];
      return actuales.filter((i) => typeof i?.idProducto === 'string' && Number.isInteger(i.cantidad) && i.cantidad > 0);
    } catch {
      return [];
    }
  };
  const guardar = (items) => {
    try {
      localStorage.setItem(CLAVE, JSON.stringify(items));
    } catch {
      // Sin almacenamiento (modo privado): el carrito dura lo que dura la página.
    }
    document.dispatchEvent(new CustomEvent('carrito-cambio'));
  };
  let enMemoria = null;
  const items = () => enMemoria ?? (enMemoria = leer());
  const fijar = (nuevos) => {
    enMemoria = nuevos;
    guardar(nuevos);
  };
  return {
    items,
    cantidadTotal: () => items().reduce((suma, i) => suma + i.cantidad, 0),
    agregar(idProducto, cantidad, maximo) {
      const actuales = items();
      const existente = actuales.find((i) => i.idProducto === idProducto);
      const tope = Math.min(maximo ?? MAXIMO, MAXIMO);
      if (existente) existente.cantidad = Math.min(existente.cantidad + cantidad, tope);
      else actuales.push({ idProducto, cantidad: Math.min(cantidad, tope) });
      fijar([...actuales]);
    },
    cambiar(idProducto, cantidad) {
      fijar(items().map((i) => (i.idProducto === idProducto ? { ...i, cantidad } : i)).filter((i) => i.cantidad > 0));
    },
    quitar(idProducto) {
      fijar(items().filter((i) => i.idProducto !== idProducto));
    },
    vaciar: () => fijar([]),
    reemplazar: (nuevos) => fijar(nuevos.map(({ idProducto, cantidad }) => ({ idProducto, cantidad }))),
  };
})();

function panelCarrito() {
  const dialogo = $('[data-carrito]');
  const botonAbrir = $('[data-abrir-carrito]');
  if (!dialogo || !botonAbrir) return { abrir() {} };
  prepararPanel(dialogo);
  botonAbrir.hidden = false;
  const contador = $('[data-contador-carrito]');
  const lista = $('[data-carrito-items]', dialogo);
  const pie = $('[data-carrito-pie]', dialogo);
  const conCheckout = 'checkout' in dialogo.dataset;

  function actualizarContador() {
    const n = carrito.cantidadTotal();
    contador.hidden = n === 0;
    contador.textContent = n > 99 ? '99+' : String(n);
    botonAbrir.setAttribute('aria-label', n ? `Carrito: ${plural(n, 'producto', 'productos')}` : 'Carrito vacío');
  }

  function vacio() {
    pie.hidden = true;
    lista.replaceChildren(
      el('div', { class: 'carrito-vacio' },
        el('p', { class: 'carrito-vacio-titulo', texto: 'Tu carrito está vacío' }),
        el('p', { texto: conCheckout ? 'Agregá productos para hacer tu pedido.' : 'Agregá productos y mandanos el pedido por WhatsApp.' }),
        el('button', { class: 'boton', type: 'button', texto: 'Ver productos', onclick: () => (dialogo.close(), location.assign('/')) })),
    );
  }

  async function dibujar() {
    const items = carrito.items();
    if (items.length === 0) return vacio();
    lista.setAttribute('aria-busy', 'true');
    // La primera vez, esqueletos con la forma de las líneas; al cambiar una cantidad no, para que no parpadee.
    if (!lista.querySelector('.carrito-linea')) {
      lista.replaceChildren(...items.slice(0, 3).map(() =>
        el('div', { class: 'carrito-esqueleto', 'aria-hidden': 'true' },
          el('span', { class: 'esqueleto esqueleto-foto' }),
          el('div', {}, el('span', { class: 'esqueleto esqueleto-linea' }), el('span', { class: 'esqueleto esqueleto-linea esqueleto-corto' })))));
    }
    let variantes = [];
    try {
      const respuesta = await fetch(`/api/carrito?ids=${encodeURIComponent(items.map((i) => i.idProducto).join(','))}`);
      ({ variantes } = await respuesta.json());
    } catch {
      lista.replaceChildren(el('p', { class: 'carrito-error', texto: 'No pudimos cargar el carrito. Revisá tu conexión y probá de nuevo.' }));
      return;
    } finally {
      lista.removeAttribute('aria-busy');
    }

    // Se ajusta lo guardado a lo que hay: productos que ya no están y cantidades mayores al stock.
    const porId = new Map(variantes.map((v) => [v.idProducto, v]));
    const ajustados = items
      .filter((i) => porId.has(i.idProducto))
      .map((i) => ({ ...i, cantidad: Math.min(i.cantidad, Math.max(porId.get(i.idProducto).disponibles, 0)) }));
    const cambiaron = ajustados.length !== items.length || ajustados.some((i, n) => i.cantidad !== items[n]?.cantidad);
    if (cambiaron) {
      carrito.vaciar();
      for (const i of ajustados) if (i.cantidad > 0) carrito.agregar(i.idProducto, i.cantidad);
    }
    const lineas = carrito.items().map((i) => ({ ...porId.get(i.idProducto), cantidad: i.cantidad }));
    if (lineas.length === 0) return vacio();

    lista.replaceChildren(
      ...(cambiaron ? [el('p', { class: 'carrito-aviso', texto: 'Actualizamos tu carrito con el stock disponible.' })] : []),
      el('ul', { class: 'carrito-lista' }, ...lineas.map(lineaCarrito)),
    );
    const total = lineas.reduce((suma, l) => suma + l.precioFinal * l.cantidad, 0);
    $('[data-carrito-total]', dialogo).textContent = pesos(total);
    if (conCheckout) $('[data-carrito-checkout]', dialogo).href = urlCheckout(lineas);
    else $('[data-carrito-enviar]', dialogo).href = mensajeWhatsapp(lineas, total);
    pie.hidden = false;
  }

  function lineaCarrito(l) {
    const cambiar = (delta) => {
      const nueva = Math.min(Math.max(l.cantidad + delta, 0), l.disponibles);
      if (nueva === 0) return quitar();
      carrito.cambiar(l.idProducto, nueva);
      anunciar(`${l.nombre}: ${plural(nueva, 'unidad', 'unidades')}`);
      dibujar();
    };
    const quitar = () => {
      carrito.quitar(l.idProducto);
      anunciar(`Quitaste ${l.nombre} del carrito`);
      dibujar();
    };
    return el('li', { class: 'carrito-linea' },
      el('a', { class: 'carrito-foto', href: l.url, tabindex: '-1', 'aria-hidden': 'true' },
        l.foto ? el('img', { src: l.foto, alt: '', width: 128, height: 160, loading: 'lazy', decoding: 'async' }) : el('span', { texto: l.nombre.charAt(0) })),
      el('div', { class: 'carrito-datos' },
        el('a', { class: 'carrito-nombre', href: l.url, texto: l.nombre }),
        l.detalle ? el('span', { class: 'carrito-detalle', texto: l.detalle }) : null,
        el('span', { class: 'carrito-precio', texto: pesos(l.precioFinal) }),
        el('div', { class: 'carrito-controles' },
          el('div', { class: 'cantidad-selector cantidad-selector-chico' },
            el('button', { class: 'cantidad-boton', type: 'button', 'aria-label': `Una unidad menos de ${l.nombre}`, texto: '−', onclick: () => cambiar(-1) }),
            el('span', { class: 'cantidad-valor', texto: String(l.cantidad), 'aria-label': `${plural(l.cantidad, 'unidad', 'unidades')}` }),
            el('button', {
              class: 'cantidad-boton', type: 'button', 'aria-label': `Una unidad más de ${l.nombre}`, texto: '+',
              disabled: l.cantidad >= l.disponibles, onclick: () => cambiar(1),
            })),
          el('button', { class: 'enlace carrito-quitar', type: 'button', texto: 'Quitar', 'aria-label': `Quitar ${l.nombre}`, onclick: quitar }))),
      el('strong', { class: 'carrito-subtotal', texto: pesos(l.precioFinal * l.cantidad) }));
  }

  function mensajeWhatsapp(lineas, total) {
    const renglones = lineas.map((l) =>
      `• ${l.cantidad} × ${l.nombre}${l.detalle ? ` (${l.detalle})` : ''} — ${pesos(l.precioFinal * l.cantidad)}\n   ID ${l.idProducto}`);
    const texto = [
      `¡Hola ${dialogo.dataset.tienda}! Quiero hacer este pedido:`,
      '',
      ...renglones,
      '',
      `Total: ${pesos(total)}`,
      '',
      '¿Me confirmás el stock y cómo seguimos con el pago y el envío?',
    ].filter((r) => r !== null).join('\n');
    return `https://wa.me/${dialogo.dataset.whatsapp}?text=${encodeURIComponent(texto)}`;
  }

  botonAbrir.addEventListener('click', () => abrir());
  // Si se cambia el carrito estando en el checkout, el checkout se vuelve a armar con lo nuevo al cerrar el panel.
  let alAbrir = '';
  dialogo.addEventListener('close', () => {
    if (location.pathname !== '/checkout' || JSON.stringify(carrito.items()) === alAbrir) return;
    location.assign(carrito.items().length ? urlCheckout(carrito.items()) : '/checkout');
  });
  document.addEventListener('carrito-cambio', actualizarContador);
  window.addEventListener('storage', (evento) => evento.key === 'carrito' && actualizarContador());
  actualizarContador();

  function abrir() {
    alAbrir = JSON.stringify(carrito.items());
    dialogo.showModal();
    dibujar();
  }
  return { abrir };
}

// /checkout?id=A&cantidad=2&id=B&cantidad=1
function urlCheckout(lineas) {
  const parametros = new URLSearchParams();
  for (const { idProducto, cantidad } of lineas) {
    parametros.append('id', idProducto);
    parametros.append('cantidad', String(cantidad));
  }
  return `/checkout?${parametros}`;
}

// ---------- Checkout: total en vivo según la entrega y el pago elegidos ----------

function checkout(panel) {
  const datosScript = document.getElementById('datos-checkout');
  if (!datosScript) return;
  const datos = JSON.parse(datosScript.textContent);
  // Se entró a /checkout sin productos en el link: se arma con el carrito guardado, si hay.
  if (datos.sinItems) {
    if (carrito.items().length) location.replace(urlCheckout(carrito.items()));
    return;
  }
  // Lo que quedó en el checkout (con el stock de ahora) pasa a ser el carrito.
  if (JSON.stringify(carrito.items()) !== JSON.stringify(datos.carrito)) carrito.reemplazar(datos.carrito);

  const formulario = $('[data-checkout-formulario]');
  if (!formulario) return;
  const direccion = $('[data-direccion]', formulario);
  const total = (clave) => $(`[data-total="${clave}"]`, formulario);
  const elegido = (nombre) => $(`input[name="${nombre}"]:checked`, formulario)?.value;
  const selectorProvincia = $('[data-provincia]', formulario);

  // La regla del costo del envío, en miniatura y solo para mostrar: el servidor la vuelve a calcular al confirmar (ver costoEnvio en pedidos.js).
  // Una provincia con precio propio cobra ese precio (0 es gratis); si no, el costo base (null: se coordina después).
  const tieneTabla = (e) => Object.keys(e.preciosProvincia).length > 0;
  const costoLista = (e, provincia) => (Object.hasOwn(e.preciosProvincia, provincia) ? e.preciosProvincia[provincia] : e.costo);
  function costoEnvio(e, provincia) {
    if (!e || (tieneTabla(e) && !provincia)) return null;
    const costo = costoLista(e, provincia);
    if (costo === null) return null;
    return e.gratisDesde !== null && datos.subtotal >= e.gratisDesde ? 0 : costo;
  }

  function actualizar() {
    const entrega = datos.entregas.find((e) => e.id === elegido('entrega'));
    const provincia = selectorProvincia?.value ?? '';
    // Hay formas de pago que no se pueden usar con la entrega elegida: el efectivo, con las que no lo aceptan; y Mercado Pago (cobra en el
    // momento, en línea), con las que tienen el costo a coordinar, porque todavía no hay un monto final.
    const mercadoPagoEnLinea = datos.pagos.some((p) => p.clave === 'mercadopago' && p.enLinea);
    const noDisponibles = {
      efectivo: Boolean(entrega && !entrega.aceptaEfectivo),
      mercadopago: Boolean(entrega && costoLista(entrega, provincia) === null && mercadoPagoEnLinea),
    };
    for (const [clave, noDisponible] of Object.entries(noDisponibles)) {
      const opcion = $(`[data-opcion-pago="${clave}"]`, formulario);
      if (!opcion) continue;
      const radio = $('input', opcion);
      radio.disabled = noDisponible;
      if (noDisponible) radio.checked = false;
      opcion.classList.toggle('no-disponible', noDisponible);
      const nota = $('[data-sin-opcion]', opcion);
      if (nota) nota.hidden = !noDisponible;
    }
    const pago = datos.pagos.find((p) => p.clave === elegido('pago'));
    // Con Mercado Pago en línea se avisa que se va a pagar en el momento.
    const enMercadoPago = Boolean(pago?.clave === 'mercadopago' && pago.enLinea);
    $('[data-nota-mp]', formulario).hidden = !enMercadoPago;
    $('[data-nota-comun]', formulario).hidden = enMercadoPago;

    // La dirección solo cuando hay que mandarlo. Deshabilitada no se valida ni se envía.
    const conDireccion = entrega ? entrega.tipo === 'domicilio' : datos.entregas.some((e) => e.tipo === 'domicilio');
    direccion.hidden = !conDireccion;
    direccion.disabled = !conDireccion;

    const porcentaje = pago?.descuento ?? 0;
    const descuento = Math.round((datos.subtotal * porcentaje) / 100);
    const envio = costoEnvio(entrega, provincia);
    total('porcentaje').textContent = String(porcentaje);
    total('descuento').textContent = `−${pesos(descuento)}`;
    $('[data-fila-descuento]', formulario).hidden = descuento === 0;
    total('envio').textContent = !entrega ? 'Elegí la entrega'
      : envio === null ? (tieneTabla(entrega) && !provincia ? 'Elegí la provincia' : 'A coordinar')
      : envio === 0 ? 'Gratis' : pesos(envio);
    total('total').textContent = pesos(datos.subtotal - descuento + (envio ?? 0));
    $('[data-mas-envio]', formulario).hidden = !(entrega && envio === null);

    // Lo que cuesta cada entrega con precio por provincia, según la provincia elegida.
    for (const e of datos.entregas.filter(tieneTabla)) {
      const etiqueta = $(`[data-entrega-costo="${e.id}"]`, formulario);
      if (!etiqueta) continue;
      const costo = costoEnvio(e, provincia);
      etiqueta.textContent = !provincia ? 'Según provincia' : costo === null ? 'A coordinar' : costo === 0 ? 'Gratis' : pesos(costo);
      etiqueta.classList.toggle('gratis', costo === 0);
    }
  }
  formulario.addEventListener('change', (evento) => {
    if (evento.target.matches('[data-entrega], [data-pago], [data-provincia]')) actualizar();
  });
  actualizar();

  // "Modificar el carrito" abre el panel del carrito en vez de irse.
  $('[data-editar-carrito]', formulario)?.addEventListener('click', (evento) => {
    evento.preventDefault();
    panel.abrir();
  });

  const boton = $('[data-confirmar]', formulario);
  formulario.addEventListener('submit', (evento) => {
    if (!formulario.checkValidity()) {
      // Marca lo que falta en el primer campo con problemas, con el mensaje del navegador.
      evento.preventDefault();
      formulario.reportValidity();
      return;
    }
    // Evita pedidos duplicados por doble clic.
    setTimeout(() => (boton.disabled = true), 0);
    boton.setAttribute('aria-busy', 'true');
  });
  // Si se vuelve a la página con "atrás", el botón tiene que andar de nuevo.
  window.addEventListener('pageshow', () => {
    boton.disabled = false;
    boton.removeAttribute('aria-busy');
  });
}

// ---------- Pedido confirmado ----------

function paginaDePedido() {
  if ($('[data-pedido-nuevo]')) {
    carrito.vaciar();
    // Sin el ?nuevo=1: si después se vuelve a abrir el link, no se vacía un carrito nuevo.
    history.replaceState(null, '', location.pathname);
  }
  for (const boton of $$('[data-copiar]')) {
    const texto = $('[data-copiar-texto]', boton);
    boton.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(boton.dataset.copiar);
        texto.textContent = '¡Copiado!';
        anunciar('Copiado');
      } catch {
        texto.textContent = 'Copialo a mano';
      }
      setTimeout(() => (texto.textContent = 'Copiar'), 2000);
    });
  }
}

// ---------- Ficha: variantes, cantidad, agregar al carrito ----------

function fichaDeProducto(panel) {
  const datos = document.getElementById('variantes');
  if (!datos) return;
  const variantes = JSON.parse(datos.textContent);
  const radios = $$('[data-atributo]');
  const grupos = radios.length ? Math.max(...radios.map((r) => Number(r.dataset.atributo))) + 1 : 0;
  const campo = (nombre) => $(`[data-${nombre}]`);
  const e = Object.fromEntries(
    ['precio', 'precio-lista', 'off', 'off-numero', 'cuota', 'transferencia', 'stock', 'id-producto', 'whatsapp',
      'comprar', 'avisame', 'cantidad', 'agregar', 'barra-precio', 'barra-agregar', 'barra-compra'].map((n) => [n, campo(n)]),
  );
  const nombre = $('[data-ficha]').dataset.nombre;

  const elegidos = () =>
    Array.from({ length: grupos }, (_, n) => radios.find((r) => r.dataset.atributo === String(n) && r.checked)?.value);
  const coincide = (variante, valores) => variante.valores.every((valor, n) => valores[n] === undefined || valor === valores[n]);
  let actual = variantes.find((v) => coincide(v, elegidos())) ?? variantes[0];

  // Marca las opciones que no existen o no tienen stock combinadas con lo demás que está elegido.
  function marcarDisponibilidad(valores) {
    for (const radio of radios) {
      const n = Number(radio.dataset.atributo);
      const prueba = valores.map((valor, i) => (i === n ? radio.value : valor));
      const variante = variantes.find((v) => coincide(v, prueba));
      radio.closest('.opcion').classList.toggle('sin-stock', !variante || !variante.hayStock);
    }
  }

  function mostrar(variante) {
    actual = variante;
    e.precio.textContent = variante.precio;
    e['precio-lista'].hidden = !variante.precioLista;
    e['precio-lista'].textContent = variante.precioLista ?? '';
    e.off.hidden = !variante.off;
    e['off-numero'].textContent = variante.off ?? '';
    if (e.cuota) e.cuota.textContent = variante.cuota;
    if (e.transferencia) e.transferencia.textContent = variante.transferencia;
    e.stock.textContent = variante.stock.texto;
    e.stock.className = `stock ${variante.stock.clase}`;
    e['id-producto'].textContent = variante.idProducto;
    if (e.whatsapp && variante.whatsapp) e.whatsapp.href = variante.whatsapp;
    if (e.comprar) {
      e.comprar.hidden = !variante.hayStock;
      if (e.avisame) {
        e.avisame.hidden = variante.hayStock;
        e.avisame.href = variante.avisame;
      }
      e.cantidad.max = variante.disponibles;
      e.cantidad.value = Math.min(Math.max(Number(e.cantidad.value) || 1, 1), Math.max(variante.disponibles, 1));
      e['barra-precio'].textContent = variante.precio;
      e['barra-agregar'].disabled = !variante.hayStock;
    }
  }

  function alCambiar(evento) {
    const cambiado = Number(evento.target.dataset.atributo);
    let valores = elegidos();
    let variante = variantes.find((v) => coincide(v, valores));
    // Si la combinación no existe, se acomodan los otros atributos a una que sí exista (mejor con stock).
    if (!variante) {
      const candidatas = variantes.filter((v) => v.valores[cambiado] === valores[cambiado]);
      variante = candidatas.find((v) => v.hayStock) ?? candidatas[0];
      for (const radio of radios) radio.checked = radio.value === variante.valores[Number(radio.dataset.atributo)];
      valores = elegidos();
    }
    valores.forEach((valor, n) => ($(`[data-elegido="${n}"]`).textContent = valor));
    marcarDisponibilidad(valores);
    mostrar(variante);
  }
  for (const radio of radios) radio.addEventListener('change', alCambiar);
  marcarDisponibilidad(elegidos());

  if (!e.comprar) return;

  // Cantidad: botones − / + y el campo, siempre entre 1 y el stock.
  const acotar = () => {
    e.cantidad.value = Math.min(Math.max(Number.parseInt(e.cantidad.value, 10) || 1, 1), Math.max(actual.disponibles, 1));
  };
  for (const boton of $$('[data-cantidad-cambio]')) {
    boton.addEventListener('click', () => {
      e.cantidad.value = Number(e.cantidad.value) + Number(boton.dataset.cantidadCambio);
      acotar();
    });
  }
  e.cantidad.addEventListener('change', acotar);

  function agregar() {
    if (!actual.hayStock) return;
    acotar();
    const cantidad = Number(e.cantidad.value);
    carrito.agregar(actual.idProducto, cantidad, actual.disponibles);
    anunciar(`Agregaste ${plural(cantidad, 'unidad', 'unidades')} de ${nombre} al carrito`);
    e.agregar.classList.add('agregado');
    setTimeout(() => e.agregar.classList.remove('agregado'), 900);
    panel.abrir();
  }
  e.agregar.disabled = false;
  e.agregar.addEventListener('click', agregar);
  e['barra-agregar'].addEventListener('click', agregar);
  mostrar(actual);

  // Barra fija del celular: aparece cuando el botón "Agregar" queda arriba, fuera de la pantalla.
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entrada]) => {
      const visible = actual.hayStock && !entrada.isIntersecting && entrada.boundingClientRect.bottom < 0;
      e['barra-compra'].classList.toggle('visible', visible);
      e['barra-compra'].setAttribute('aria-hidden', String(!visible));
      e['barra-agregar'].tabIndex = visible ? 0 : -1;
    }).observe(e.comprar);
  }
}

// ---------- Compartir ----------

function botonCompartir() {
  const boton = $('[data-compartir]');
  if (!boton) return;
  boton.addEventListener('click', async () => {
    const datos = { title: document.title, url: location.href };
    if (navigator.share) {
      try {
        await navigator.share(datos);
      } catch {
        // El visitante cerró el menú de compartir.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(location.href);
      anunciar('Copiamos el link del producto');
      boton.classList.add('copiado');
      setTimeout(() => boton.classList.remove('copiado'), 1500);
    } catch {
      anunciar('No pudimos copiar el link. Copialo desde la barra de direcciones.');
    }
  });
}

// ---------- Buscador con sugerencias ----------

function buscador() {
  const dialogo = $('[data-buscador]');
  const abrir = $('[data-abrir-buscador]');
  if (!dialogo || !abrir) return;
  prepararPanel(dialogo);
  const entrada = $('[data-buscador-entrada]', dialogo);
  const sugerencias = $('[data-sugerencias]', dialogo);
  abrir.addEventListener('click', (evento) => {
    evento.preventDefault();
    dialogo.showModal();
    entrada.select();
  });
  document.addEventListener('keydown', (evento) => {
    // "/" abre el buscador, como en muchos sitios, salvo que se esté escribiendo en un campo.
    if (evento.key === '/' && !evento.target.closest('input, textarea, select, [contenteditable]') && !dialogo.open) {
      evento.preventDefault();
      dialogo.showModal();
      entrada.select();
    }
  });

  let espera;
  let pedido;
  entrada.addEventListener('input', () => {
    clearTimeout(espera);
    const texto = entrada.value.trim();
    if (texto.length < 2) return sugerencias.replaceChildren();
    espera = setTimeout(async () => {
      pedido?.abort();
      pedido = new AbortController();
      if (!sugerencias.firstChild) sugerencias.replaceChildren(el('div', { class: 'sugerencias-cargando', 'aria-hidden': 'true' }, el('span', { class: 'esqueleto esqueleto-linea' }), el('span', { class: 'esqueleto esqueleto-linea esqueleto-corto' })));
      try {
        const respuesta = await fetch(`/api/buscar?q=${encodeURIComponent(texto)}`, { signal: pedido.signal });
        mostrarSugerencias(texto, await respuesta.json());
      } catch (error) {
        if (error.name !== 'AbortError') sugerencias.replaceChildren();
      }
    }, 180);
  });

  function mostrarSugerencias(texto, { total, productos }) {
    if (total === 0) {
      sugerencias.replaceChildren(el('p', { class: 'sugerencias-vacio', texto: `No encontramos "${texto}". Probá con otra palabra.` }));
      return;
    }
    // replaceChildren convierte null en el texto "null": por eso el filter.
    sugerencias.replaceChildren(...[
      el('ul', { class: 'sugerencias-lista', role: 'list' },
        ...productos.map((p) =>
          el('li', {},
            el('a', { class: 'sugerencia', href: p.url },
              el('span', { class: 'sugerencia-foto', 'aria-hidden': 'true' },
                p.foto ? el('img', { src: p.foto, alt: '', width: 128, height: 160, loading: 'lazy', decoding: 'async' }) : el('span', { texto: p.nombre.charAt(0) })),
              el('span', { class: 'sugerencia-nombre', texto: p.nombre }),
              el('span', { class: 'sugerencia-precio', texto: p.precio }))))),
      total > productos.length
        ? el('a', { class: 'sugerencias-todas', href: `/buscar?q=${encodeURIComponent(texto)}`, texto: `Ver los ${total} resultados` })
        : null,
    ].filter(Boolean));
  }
}

// ---------- Catálogo: orden y "Ver más" ----------

function selectorDeOrden() {
  const formulario = $('[data-ordenar]');
  if (!formulario) return;
  $('[data-sin-js]', formulario).hidden = true;
  $('select', formulario).addEventListener('change', () => formulario.submit());
}

// Trae la página siguiente y suma sus productos a la grilla, sin recargar. Sin JavaScript es un link común.
function verMas() {
  const boton = $('[data-ver-mas]');
  const grilla = $('[data-grilla]');
  if (!boton || !grilla) return;
  boton.addEventListener('click', async (evento) => {
    evento.preventDefault();
    boton.setAttribute('aria-busy', 'true');
    boton.textContent = 'Cargando…';
    try {
      const html = await (await fetch(boton.href)).text();
      const pagina = new DOMParser().parseFromString(html, 'text/html');
      const nuevos = $$('[data-grilla] > li', pagina);
      // Sin view-transition-name en lo agregado, para que no se repitan nombres en la página.
      for (const foto of $$('.foto', pagina)) foto.style.removeProperty('view-transition-name');
      grilla.append(...nuevos);
      nuevos[0]?.querySelector('a')?.focus({ preventScroll: true });
      anunciar(`Se cargaron ${plural(nuevos.length, 'producto más', 'productos más')}`);
      const siguiente = $('[data-ver-mas]', pagina);
      $('[data-mostrando]').textContent = $('[data-mostrando]', pagina)?.textContent ?? '';
      history.replaceState(null, '', boton.href);
      if (siguiente) {
        boton.href = siguiente.href;
        boton.textContent = 'Ver más productos';
      } else {
        boton.closest('.paginacion').remove();
      }
    } catch {
      boton.textContent = 'No se pudo cargar. Tocá para reintentar';
    } finally {
      boton.removeAttribute('aria-busy');
    }
  });
}

// ---------- Catálogo: la segunda foto de cada tarjeta ----------
// La foto que aparece al pasar el mouse viene con data-src y no se descarga hasta el primer hover (o foco con el
// teclado). En el celular, sin mouse, no se pide nunca: no se vería. Con delegación, también vale para las tarjetas
// que agrega "Ver más".

function fotosAlternativas() {
  const cargar = (evento) => {
    if (evento.pointerType && evento.pointerType !== 'mouse') return;
    const tarjeta = evento.target.closest?.('.tarjeta-producto');
    const foto = tarjeta && $('img[data-src]', tarjeta);
    if (!foto) return;
    foto.src = foto.dataset.src;
    foto.removeAttribute('data-src');
  };
  document.addEventListener('pointerover', cargar, { passive: true });
  document.addEventListener('focusin', cargar);
}

// ---------- Portada: carrusel de banners ----------

function carrusel() {
  const contenedor = $('[data-carrusel]');
  const pista = contenedor && $('[data-pista]', contenedor);
  if (!pista) return;
  const diapositivas = [...pista.children];
  const puntos = $$('[data-punto]', contenedor);
  // Los banners de una sola pantalla se esconden con CSS en la otra: se cuentan solo los que se ven (los escondidos no ocupan lugar en la pista).
  const visibles = () => diapositivas.filter((d) => d.offsetWidth > 0);
  const actual = () => Math.round(pista.scrollLeft / pista.clientWidth);

  const ir = (indice) => {
    const total = visibles().length;
    if (total > 1) pista.scrollTo({ left: (((indice % total) + total) % total) * pista.clientWidth, behavior: 'smooth' });
  };
  $('[data-anterior]', contenedor)?.addEventListener('click', () => ir(actual() - 1));
  $('[data-siguiente]', contenedor)?.addEventListener('click', () => ir(actual() + 1));
  for (const punto of puntos) punto.addEventListener('click', () => ir(visibles().indexOf(diapositivas[Number(punto.dataset.punto)])));

  const marcarPuntos = () => {
    const vista = visibles()[actual()];
    for (const punto of puntos) {
      if (diapositivas[Number(punto.dataset.punto)] === vista) punto.setAttribute('aria-current', 'true');
      else punto.removeAttribute('aria-current');
    }
  };
  // Con la pantalla de ahora: "n de total" entre los que se ven, y sin flechas ni puntos si hay uno solo.
  const ajustar = () => {
    const lista = visibles();
    lista.forEach((d, n) => d.setAttribute('aria-label', `${n + 1} de ${lista.length}`));
    contenedor.classList.toggle('carrusel-sin-controles', lista.length < 2);
    marcarPuntos();
  };
  ajustar();
  matchMedia('(max-width: 640px)').addEventListener('change', ajustar);

  // Los puntos siguen al banner visible, también cuando se desliza con el dedo.
  let espera;
  pista.addEventListener('scroll', () => {
    clearTimeout(espera);
    espera = setTimeout(marcarPuntos, 60);
  });

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let pausado = false;
  for (const [evento, valor] of [['mouseenter', true], ['mouseleave', false], ['focusin', true], ['focusout', false], ['touchstart', true]]) {
    contenedor.addEventListener(evento, () => (pausado = valor), { passive: true });
  }
  setInterval(() => !pausado && !document.hidden && ir(actual() + 1), 6000);
}

// ---------- Portada: los bloques que arma la tienda en Diseñar ----------

const MENOS_MOVIMIENTO = matchMedia('(prefers-reduced-motion: reduce)');

// Los bloques con "Al aparecer en pantalla" entran con un movimiento corto la primera vez que se ven. La cabecera pone la clase js-anima en <html>
// (que los esconde) y la saca sola si este archivo no avisa a tiempo que llegó: así, sin JavaScript o con una conexión que falla, nada queda escondido.
function animacionesDeEntrada() {
  window.tiendaLista = true;
  const bloques = $$('.anima');
  if (!bloques.length || !document.documentElement.classList.contains('js-anima')) return;
  if (!('IntersectionObserver' in window)) {
    for (const bloque of bloques) bloque.classList.add('visible');
    return;
  }
  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      entrada.target.classList.add('visible');
      observador.unobserve(entrada.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  for (const bloque of bloques) observador.observe(bloque);
}

// Las tiras que se deslizan (productos y fotos): en la computadora, flechas que aparecen solo si hay más de lo que entra y se esconden en cada punta.
function tirasDeslizables() {
  for (const tira of $$('[data-deslizable]')) {
    const pista = $('[data-pista]', tira);
    const anterior = $('[data-anterior]', tira);
    const siguiente = $('[data-siguiente]', tira);
    if (!pista || !anterior || !siguiente) continue;
    const mover = (sentido) => pista.scrollBy({ left: sentido * Math.max(pista.clientWidth * 0.85, 200), behavior: MENOS_MOVIMIENTO.matches ? 'auto' : 'smooth' });
    anterior.addEventListener('click', () => mover(-1));
    siguiente.addEventListener('click', () => mover(1));
    const actualizar = () => {
      const sobra = pista.scrollWidth - pista.clientWidth;
      const enfocada = document.activeElement;
      anterior.hidden = sobra <= 2 || pista.scrollLeft <= 2;
      siguiente.hidden = sobra <= 2 || pista.scrollLeft >= sobra - 2;
      // Si la flecha que tenía el foco se escondió (se llegó a la punta), el foco pasa a la otra.
      if (enfocada === siguiente && siguiente.hidden && !anterior.hidden) anterior.focus();
      if (enfocada === anterior && anterior.hidden && !siguiente.hidden) siguiente.focus();
    };
    let cuadro;
    pista.addEventListener('scroll', () => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(actualizar);
    }, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(actualizar).observe(pista);
    else addEventListener('resize', actualizar);
    actualizar();
  }
}

// Las cuentas regresivas corren cada segundo (el servidor las dibuja con lo que faltaba al abrir la página). Al llegar a cero, el bloque se esconde.
function cuentasRegresivas() {
  const relojes = $$('[data-cuenta]');
  if (!relojes.length) return;
  const dos = (n) => String(n).padStart(2, '0');
  const tic = () => {
    const ahora = Date.now();
    for (const reloj of relojes) {
      const fin = Date.parse(reloj.dataset.cuenta);
      if (Number.isNaN(fin)) continue;
      const falta = Math.max(0, Math.floor((fin - ahora) / 1000));
      if (!falta) {
        const bloque = reloj.closest('.bloque');
        if (bloque) bloque.hidden = true;
        continue;
      }
      const valores = { dias: Math.floor(falta / 86400), horas: Math.floor((falta % 86400) / 3600), minutos: Math.floor((falta % 3600) / 60), segundos: falta % 60 };
      for (const [clave, valor] of Object.entries(valores)) {
        const numero = $(`[data-${clave}]`, reloj);
        if (numero && numero.textContent !== dos(valor)) numero.textContent = dos(valor);
      }
    }
  };
  tic();
  setInterval(tic, 1000);
}

// Separa una cifra escrita por la tienda en lo que va antes, el número y lo que va después: "+1.500" → "+", 1500, ""; "4,9" → 4.9 (un decimal);
// "24 hs" → 24, " hs". Un año ("2010") no lleva punto de miles. Sin un número adentro, null.
function partesDeCifra(texto) {
  const partes = /^(\D*?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(.*)$/s.exec(String(texto ?? ''));
  if (!partes) return null;
  const [, antes, entero, decimales = '', despues] = partes;
  const valor = Number(entero.replaceAll('.', '') + (decimales ? `.${decimales}` : ''));
  if (!Number.isFinite(valor)) return null;
  return { antes, valor, decimales: decimales.length, miles: entero.includes('.'), despues };
}

// Los números de un bloque "Números" cuentan desde cero la primera vez que se ven, respetando lo que rodea a la cifra y su formato.
function numerosQueCuentan() {
  const cifras = $$('[data-cifra]');
  if (!cifras.length || MENOS_MOVIMIENTO.matches || !('IntersectionObserver' in window)) return;
  const contar = (cifra) => {
    const original = cifra.textContent;
    const partes = partesDeCifra(original.trim());
    if (!partes || partes.valor === 0) return;
    const formato = new Intl.NumberFormat('es-AR', { minimumFractionDigits: partes.decimales, maximumFractionDigits: partes.decimales, useGrouping: partes.miles });
    const inicio = performance.now();
    const DURACION = 1400;
    const paso = (ahora) => {
      const avance = Math.min(1, (ahora - inicio) / DURACION);
      const suave = 1 - (1 - avance) ** 3;
      cifra.textContent = avance < 1 ? `${partes.antes}${formato.format(partes.valor * suave)}${partes.despues}` : original;
      if (avance < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  };
  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      observador.unobserve(entrada.target);
      contar(entrada.target);
    }
  }, { threshold: 0.6 });
  for (const cifra of cifras) observador.observe(cifra);
}

// Videos: la portada con el botón de reproducir se cambia por el reproductor recién al tocarla (hasta entonces la página no carga nada de YouTube ni de Vimeo).
// Con Ctrl o Cmd se abre el video en otra pestaña, como cualquier enlace.
function videos() {
  for (const caja of $$('[data-video]')) {
    const portada = $('.video-portada', caja);
    if (!portada || !/^https:\/\//.test(caja.dataset.video)) continue;
    portada.addEventListener('click', (evento) => {
      if (evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.button !== 0) return;
      evento.preventDefault();
      const reproductor = el('iframe', {
        src: caja.dataset.video,
        title: caja.dataset.videoTitulo || 'Video',
        allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
        allowfullscreen: true,
        referrerpolicy: 'strict-origin-when-cross-origin',
      });
      portada.replaceWith(reproductor);
      reproductor.focus();
    });
  }
}

// ---------- Ficha: galería y visor de fotos ----------

function galeria() {
  const pista = $('[data-galeria-pista]');
  if (!pista) return;
  const diapositivas = [...pista.children]; // una por foto, en el orden de la ficha
  const miniaturas = $$('[data-galeria-ir]');
  const visibles = () => diapositivas.filter((d) => !d.hidden);
  const actual = () => Math.round(pista.scrollLeft / pista.clientWidth); // lugar entre las que se ven
  const ir = (n) => {
    const lugar = visibles().indexOf(diapositivas[n]);
    if (lugar !== -1) pista.scrollTo({ left: lugar * pista.clientWidth, behavior: 'smooth' });
  };
  const marcarMiniatura = () => {
    const vista = visibles()[actual()];
    for (const m of miniaturas) {
      if (diapositivas[Number(m.dataset.galeriaIr)] === vista) m.setAttribute('aria-current', 'true');
      else m.removeAttribute('aria-current');
    }
  };
  for (const miniatura of miniaturas) miniatura.addEventListener('click', () => ir(Number(miniatura.dataset.galeriaIr)));
  pista.addEventListener('keydown', (evento) => {
    const lugar = actual();
    const ultimo = visibles().length - 1;
    if (evento.key === 'ArrowRight') pista.scrollTo({ left: Math.min(lugar + 1, ultimo) * pista.clientWidth, behavior: 'smooth' });
    if (evento.key === 'ArrowLeft') pista.scrollTo({ left: Math.max(lugar - 1, 0) * pista.clientWidth, behavior: 'smooth' });
  });
  let espera;
  pista.addEventListener('scroll', () => {
    clearTimeout(espera);
    espera = setTimeout(marcarMiniatura, 60);
  });

  // Fotos por opción (por ejemplo, por color): al elegir una opción se ven sus fotos y las generales (las que no tienen opción). Si ninguna sirviera, se ven todas.
  if (diapositivas.some((d) => d.dataset.valor)) {
    const filtrar = () => {
      const elegidos = $$('[data-atributo]:checked').map((radio) => radio.value);
      const sirve = (d) => !d.dataset.valor || elegidos.includes(d.dataset.valor);
      const hayAlguna = diapositivas.some(sirve);
      const firma = () => diapositivas.map((d) => (d.hidden ? 0 : 1)).join('');
      const antes = firma();
      diapositivas.forEach((d, n) => {
        d.hidden = hayAlguna && !sirve(d);
        const miniatura = miniaturas.find((m) => Number(m.dataset.galeriaIr) === n);
        if (miniatura) miniatura.hidden = d.hidden;
      });
      const tira = $('.galeria-miniaturas');
      if (tira) tira.hidden = visibles().length < 2;
      // Solo si cambió lo que se ve: volver a la primera foto. Elegir otro talle, por ejemplo, no mueve la galería.
      if (firma() !== antes) pista.scrollTo({ left: 0, behavior: 'auto' });
      marcarMiniatura();
    };
    document.addEventListener('change', (evento) => evento.target.matches?.('[data-atributo]') && filtrar());
    filtrar();
  }

  // Visor a pantalla completa al tocar una foto (se pasa solo por las que se ven).
  const visor = $('[data-visor]');
  if (!visor) return;
  prepararPanel(visor);
  const fotos = JSON.parse($('[data-visor-fotos]', visor).textContent);
  const imagen = $('[data-visor-foto]', visor);
  const contador = $('[data-visor-contador]', visor);
  const permitidas = () => diapositivas.map((_, n) => n).filter((n) => !diapositivas[n].hidden);
  let indice = 0;
  const mostrar = (n) => {
    indice = n;
    const lista = permitidas();
    const lugar = lista.indexOf(n) + 1;
    imagen.src = fotos[n];
    imagen.alt = `Foto ${lugar} de ${lista.length}`;
    contador.textContent = lista.length > 1 ? `${lugar} / ${lista.length}` : '';
  };
  const paso = (delta) => {
    const lista = permitidas();
    const lugar = Math.max(lista.indexOf(indice), 0);
    mostrar(lista[(lugar + delta + lista.length) % lista.length]);
  };
  for (const boton of $$('[data-ampliar]')) {
    boton.addEventListener('click', () => {
      mostrar(Number(boton.dataset.ampliar));
      visor.showModal();
    });
  }
  for (const boton of $$('[data-visor-paso]', visor)) boton.addEventListener('click', () => paso(Number(boton.dataset.visorPaso)));
  visor.addEventListener('keydown', (evento) => {
    if (evento.key === 'ArrowRight') paso(1);
    if (evento.key === 'ArrowLeft') paso(-1);
  });
  // Deslizar con el dedo para pasar de foto.
  let inicioX = null;
  visor.addEventListener('touchstart', (evento) => (inicioX = evento.touches[0].clientX), { passive: true });
  visor.addEventListener('touchend', (evento) => {
    if (inicioX === null) return;
    const delta = evento.changedTouches[0].clientX - inicioX;
    if (Math.abs(delta) > 50) paso(delta < 0 ? 1 : -1);
    inicioX = null;
  });
}

// ---------- Cabecera: el menú de categorías y el botón "Más" ----------
// Las categorías que no entran en la barra pasan solas a "Más" (con sus subcategorías), y se recalcula al achicar o agrandar
// la ventana. Hasta que esto corre, el CSS recorta lo que sobra: nunca se pisa con los íconos de la derecha.

function menuDeCategorias() {
  const nav = $('[data-navegacion]');
  const lista = nav && $('.navegacion-lista', nav);
  if (!lista) return;
  const items = [...lista.children];
  const submenu = el('ul', { class: 'submenu' });
  const mas = el('li', { class: 'navegacion-item con-submenu navegacion-mas', hidden: true },
    el('button', { type: 'button', 'aria-haspopup': 'true', 'aria-label': 'Más categorías' }, 'Más'),
    submenu);
  $('button', mas).insertAdjacentHTML('beforeend',
    '<svg class="icono" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6"/></svg>');
  lista.append(mas);

  // Una categoría y sus subcategorías, como filas de la lista de "Más".
  const filasDe = (li) => [
    el('li', {}, el('a', { class: 'submenu-categoria', href: $(':scope > a', li).getAttribute('href'), texto: $(':scope > a', li).textContent.trim() })),
    ...$$('.submenu li:not(:first-child) a', li).map((a) => el('li', {}, el('a', { class: 'submenu-sub', href: a.getAttribute('href'), texto: a.textContent.trim() }))),
  ];

  const ajustar = () => {
    if (getComputedStyle(nav).display === 'none') return; // en el celular la barra no se muestra
    for (const li of items) li.hidden = false;
    mas.hidden = true;
    submenu.replaceChildren();
    if (lista.scrollWidth <= nav.clientWidth + 1) return;

    mas.hidden = false;
    const separacion = parseFloat(getComputedStyle(lista).columnGap) || 0;
    const limite = nav.clientWidth - mas.offsetWidth - separacion;
    let usado = 0;
    const corte = items.findIndex((li) => (usado += li.offsetWidth + separacion) - separacion > limite);
    if (corte === -1) {
      mas.hidden = true;
      return;
    }
    const ocultos = items.slice(corte);
    for (const li of ocultos) li.hidden = true;
    submenu.replaceChildren(...ocultos.flatMap(filasDe));
  };

  let pendiente = false;
  const siguiente = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => ((pendiente = false), ajustar()));
  };
  ajustar();
  nav.classList.add('ajustada');
  new ResizeObserver(siguiente).observe(nav);
  // Cuando llega la tipografía los textos cambian de ancho.
  document.fonts?.ready.then(siguiente);
}

// ---------- Desplegables (menú del celular y filtros) ----------
// Se cierran con Escape o al tocar afuera.

function desplegable(menu, alCambiar) {
  if (!menu) return;
  document.addEventListener('keydown', (evento) => {
    if (evento.key === 'Escape' && menu.open) {
      menu.open = false;
      $('summary', menu).focus();
    }
  });
  document.addEventListener('click', (evento) => {
    if (menu.open && !menu.contains(evento.target)) menu.open = false;
  });
  if (alCambiar) menu.addEventListener('toggle', () => alCambiar(menu.open));
}

function menuMovil() {
  const menu = $('[data-menu-movil]');
  desplegable(menu, (abierto) => $('summary', menu).setAttribute('aria-label', abierto ? 'Cerrar el menú' : 'Abrir el menú'));
  desplegable($('[data-filtros]'));
}

animacionesDeEntrada();
const panel = panelCarrito();
fichaDeProducto(panel);
checkout(panel);
paginaDePedido();
botonCompartir();
buscador();
selectorDeOrden();
verMas();
fotosAlternativas();
carrusel();
tirasDeslizables();
cuentasRegresivas();
numerosQueCuentan();
videos();
galeria();
menuMovil();
menuDeCategorias();
