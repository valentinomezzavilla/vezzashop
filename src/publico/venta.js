// Punto de venta (/admin/venta): busca productos, arma el carrito en el navegador y manda la venta. Los precios finales los vuelve a
// calcular el servidor; acá son solo para mostrar.
const caja = document.querySelector('[data-caja]');
if (caja) {
  const MAX_POR_LINEA = 50; // el mismo tope que pedidos.js
  const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
  const precio = (centavos) => pesos.format(centavos / 100);
  const $ = (selector) => caja.querySelector(selector);
  const buscador = $('#caja-q');
  const resultados = $('[data-resultados]');
  const formulario = $('[data-carrito]');
  const lineas = $('[data-lineas]');
  const carrito = new Map(); // idProducto -> { idProducto, nombre, detalle, precio, stock, cantidad }

  const tope = (v) => Math.min(v.stock, MAX_POR_LINEA);
  const crear = (etiqueta, clase, texto) => Object.assign(document.createElement(etiqueta), { className: clase ?? '', textContent: texto ?? '' });

  async function buscar(texto) {
    const respuesta = await fetch(`/admin/venta/buscar?q=${encodeURIComponent(texto)}`, { headers: { accept: 'application/json' } });
    if (!respuesta.ok) return [];
    return (await respuesta.json()).resultados;
  }

  function mostrarResultados(lista) {
    resultados.replaceChildren(...lista.map((v) => {
      const li = crear('li');
      const boton = crear('button', 'caja-resultado');
      boton.type = 'button';
      boton.disabled = v.stock <= 0;
      const nombre = crear('span', 'caja-resultado-nombre', v.detalle ? `${v.nombre} · ${v.detalle}` : v.nombre);
      const datos = crear('span', 'texto-suave', `${v.idProducto} · ${v.stock > 0 ? `${v.stock} en stock` : 'Sin stock'}`);
      boton.append(nombre, datos, crear('strong', '', precio(v.precioFinal)));
      boton.addEventListener('click', () => { agregar(v); buscador.focus(); });
      li.append(boton);
      return li;
    }));
    if (lista.length === 0 && buscador.value.trim()) resultados.replaceChildren(crear('li', 'texto-suave', 'No encontramos productos con ese texto.'));
  }

  let demora;
  let ultimaBusqueda = 0;
  async function actualizarResultados() {
    const numero = ++ultimaBusqueda;
    const lista = await buscar(buscador.value);
    if (numero === ultimaBusqueda) mostrarResultados(lista); // una respuesta vieja no pisa a una más nueva
    return lista;
  }
  buscador.addEventListener('input', () => { clearTimeout(demora); demora = setTimeout(actualizarResultados, 200); });
  // Enter (lo que manda el lector de códigos): agrega el que tiene justo ese ID o, si hay uno solo, ese.
  buscador.addEventListener('keydown', async (evento) => {
    if (evento.key !== 'Enter') return;
    evento.preventDefault();
    clearTimeout(demora);
    const texto = buscador.value.trim();
    if (!texto) return;
    const lista = await actualizarResultados();
    const elegida = lista.find((v) => v.idProducto.toLowerCase() === texto.toLowerCase()) ?? (lista.length === 1 ? lista[0] : null);
    if (!elegida) return;
    agregar(elegida);
    buscador.value = '';
    mostrarResultados([]);
  });
  actualizarResultados();

  function agregar(variante) {
    if (variante.stock <= 0) return;
    const linea = carrito.get(variante.idProducto) ?? { ...variante, precio: variante.precioFinal, cantidad: 0 };
    linea.stock = variante.stock;
    linea.cantidad = Math.min(linea.cantidad + 1, tope(linea));
    carrito.set(linea.idProducto, linea);
    pintar();
  }

  const porcentaje = () => Math.min(100, Math.max(0, Math.trunc(Number(formulario.elements.descuento.value) || 0)));

  function pintar() {
    lineas.replaceChildren(...[...carrito.values()].map((l) => {
      const li = crear('li', 'caja-linea');
      const nombre = crear('div', 'caja-linea-nombre');
      nombre.append(crear('strong', '', l.nombre), crear('span', 'texto-suave', [l.detalle, precio(l.precio)].filter(Boolean).join(' · ')));
      const cantidad = crear('input', 'caja-cantidad');
      Object.assign(cantidad, { type: 'number', min: 1, max: tope(l), value: l.cantidad, inputMode: 'numeric' });
      cantidad.setAttribute('aria-label', `Cantidad de ${l.nombre}`);
      cantidad.addEventListener('change', () => {
        const n = Math.trunc(Number(cantidad.value));
        if (n >= 1) l.cantidad = Math.min(n, tope(l)); else carrito.delete(l.idProducto);
        pintar();
      });
      const quitar = crear('button', 'boton boton-fantasma boton-chico', 'Quitar');
      quitar.type = 'button';
      quitar.addEventListener('click', () => { carrito.delete(l.idProducto); pintar(); });
      li.append(nombre, cantidad, crear('strong', 'caja-linea-subtotal', precio(l.precio * l.cantidad)), quitar);
      return li;
    }));
    const subtotal = [...carrito.values()].reduce((s, l) => s + l.precio * l.cantidad, 0);
    const descuento = Math.round((subtotal * porcentaje()) / 100);
    $('[data-total]').textContent = precio(subtotal - descuento);
    const aviso = $('[data-descuento-texto]');
    aviso.hidden = descuento === 0;
    aviso.textContent = `Incluye ${porcentaje()}% de descuento (−${precio(descuento)})`;
    $('[data-vacio]').hidden = carrito.size > 0;
    $('[data-cobrar]').disabled = carrito.size === 0;
  }
  formulario.elements.descuento.addEventListener('input', pintar);
  $('[data-vaciar]').addEventListener('click', () => { carrito.clear(); pintar(); });
  pintar();

  formulario.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    const boton = $('[data-cobrar]');
    const error = $('[data-error]');
    error.hidden = true;
    boton.disabled = true; // un doble clic no cobra dos veces
    const cuerpo = new URLSearchParams({ _csrf: caja.dataset.csrf, pago: formulario.elements.pago.value, descuento: formulario.elements.descuento.value, cliente: formulario.elements.cliente.value, email: formulario.elements.email.value });
    if (formulario.elements.ofertas.checked) cuerpo.set('ofertas', '1');
    for (const l of carrito.values()) { cuerpo.append('id', l.idProducto); cuerpo.append('cantidad', l.cantidad); }
    try {
      const respuesta = await fetch('/admin/venta', { method: 'POST', body: cuerpo, headers: { accept: 'application/json' } });
      const datos = respuesta.headers.get('content-type')?.includes('json') ? await respuesta.json() : {};
      if (respuesta.ok) return location.assign(`/admin/venta?ultima=${datos.id}`);
      error.textContent = datos.error ?? 'No pudimos registrar la venta. Probá de nuevo.';
    } catch {
      error.textContent = 'No pudimos registrar la venta: revisá la conexión y probá de nuevo.';
    }
    error.hidden = false;
    boton.disabled = carrito.size === 0;
    actualizarResultados(); // por si cambió el stock
  });
}
