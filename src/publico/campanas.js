// Editor de campañas (/admin/campanas): la vista previa se actualiza mientras se escribe, y se puede ver como en la compu o en el celular.
// El mail lo arma el servidor (el mismo código que lo envía), así que lo que se ve es lo que llega.
const editor = document.querySelector('[data-campana]');
if (editor) {
  const vista = editor.querySelector('[data-vista-mail]');
  const formulario = editor.querySelector('[data-formulario-campana]');

  for (const boton of editor.querySelectorAll('[data-ancho]')) {
    boton.addEventListener('click', () => {
      vista.classList.toggle('es-celular', boton.dataset.ancho === 'celular');
      for (const otro of editor.querySelectorAll('[data-ancho]')) otro.setAttribute('aria-pressed', String(otro === boton));
    });
  }

  if (formulario) {
    let demora;
    let ultima = 0;
    async function actualizar() {
      const numero = ++ultima;
      const cuerpo = new URLSearchParams({ _csrf: editor.dataset.csrf });
      for (const campo of ['asunto', 'mensaje', 'botonTexto', 'botonUrl']) cuerpo.set(campo, formulario.elements[campo].value);
      // Los archivos: los que ya están guardados y los que se acaban de elegir.
      for (const nombre of formulario.querySelectorAll('.campana-adjuntos li > span')) cuerpo.append('archivo', nombre.textContent.split('·')[0].trim());
      for (const archivo of formulario.elements.adjuntos?.files ?? []) cuerpo.append('archivo', archivo.name);
      try {
        const respuesta = await fetch('/admin/campanas/vista-previa', { method: 'POST', body: cuerpo, headers: { accept: 'application/json' } });
        if (respuesta.ok && numero === ultima) vista.srcdoc = (await respuesta.json()).html; // una respuesta vieja no pisa a una más nueva
      } catch {
        // Sin conexión la vista queda como estaba: al guardar se ve de nuevo.
      }
    }
    formulario.addEventListener('input', () => { clearTimeout(demora); demora = setTimeout(actualizar, 300); });
    formulario.addEventListener('change', actualizar);
  }
}
