// La pantalla de Diseño: las barras (tamaño del logo, esquinas, productos por fila, ancho de la página y proporción de la foto) escriben lo elegido mientras se las arrastra y las que tienen
// miniatura la muestran (ver rangos.js y muestras.js). Sin JavaScript queda la barra, con lo que estaba guardado escrito debajo.
import { RANGOS, lectura } from './rangos.js';
import { crearMuestra } from './muestras.js';
import './diseno-plantillas.js';

for (const barra of document.querySelectorAll('input[type="range"][data-barra]')) {
  const clave = barra.dataset.barra;
  if (!Object.hasOwn(RANGOS, clave)) continue;
  const escrito = document.querySelector(`[data-lectura="${clave}"]`);
  const hueco = document.querySelector(`[data-muestra="${clave}"]`);
  const muestra = hueco && RANGOS[clave].muestra ? crearMuestra(RANGOS[clave].muestra, Number(barra.value)) : null;
  if (muestra) hueco.replaceChildren(muestra.nodo);
  const pintar = () => {
    const texto = lectura(clave, Number(barra.value));
    if (escrito) escrito.textContent = texto;
    // Un lector de pantalla lee lo mismo que se ve ("Redondeadas: botones en forma de píldora") y no el número pelado.
    barra.setAttribute('aria-valuetext', texto);
    muestra?.actualizar(Number(barra.value));
  };
  // "input" y no "change": se ve cambiar mientras se arrastra, no recién al soltar. Y una vez al empezar, por si el navegador devolvió la barra a lo que tenía antes de recargar.
  barra.addEventListener('input', pintar);
  pintar();
}
