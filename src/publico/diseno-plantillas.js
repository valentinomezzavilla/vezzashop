// Las plantillas de Diseñar, también en el diseño manual (ver src/plantillas-diseno.js y publico/disenar/plantillas.js).
// El diseño manual no tiene bloques de portada (eso es de Diseñar): al elegir una plantilla se completa en el formulario lo que sí tiene (los colores, la letra, las esquinas, las
// tarjetas, el pie y el menú). Nada se guarda hasta tocar "Guardar cambios", y lo que el plan no incluye (los campos que están desactivados) no se toca.
// También arma la gama de colores a partir del color principal (ver gama.js): sola, con "Armar la gama", o vistiendo con ese color la plantilla que se elija.
import { cargarHojas } from './disenar/dom.js';
import { hojasDePlantillas, tarjetasDePlantillas } from './disenar/plantillas.js';
import { MODO_DE_GAMA_POR_DEFECTO, gamaDesdeColor, modoDeGama } from './gama.js';

const formulario = document.getElementById('form-diseno');
const aviso = document.querySelector('[data-plantillas-aviso]');

// Los colores con su casilla "usar otro color" (sin la casilla, la tienda usa el de siempre).
const COLORES_CON_CASILLA = new Set(['colorFondo', 'colorTexto', 'colorTarjetas', 'colorCabecera', 'colorPie']);
const BARRAS = new Set(['esquinas', 'tarjetas', 'tarjetaFoto']);
const TEXTOS = new Set(['fuenteTitulos', 'fuenteTexto']);

if (formulario) {

  const control = (nombre) => [...formulario.elements].filter((e) => e.name === nombre);
  const desactivado = (e) => e.matches(':disabled');
  const avisar = (texto, conDeshacer = false) => {
    if (!aviso) return;
    aviso.replaceChildren(Object.assign(document.createElement('span'), { textContent: texto }));
    if (conDeshacer) {
      const boton = Object.assign(document.createElement('button'), { type: 'button', className: 'boton boton-chico boton-fantasma', textContent: 'Deshacer' });
      boton.addEventListener('click', () => {
        deshacer();
        avisar('Volvió a como estaba.');
      });
      aviso.append(' ', boton);
    }
    aviso.hidden = false;
  };

  // Lo que se cambia queda anotado para poder deshacerlo: [campo, valor, tildado] de cada control tocado.
  let anterior = [];
  const disparar = (e, ...tipos) => tipos.forEach((tipo) => e.dispatchEvent(new Event(tipo, { bubbles: true })));
  const poner = (e, { valor, tildado }) => {
    if (valor !== undefined) e.value = valor;
    if (tildado !== undefined) e.checked = tildado;
  };
  function cambiar(e, nuevo) {
    anterior.push([e, { valor: e.value, tildado: e.checked }]);
    poner(e, nuevo);
  }
  function deshacer() {
    for (const [e, antes] of anterior.reverse()) {
      poner(e, antes);
      disparar(e, 'input', 'change');
    }
    anterior = [];
  }

  // Aplica un ajuste de la plantilla al formulario. Devuelve false si el plan no lo incluye (el campo está desactivado).
  function aplicarAjuste(clave, valor) {
    if (clave === 'colorFranja') {
      const [color] = control('colorFranja');
      const [propio] = control('franjaColorPropio');
      if (!color || !propio || desactivado(color)) return true;
      const hay = Boolean(valor);
      cambiar(propio, { tildado: hay });
      if (hay) cambiar(color, { valor });
      disparar(color, 'input');
      disparar(propio, 'change');
      return true;
    }
    if (COLORES_CON_CASILLA.has(clave)) {
      const [color] = control(clave);
      const [propio] = control(`${clave}Propio`);
      if (!color || !propio) return true;
      if (desactivado(color)) return false;
      const hay = Boolean(valor);
      cambiar(propio, { tildado: hay });
      if (hay) cambiar(color, { valor });
      disparar(color, 'input');
      disparar(propio, 'change');
      return true;
    }
    if (clave === 'colorPrincipal') {
      const [color] = control(clave);
      if (!color) return true;
      cambiar(color, { valor });
      disparar(color, 'input');
      return true;
    }
    if (BARRAS.has(clave) || TEXTOS.has(clave)) {
      const [campo] = control(clave);
      if (!campo) return true;
      if (desactivado(campo)) return false;
      cambiar(campo, { valor: String(valor ?? '') });
      disparar(campo, 'input');
      return true;
    }
    // Las opciones de elegir una (letra, pie, marco de las tarjetas, alineación, menú, categorías de la portada).
    const radios = control(clave).filter((e) => e.type === 'radio');
    const elegido = radios.find((e) => e.value === String(valor));
    if (!elegido) return true;
    if (desactivado(elegido)) return false;
    for (const radio of radios) if (radio.checked !== (radio === elegido)) cambiar(radio, { tildado: radio === elegido });
    disparar(elegido, 'input', 'change');
    return true;
  }

  // Aplica un conjunto de ajustes (una plantilla o una gama) y avisa qué pasó.
  function aplicarEstilo(estilo, queSeCargo) {
    anterior = [];
    let faltaPlan = false;
    for (const [ajuste, valor] of Object.entries(estilo)) if (!aplicarAjuste(ajuste, valor)) faltaPlan = true;
    const resto = faltaPlan ? ' Algunos ajustes no se cargaron porque tu plan no los incluye.' : '';
    avisar(`Listo: ${queSeCargo} en el formulario. Revisalo y tocá "Guardar cambios" para que se vea en tu tienda.${resto}`, anterior.length > 0);
    document.getElementById('estilo')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // ---------- La gama a partir del color principal ----------
  const cajaGama = document.querySelector('[data-gama-manual]');
  if (cajaGama) {
    cajaGama.hidden = false;
    const [colorPrincipal] = control('colorPrincipal');
    const muestras = cajaGama.querySelector('[data-gama-muestras]');
    const modo = () => cajaGama.querySelector('input[name="gamaModo"]:checked')?.value ?? MODO_DE_GAMA_POR_DEFECTO;
    const pintar = () => {
      const gama = gamaDesdeColor(colorPrincipal.value, modo());
      muestras.replaceChildren(...['colorFondo', 'colorTarjetas', 'colorPrincipal', 'colorTexto', 'colorFranja'].map((c) => {
        const punto = document.createElement('i');
        punto.style.background = gama?.[c] || '#ffffff';
        return punto;
      }));
    };
    colorPrincipal.addEventListener('input', pintar);
    cajaGama.addEventListener('change', pintar);
    pintar();
    cajaGama.querySelector('[data-gama-aplicar-manual]').addEventListener('click', () => {
      const gama = gamaDesdeColor(colorPrincipal.value, modo());
      if (gama) aplicarEstilo(gama, 'armamos la gama de colores a partir de tu color principal');
    });
  }

  // ---------- Las plantillas ----------
  const dialogo = document.querySelector('[data-plantillas-dialogo]');
  const datosNodo = document.getElementById('datos-plantillas');
  if (dialogo && datosNodo) {
    const ctx = { datos: {}, esquema: {} };
    ({ plantillas: ctx.datos.plantillas, esquema: ctx.esquema } = JSON.parse(datosNodo.textContent));
    const lista = dialogo.querySelector('[data-plantillas-lista]');

    // `color`: un color principal propio; la plantilla se viste con la gama de ese color (en su mismo modo) en vez de la suya.
    function aplicarPlantilla(clave, color = null) {
      const plantilla = ctx.datos.plantillas[clave];
      if (!plantilla) return;
      const propia = color ? gamaDesdeColor(color, modoDeGama(plantilla.estilo)) : null;
      aplicarEstilo({ ...plantilla.estilo, ...propia }, `cargamos «${plantilla.titulo}»${propia ? ' con tu color principal' : ''}`);
    }

    for (const boton of document.querySelectorAll('[data-abrir-plantillas-manual]')) {
      boton.addEventListener('click', () => {
        if (!lista.childElementCount) {
          cargarHojas(hojasDePlantillas(ctx));
          lista.replaceChildren(...tarjetasDePlantillas(ctx));
        }
        dialogo.showModal();
      });
    }
    dialogo.querySelector('[data-plantillas-cerrar]')?.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('click', (evento) => {
      if (evento.target === dialogo) return dialogo.close();
      const boton = evento.target.closest('[data-plantilla]');
      if (!boton) return;
      const propio = dialogo.querySelector('[data-plantilla-color-propio]')?.checked;
      const color = propio ? dialogo.querySelector('[data-plantilla-color]').value : null;
      dialogo.close();
      aplicarPlantilla(boton.dataset.plantilla, color);
    });
  }
}
