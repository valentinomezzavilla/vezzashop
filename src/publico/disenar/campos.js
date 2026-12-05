// Los controles de las propiedades de Diseñar. Cada campo del esquema (src/diseno-editor.js y los campos de los bloques en src/portada.js) dice de qué tipo es y este módulo arma el
// control que le toca, así un campo nuevo no necesita código de pantalla. Todos reciben lo mismo:
//   ctx: lo que hace falta de afuera (icono, datos, subirImagen, urlDeImagen, anunciar).
//   campo: su definición. opciones: { id, valor, error, bloqueado, alCambiar(valor, entrada), referencia }.
//     id: base de los ids del DOM (tiene que ser única). bloqueado: el plan no lo incluye (se ve, pero no se toca).
//     referencia (solo colores): () => el color sobre el que se tiene que leer este (para avisar del contraste en el momento).
import { cargarHojas, decimal, el, plural } from './dom.js';
import { CONTRASTE_MINIMO, PALETA, PALETA_FIRME, contraste, esColor } from './colores.js';
import { coloresDeLaMarca } from './acciones.js';
import { proveedorDeVideo } from './acciones.js';
import { crearMuestra } from '../muestras.js';
import { lectura } from '../rangos.js';

// Los campos de las propiedades se arman acá y viajan en `bloques` y `estilo`: se les dice que no son de ningún formulario (`form` con un id que no existe), así no se mandan de más
// y apretar Enter en uno no guarda todo por error.
const SIN_FORMULARIO = 'sin-formulario';

const idError = (id) => `${id}-error`;
const idAyuda = (id) => `${id}-ayuda`;

function lineaDeError(id, error) {
  return el('p', { clase: 'error-campo', id: idError(id), role: 'alert', hidden: !error, texto: error ?? '' });
}
const describe = (id, campo) => `${idError(id)}${campo.ayuda ? ` ${idAyuda(id)}` : ''}`;
const ayudaDe = (id, campo) => (campo.ayuda ? el('span', { clase: 'ayuda', id: idAyuda(id), texto: campo.ayuda }) : null);

// ---------- Texto, párrafo, link y código ----------

function campoDeTexto(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const comunes = { id, form: SIN_FORMULARIO, disabled: bloqueado, 'aria-describedby': describe(id, campo), 'aria-invalid': error ? 'true' : null };
  const largo = campo.tipo === 'parrafo' || campo.tipo === 'codigo';
  const entrada = largo
    ? el('textarea', { ...comunes, rows: campo.tipo === 'codigo' ? '8' : '5', maxlength: String(campo.max), spellcheck: campo.tipo === 'codigo' ? 'false' : null, clase: campo.tipo === 'codigo' ? 'campo-codigo' : null, texto: valor ?? '' })
    : el('input', { ...comunes, type: 'text', value: valor ?? '', maxlength: String(campo.max ?? 300), ...(campo.tipo === 'enlace' ? { inputmode: 'url', placeholder: '/categoria/ofertas o https://…', autocapitalize: 'off', spellcheck: 'false' } : {}) });
  // Un ejemplo de lo que va (lo sugiere el diseño del bloque): se ve en gris mientras el campo está vacío y nunca se publica.
  if (campo.ejemplo) entrada.setAttribute('placeholder', `Por ejemplo: ${campo.ejemplo}`);
  entrada.addEventListener('input', () => alCambiar(entrada.value, entrada));
  return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), entrada, ayudaDe(id, campo), lineaDeError(id, error));
}

// ---------- Opciones ----------

// Las opciones pueden ser { clave: 'Título' } (las de los bloques) o { clave: { titulo, ayuda, vista } } (las de los ajustes de la tienda).
const opcionNormal = (valor) => (typeof valor === 'string' ? { titulo: valor } : valor);

function campoDeOpciones(ctx, campo, opciones) {
  if (campo.vista === 'iconos') return campoDeIconos(ctx, campo, opciones);
  const { id, valor, error, bloqueado, alCambiar } = opciones;
  // Pocas opciones y cortas (Chico, Mediano, Grande): se ponen en una fila, como botones. Las largas, o con su ayuda propia, van en lista.
  const entradas = Object.values(campo.opciones).map(opcionNormal);
  const segmentada = entradas.length <= 4 && entradas.reduce((suma, o) => suma + o.titulo.length, 0) <= 40 && campo.clave !== 'fuente';
  const grupo = el('fieldset', { clase: `campo opciones-campo${segmentada ? ' segmentada' : ''}`, disabled: bloqueado }, el('legend', { clase: 'etiqueta', texto: campo.etiqueta }));
  const ayudaElegida = el('span', { clase: 'ayuda opciones-ayuda', id: idAyuda(id), 'aria-live': 'polite' });
  const mostrarAyuda = (clave) => {
    ayudaElegida.textContent = opcionNormal(campo.opciones[clave] ?? '')?.ayuda ?? campo.ayuda ?? '';
  };
  // Las tipografías se muestran con su propia letra: se piden todas juntas a Google Fonts.
  const conLetra = campo.clave === 'fuente';
  if (conLetra) cargarHojas([`https://fonts.googleapis.com/css2?${Object.values(campo.opciones).map((o) => o.vista?.google).filter(Boolean).map((g) => `family=${g.split(':')[0]}:wght@600`).join('&')}&display=swap`]);
  for (const [clave, bruta] of Object.entries(campo.opciones)) {
    const opcion = opcionNormal(bruta);
    const radio = el('input', { type: 'radio', form: SIN_FORMULARIO, name: id, value: clave, checked: valor === clave, 'aria-describedby': `${idAyuda(id)} ${idError(id)}` });
    radio.addEventListener('change', () => {
      mostrarAyuda(clave);
      alCambiar(clave, radio);
    });
    const letra = conLetra && opcion.vista?.titulos ? el('span', { clase: 'opcion-letra', texto: opcion.titulo }) : null;
    if (letra) letra.style.fontFamily = opcion.vista.titulos;
    // Forma del borde de un bloque: un dibujito del borde de abajo.
    const muestra = campo.clave === 'forma' && FORMAS[clave] ? dibujo(FORMAS[clave]) : null;
    grupo.append(el('label', { clase: 'casilla' }, radio, muestra, letra ?? ` ${opcion.titulo}`));
  }
  mostrarAyuda(valor);
  grupo.append(ayudaElegida, lineaDeError(id, error));
  return grupo;
}

// Los dibujitos de la forma del borde de abajo de un bloque (como los recorta tienda.css).
const FORMAS = {
  recta: 'M2 3h20v13H2z',
  ola: 'M2 3h20v11c-3 2-5 2-7 0s-4-3-6-1-4 3-7 1z',
  curva: 'M2 3h20v10Q12 22 2 13z',
  diagonal: 'M2 3h20v9L2 17z',
};
function dibujo(trazo) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 20');
  svg.setAttribute('class', 'opcion-forma');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', trazo);
  svg.append(path);
  return svg;
}

// Un ícono a elección (los de los puntos fuertes): una grilla de íconos para tocar. Cada uno dice su nombre al lector de pantalla y al pasar el mouse.
function campoDeIconos(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const grupo = el('fieldset', { clase: 'campo opciones-campo opciones-iconos', disabled: bloqueado }, el('legend', { clase: 'etiqueta', texto: campo.etiqueta }));
  const grilla = el('div', { clase: 'iconos-grilla' });
  for (const [clave, titulo] of Object.entries(campo.opciones)) {
    const radio = el('input', { type: 'radio', form: SIN_FORMULARIO, name: id, value: clave, checked: valor === clave, 'aria-describedby': idError(id) });
    radio.addEventListener('change', () => alCambiar(clave, radio));
    grilla.append(el('label', { clase: 'icono-opcion', title: opcionNormal(titulo).titulo }, radio, ctx.icono(clave), el('span', { clase: 'visualmente-oculto', texto: opcionNormal(titulo).titulo })));
  }
  grupo.append(grilla, lineaDeError(id, error));
  return grupo;
}

// ---------- Categoría, fecha y video ----------

// La categoría de un bloque "Productos de una categoría": una lista con las de la tienda (con cuántos productos tiene cada una). Vacío es "todos los productos".
function campoDeCategoria(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const categorias = ctx.datos.categorias ?? [];
  const lista = el('select', { id, form: SIN_FORMULARIO, disabled: bloqueado, 'aria-describedby': describe(id, campo), 'aria-invalid': error ? 'true' : null },
    el('option', { value: '', texto: 'Todos los productos de la tienda' }),
    ...categorias.map((c) => el('option', { value: c.id, selected: c.id === valor, texto: `${c.nombre} (${plural(c.productos, 'producto', 'productos')})` })),
  );
  // Una categoría guardada que ya no existe: queda a la vista para que se note que hay que elegir otra.
  if (valor && !categorias.some((c) => c.id === valor)) lista.append(el('option', { value: valor, selected: true, disabled: true, texto: 'Una categoría que ya no existe' }));
  lista.addEventListener('change', () => alCambiar(lista.value, lista));
  const sinCategorias = categorias.length ? null : el('p', { clase: 'ayuda' }, 'Todavía no tenés categorías. ', el('a', { href: '/admin/categorias', texto: 'Crealas acá' }), ' y van a aparecer en esta lista.');
  return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), lista, sinCategorias, ayudaDe(id, campo), lineaDeError(id, error));
}

// Una fecha y hora (de Argentina), con un botón para borrarla.
function campoDeFecha(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const entrada = el('input', { type: 'datetime-local', id, form: SIN_FORMULARIO, value: valor ?? '', step: '60', disabled: bloqueado, 'aria-describedby': describe(id, campo), 'aria-invalid': error ? 'true' : null });
  const borrar = el('button', { type: 'button', clase: 'boton boton-chico boton-secundario', hidden: !valor, disabled: bloqueado, 'aria-label': `Borrar «${campo.etiqueta}»` }, 'Borrar');
  const cambiar = () => {
    const nueva = entrada.value.slice(0, 16);
    borrar.hidden = !nueva;
    alCambiar(nueva, entrada);
  };
  entrada.addEventListener('change', cambiar);
  borrar.addEventListener('click', () => {
    entrada.value = '';
    cambiar();
    entrada.focus();
  });
  return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), el('div', { clase: 'fecha-fila' }, entrada, borrar), ayudaDe(id, campo), lineaDeError(id, error));
}

// El link de un video: avisa en el momento si es de YouTube o de Vimeo (el servidor lo vuelve a revisar al guardar).
function campoDeVideo(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const entrada = el('input', { type: 'url', id, form: SIN_FORMULARIO, value: valor ?? '', inputmode: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://www.youtube.com/watch?v=…', maxlength: '300', disabled: bloqueado, 'aria-describedby': `${describe(id, campo)} ${id}-video`, 'aria-invalid': error ? 'true' : null });
  const estado = el('p', { clase: 'ayuda video-estado', id: `${id}-video`, role: 'status' });
  const revisar = () => {
    const texto = entrada.value.trim();
    const proveedor = proveedorDeVideo(texto);
    estado.textContent = !texto ? '' : proveedor ? `Listo: es un video de ${proveedor}.` : 'Pegá el link de un video de YouTube o de Vimeo (el que copiás desde «Compartir»).';
    estado.classList.toggle('contraste-malo', Boolean(texto) && !proveedor);
    estado.classList.toggle('video-ok', Boolean(proveedor));
  };
  entrada.addEventListener('input', () => {
    revisar();
    alCambiar(entrada.value.trim(), entrada);
  });
  revisar();
  return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), entrada, estado, ayudaDe(id, campo), lineaDeError(id, error));
}

// ---------- Rango ----------

// Una barra que se desliza entre dos extremos (el tamaño del logo, las esquinas...): lo elegido se lee debajo, con las mismas palabras que en Diseño (ver lectura() en rangos.js), y si la barra
// tiene miniatura, esta lo muestra. Todo cambia mientras se arrastra. El valor es un número.
function campoDeRango(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const escrito = el('output', { for: id });
  const muestra = campo.muestra ? crearMuestra(campo.muestra, valor) : null;
  const barra = el('input', { type: 'range', id, form: SIN_FORMULARIO, min: String(campo.min), max: String(campo.max), step: String(campo.paso), value: String(valor), disabled: bloqueado, 'aria-describedby': describe(id, campo), 'aria-invalid': error ? 'true' : null });
  const pintar = () => {
    const texto = lectura(campo.clave, Number(barra.value));
    escrito.textContent = texto;
    // Un lector de pantalla lee lo mismo que se ve ("Redondeadas: botones en forma de píldora") y no el número pelado.
    barra.setAttribute('aria-valuetext', texto);
    muestra?.actualizar(Number(barra.value));
  };
  pintar();
  barra.addEventListener('input', () => {
    pintar();
    alCambiar(Number(barra.value), barra);
  });
  return el('div', { clase: 'campo' },
    el('label', { for: id, texto: campo.etiqueta }),
    el('div', { clase: 'rango' }, el('span', { clase: 'ayuda', 'aria-hidden': 'true', texto: campo.extremos[0] }), barra, el('span', { clase: 'ayuda', 'aria-hidden': 'true', texto: campo.extremos[1] })),
    muestra?.nodo,
    el('span', { clase: 'ayuda', id: idAyuda(id) }, escrito, campo.ayuda ? `. ${campo.ayuda}` : ''),
    lineaDeError(id, error),
  );
}

// ---------- Interruptor ----------

function campoDeInterruptor(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const casilla = el('input', { type: 'checkbox', id, form: SIN_FORMULARIO, checked: Boolean(valor), disabled: bloqueado, 'aria-describedby': describe(id, campo) });
  casilla.addEventListener('change', () => alCambiar(casilla.checked, casilla));
  return el('div', { clase: 'campo' },
    el('label', { clase: 'interruptor', for: id }, casilla, el('span', { clase: 'interruptor-pista', 'aria-hidden': 'true' }), el('span', { clase: 'interruptor-texto' }, el('strong', { texto: campo.etiqueta }))),
    ayudaDe(id, campo),
    lineaDeError(id, error),
  );
}

// ---------- Color ----------

const formatoCorrecto = (texto) => /^#[0-9a-f]{6}$/i.test(texto.trim());

// El aviso de cuánto se lee: el texto elegido sobre el color de referencia. Solo cuando hay un texto elegido (sin él, la vidriera usa el que mejor se lee).
function avisoDeContraste(campo, valor, referencia) {
  const fondo = referencia?.();
  if (!esColor(valor) || !esColor(fondo)) return '';
  const razon = contraste(valor, fondo);
  return razon >= CONTRASTE_MINIMO
    ? `Se lee bien sobre ese fondo (contraste ${decimal(razon)} a 1).`
    : `No se lee bien sobre ese fondo (contraste ${decimal(razon)} a 1; el mínimo es 4,5). Probá con un color más claro u oscuro.`;
}

function campoDeColor(ctx, campo, { id, valor, error, bloqueado, alCambiar, referencia }) {
  const actual = valor ?? '';
  const paleta = campo.paleta === 'firme' ? PALETA_FIRME : PALETA;
  const opcional = !campo.obligatorio;
  const marca = Boolean(campo.marca);
  const colorPrincipal = ctx.estado().estilo.colorPrincipal;
  const contraste_ = el('p', { clase: 'ayuda contraste-aviso', id: `${id}-contraste`, role: 'status' });
  const hex = el('input', { type: 'text', id, form: SIN_FORMULARIO, clase: 'color-hex', value: actual === 'marca' ? '' : actual, placeholder: '#rrggbb', maxlength: '7', autocapitalize: 'off', spellcheck: 'false', disabled: bloqueado, 'aria-describedby': `${idError(id)} ${id}-contraste${campo.ayuda ? ` ${idAyuda(id)}` : ''}`, 'aria-invalid': error ? 'true' : null });
  const selector = el('input', { type: 'color', form: SIN_FORMULARIO, clase: 'visualmente-oculto', value: esColor(actual) ? actual : esColor(campo.defecto) ? campo.defecto : '#888888', disabled: bloqueado, 'aria-label': `${campo.etiqueta}: elegir otro color`, tabindex: '-1' });
  const lineaDeColor = el('div', { clase: 'color-muestras', role: 'group', 'aria-label': campo.etiqueta });
  // Los colores de la marca y los ya usados, a mano arriba de todo (ver coloresDeLaMarca en acciones.js).
  const { estilo: estiloActual, bloques: bloquesActuales } = ctx.estado();
  const propios = coloresDeLaMarca({ marca: ctx.datos.marca, estilo: estiloActual, bloques: bloquesActuales });
  const colorDeLaMarca = new Set([...propios.marca, ...propios.usados].map((c) => c.color));
  const grupoDeMarca = el('div', { clase: 'color-propios', 'data-colores-propios': true });
  const error_ = lineaDeError(id, error);
  const otro = el('button', { type: 'button', clase: 'muestra muestra-otro', 'aria-pressed': String(esColor(actual) && !paleta.includes(actual) && !colorDeLaMarca.has(actual)), 'aria-label': 'Elegir otro color', title: 'Elegir otro color', disabled: bloqueado }, ctx.icono('lapiz', { tamano: 14 }));

  let vigente = actual;
  // El aviso de contraste (solo en los colores de texto): se vuelve a calcular cuando cambia este color o el del fondo contra el que se compara.
  const avisar = () => {
    contraste_.textContent = campo.contraste ? avisoDeContraste(campo, vigente, referencia) : '';
    contraste_.classList.toggle('contraste-malo', contraste_.textContent.startsWith('No se lee'));
  };
  const actualizar = (nuevo, { origen = null } = {}) => {
    vigente = nuevo;
    todas.querySelectorAll('[data-valor]').forEach((boton) => boton.setAttribute('aria-pressed', String(boton.dataset.valor === nuevo)));
    otro.setAttribute('aria-pressed', String(esColor(nuevo) && !paleta.includes(nuevo) && !colorDeLaMarca.has(nuevo)));
    if (origen !== 'hex') hex.value = nuevo === 'marca' ? '' : nuevo;
    if (esColor(nuevo)) selector.value = nuevo;
    hex.removeAttribute('aria-invalid');
    error_.hidden = true;
    avisar();
    alCambiar(nuevo, hex);
  };

  const muestra = (valorDeMuestra, titulo, color, extra = {}) => {
    const boton = el('button', { type: 'button', clase: `muestra${extra.clase ? ` ${extra.clase}` : ''}`, 'data-valor': valorDeMuestra, 'aria-pressed': String(actual === valorDeMuestra), 'aria-label': titulo, title: titulo, disabled: bloqueado });
    if (color) boton.style.setProperty('--muestra', color);
    boton.addEventListener('click', () => actualizar(valorDeMuestra));
    return boton;
  };
  // Un color con su nombre al lado (y el código a la vista al pasar el mouse): el de la marca o uno ya usado.
  const chip = ({ color, nombre }) => {
    const boton = el('button', { type: 'button', clase: 'muestra-chip', 'data-valor': color, 'aria-pressed': String(actual === color), title: `${nombre} ${color}`, disabled: bloqueado }, el('i', { 'aria-hidden': 'true' }), el('span', { texto: nombre }));
    boton.querySelector('i').style.background = color;
    boton.setAttribute('aria-label', `${nombre}: ${color}`);
    boton.addEventListener('click', () => actualizar(color));
    return boton;
  };
  const filaDeChips = (titulo, lista) => (lista.length ? el('div', { clase: 'color-propios-fila', role: 'group', 'aria-label': titulo }, el('span', { clase: 'color-propios-titulo', texto: titulo }), ...lista.map(chip)) : null);
  grupoDeMarca.append(...[filaDeChips('Tu marca', propios.marca), filaDeChips('Ya usados', propios.usados)].filter(Boolean));
  const todas = el('div', { clase: 'color-todas' }, grupoDeMarca, lineaDeColor);
  if (opcional) lineaDeColor.append(muestra('', `Automático${campo.defecto ? '' : ' (sin color)'}`, esColor(campo.defecto) ? campo.defecto : null, { clase: 'muestra-auto' }));
  if (marca) lineaDeColor.append(muestra('marca', 'Color de tu marca', esColor(colorPrincipal) ? colorPrincipal : '#1a1a1a', { clase: 'muestra-marca' }));
  for (const color of paleta) lineaDeColor.append(muestra(color, color, color));
  otro.addEventListener('click', () => {
    // El selector del navegador: showPicker donde existe; si no, un click sobre el campo de color (que está oculto, pero abre el mismo selector).
    try {
      if (selector.showPicker) selector.showPicker();
      else selector.click();
    } catch {
      selector.click();
    }
  });
  lineaDeColor.append(otro, selector);
  selector.addEventListener('input', () => actualizar(selector.value));

  hex.addEventListener('input', () => {
    const escrito = hex.value.trim().toLowerCase();
    if (escrito === '' && opcional) return actualizar('', { origen: 'hex' });
    if (formatoCorrecto(escrito)) return actualizar(escrito, { origen: 'hex' });
    hex.setAttribute('aria-invalid', 'true');
    contraste_.textContent = 'Escribí el color como #rrggbb (por ejemplo #1d4ed8).';
    contraste_.classList.add('contraste-malo');
  });
  avisar();
  const control = el('div', { clase: 'campo campo-color' }, el('label', { for: id, texto: campo.etiqueta }), todas, hex, contraste_, ayudaDe(id, campo), error_);
  control.refrescarContraste = avisar;
  return control;
}

// ---------- Imagen (la de un bloque o el logo) ----------

function campoDeImagen(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
  const esLogo = campo.tipo === 'logo';
  const estado = el('p', { clase: 'ayuda imagen-estado', role: 'status' });
  const vista = el('div', { clase: 'imagen-vista' }, valor ? el('img', { src: ctx.urlDeImagen(valor), alt: esLogo ? 'Logo elegido' : 'Imagen elegida' }) : el('span', { clase: 'ayuda', texto: esLogo ? 'Todavía no subiste tu logo.' : 'Todavía no elegiste una imagen.' }));
  const archivo = el('input', { type: 'file', id, form: SIN_FORMULARIO, clase: 'visualmente-oculto', accept: 'image/jpeg,image/png,image/webp', disabled: bloqueado, 'aria-describedby': describe(id, campo) });
  const zona = el('label', { clase: 'zona-archivo zona-archivo-chica', for: id }, ctx.icono('imagen'), el('span', { clase: 'zona-archivo-texto', texto: valor ? (esLogo ? 'Cambiar el logo' : 'Cambiar la imagen') : esLogo ? 'Subir el logo' : 'Elegir una imagen' }), archivo);
  const quitar = el('button', { type: 'button', clase: 'boton boton-chico boton-secundario', hidden: !valor, disabled: bloqueado }, esLogo ? 'Quitar el logo' : 'Quitar la imagen');
  archivo.addEventListener('change', async () => {
    const elegido = archivo.files?.[0];
    if (!elegido) return;
    if (elegido.size > ctx.datos.maxMegas * 1024 * 1024) {
      estado.textContent = `La imagen pesa más de ${ctx.datos.maxMegas} MB. Achicala y probá de nuevo.`;
      archivo.value = '';
      return;
    }
    estado.textContent = 'Subiendo la imagen…';
    archivo.disabled = true;
    try {
      const subida = await ctx.subirImagen(elegido, esLogo ? 'logo' : 'bloque');
      alCambiar(subida.archivo, archivo);
      ctx.anunciar(esLogo ? 'Logo subido.' : 'Imagen subida.');
    } catch (errorDeSubida) {
      estado.textContent = errorDeSubida.message;
      archivo.disabled = false;
      archivo.value = '';
    }
  });
  quitar.addEventListener('click', () => alCambiar(esLogo ? null : '', quitar));
  return el('div', { clase: 'campo' }, el('span', { clase: 'etiqueta', texto: campo.etiqueta }), vista, zona, quitar, estado, ayudaDe(id, campo), lineaDeError(id, error));
}

// ---------- Entrada ----------

const CONTROLES = {
  texto: campoDeTexto,
  parrafo: campoDeTexto,
  enlace: campoDeTexto,
  codigo: campoDeTexto,
  opciones: campoDeOpciones,
  rango: campoDeRango,
  interruptor: campoDeInterruptor,
  color: campoDeColor,
  imagen: campoDeImagen,
  logo: campoDeImagen,
  categoria: campoDeCategoria,
  fecha: campoDeFecha,
  video: campoDeVideo,
};

export function crearCampo(ctx, campo, opciones) {
  const control = CONTROLES[campo.tipo];
  // Un tipo de campo que este navegador no conoce (el servidor es más nuevo que este script): no se muestra, en vez de romper el panel.
  return control ? control(ctx, campo, opciones) : null;
}

