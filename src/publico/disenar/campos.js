// Los controles de las propiedades de Diseñar. Cada campo del esquema (src/diseno-editor.js y los campos de los bloques en src/portada.js) dice de qué tipo es y este módulo arma el
// control que le toca, así un campo nuevo no necesita código de pantalla. Todos reciben lo mismo:
//   ctx: lo que hace falta de afuera (icono, datos, subirImagen, urlDeImagen, anunciar).
//   campo: su definición. opciones: { id, valor, error, bloqueado, alCambiar(valor, entrada), referencia }.
//     id: base de los ids del DOM (tiene que ser única). bloqueado: el plan no lo incluye (se ve, pero no se toca).
//     referencia (solo colores): () => el color sobre el que se tiene que leer este (para avisar del contraste en el momento).
import { cargarHojas, decimal, el } from './dom.js';
import { CONTRASTE_MINIMO, PALETA, PALETA_FIRME, contraste, esColor } from './colores.js';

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
  entrada.addEventListener('input', () => alCambiar(entrada.value, entrada));
  return el('div', { clase: 'campo' }, el('label', { for: id, texto: campo.etiqueta }), entrada, ayudaDe(id, campo), lineaDeError(id, error));
}

// ---------- Opciones ----------

// Las opciones pueden ser { clave: 'Título' } (las de los bloques) o { clave: { titulo, ayuda, vista } } (las de los ajustes de la tienda).
const opcionNormal = (valor) => (typeof valor === 'string' ? { titulo: valor } : valor);

function campoDeOpciones(ctx, campo, { id, valor, error, bloqueado, alCambiar }) {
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
    // Esquinas: un cuadradito con el redondeo que tendrían.
    let muestra = null;
    if (campo.clave === 'esquinas') {
      muestra = el('span', { clase: 'opcion-muestra', 'aria-hidden': 'true' });
      muestra.style.borderRadius = `${Math.min(opcion.vista?.radios?.grande ?? 20, 12)}px`;
    }
    grupo.append(el('label', { clase: 'casilla' }, radio, muestra, letra ?? ` ${opcion.titulo}`));
  }
  mostrarAyuda(valor);
  grupo.append(ayudaElegida, lineaDeError(id, error));
  return grupo;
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
  const error_ = lineaDeError(id, error);
  const otro = el('button', { type: 'button', clase: 'muestra muestra-otro', 'aria-pressed': String(esColor(actual) && !paleta.includes(actual)), 'aria-label': 'Elegir otro color', title: 'Elegir otro color', disabled: bloqueado }, ctx.icono('lapiz', { tamano: 14 }));

  let vigente = actual;
  // El aviso de contraste (solo en los colores de texto): se vuelve a calcular cuando cambia este color o el del fondo contra el que se compara.
  const avisar = () => {
    contraste_.textContent = campo.contraste ? avisoDeContraste(campo, vigente, referencia) : '';
    contraste_.classList.toggle('contraste-malo', contraste_.textContent.startsWith('No se lee'));
  };
  const actualizar = (nuevo, { origen = null } = {}) => {
    vigente = nuevo;
    lineaDeColor.querySelectorAll('[data-valor]').forEach((boton) => boton.setAttribute('aria-pressed', String(boton.dataset.valor === nuevo)));
    otro.setAttribute('aria-pressed', String(esColor(nuevo) && !paleta.includes(nuevo)));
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
  const control = el('div', { clase: 'campo campo-color' }, el('label', { for: id, texto: campo.etiqueta }), lineaDeColor, hex, contraste_, ayudaDe(id, campo), error_);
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
  interruptor: campoDeInterruptor,
  color: campoDeColor,
  imagen: campoDeImagen,
  logo: campoDeImagen,
};

export function crearCampo(ctx, campo, opciones) {
  const control = CONTROLES[campo.tipo];
  // Un tipo de campo que este navegador no conoce (el servidor es más nuevo que este script): no se muestra, en vez de romper el panel.
  return control ? control(ctx, campo, opciones) : null;
}

