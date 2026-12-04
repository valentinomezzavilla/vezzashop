// Arrastrar los bloques en Diseñar, con el mouse, el dedo o un lápiz (pointer events): los de la lista de la portada para cambiarlos de lugar y los de la lista de bloques para sumar.
//  - Mientras se arrastra, el bloque queda atenuado donde estaba, una copia (.arrastre-fantasma) sigue al puntero y una línea (.lienzo-indicador) marca dónde va a caer.
//  - La cabecera y el pie son fijos y no son bloques: un bloque que se suelta sobre ellos (o un poco más allá) queda primero o último, y la línea avisa por qué. Más lejos, o al costado, se cancela.
//  - Cerca del borde de la pantalla la página se desplaza sola. Escape (o perder el foco de la ventana) cancela.
// Todo lo que se puede hacer arrastrando también se puede con los botones y el teclado (ver editor.js): arrastrar es una comodidad, no la única manera.
import { el } from './dom.js';

export function iniciarArrastre({ lista, paleta, mover, agregar }) {
  const lienzo = lista.parentElement;
  const indicador = el('div', { clase: 'lienzo-indicador', 'aria-hidden': 'true', hidden: true }, el('span', { clase: 'indicador-nota' }));
  lista.after(indicador);
  let arrastre = null;
  let desplazando = 0;
  let animando = false;

  function iniciar(evento, { id = null, tipo = null, receta = null, origen }) {
    if (arrastre || (evento.button !== undefined && evento.button !== 0)) return;
    evento.preventDefault();
    const caja = origen.getBoundingClientRect();
    const fantasma = origen.cloneNode(true);
    fantasma.classList.add('arrastre-fantasma');
    fantasma.style.width = `${Math.min(caja.width, 480)}px`;
    fantasma.setAttribute('aria-hidden', 'true');
    document.body.append(fantasma);
    arrastre = { id, tipo, receta, origen, fantasma, dx: Math.min(evento.clientX - caja.left, 40), dy: Math.min(evento.clientY - caja.top, 30), x: evento.clientX, y: evento.clientY, indice: null, dentro: false, nota: '' };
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
    const cabecera = lienzo.querySelector('[data-cabecera]').getBoundingClientRect();
    const pie = lienzo.querySelector('[data-pie]').getBoundingClientRect();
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
    else agregar(hecho.tipo, hecho.indice, { receta: hecho.receta });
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
    const fila = asa?.closest('[data-tipo]');
    // Un bloque ya diseñado (receta) se arrastra igual: lleva su receta para armarse al soltarlo.
    if (fila) iniciar(evento, { tipo: fila.dataset.tipo, receta: fila.dataset.receta ?? null, origen: fila });
  });
}
