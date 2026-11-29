// La vista previa de Diseñar: la tienda de verdad, dibujada por el servidor con lo que se está armando (sin guardarlo), en una ventana encima del editor y con el tamaño de la
// computadora o del celular. Va en un <iframe> con sandbox y sin links vivos: es para mirar. Se arma al abrirla (y con "Actualizar"), no mientras se escribe.
export function iniciarVista({ ruta, token, estado }) {
  const dialogo = document.querySelector('[data-vista-dialogo]');
  const abrir = document.querySelector('[data-vista-previa]');
  if (!dialogo || !abrir) return;
  const iframe = dialogo.querySelector('[data-vista-iframe]');
  const marco = dialogo.querySelector('[data-vista-marco]');
  const mensaje = dialogo.querySelector('[data-vista-estado]');
  const tamanos = [...dialogo.querySelectorAll('[data-vista-tamano]')];
  let ultimoPedido = 0;

  async function cargar() {
    const numero = ++ultimoPedido;
    mensaje.textContent = 'Armando la vista previa…';
    mensaje.classList.remove('vista-error');
    marco.setAttribute('aria-busy', 'true');
    const { bloques, estilo } = estado();
    try {
      const respuesta = await fetch(ruta, {
        method: 'POST',
        body: new URLSearchParams({ _csrf: token, bloques: JSON.stringify(bloques), estilo: JSON.stringify(estilo) }),
        credentials: 'same-origin',
      });
      if (numero !== ultimoPedido) return; // salió otro pedido después: vale ese
      const tipo = respuesta.headers.get('content-type') ?? '';
      if (respuesta.ok && !respuesta.redirected && tipo.includes('text/html')) {
        iframe.srcdoc = await respuesta.text();
        mensaje.textContent = 'Así se ve tu tienda con lo que armaste. Todavía no está guardado.';
      } else {
        const cuerpo = tipo.includes('json') ? await respuesta.json().catch(() => null) : null;
        throw new Error(cuerpo?.error ?? 'No pudimos armar la vista previa: puede que tu sesión haya vencido. Volvé a cargar la página e intentá de nuevo.');
      }
    } catch (error) {
      if (numero !== ultimoPedido) return;
      mensaje.textContent = error.message;
      mensaje.classList.add('vista-error');
    } finally {
      if (numero === ultimoPedido) marco.removeAttribute('aria-busy');
    }
  }

  abrir.addEventListener('click', () => {
    dialogo.showModal();
    cargar();
  });
  dialogo.querySelector('[data-vista-cerrar]').addEventListener('click', () => dialogo.close());
  dialogo.querySelector('[data-vista-actualizar]').addEventListener('click', cargar);
  // Un toque en el fondo oscuro (fuera de la ventana) la cierra.
  dialogo.addEventListener('click', (evento) => {
    if (evento.target === dialogo) dialogo.close();
  });
  for (const boton of tamanos) {
    boton.addEventListener('click', () => {
      for (const otro of tamanos) otro.setAttribute('aria-pressed', String(otro === boton));
      marco.classList.toggle('vista-celular', boton.dataset.vistaTamano === 'celular');
    });
  }
}
