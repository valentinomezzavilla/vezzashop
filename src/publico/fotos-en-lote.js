// Fotos en lote: sube las fotos de a tandas (así una carpeta entera no es un solo pedido enorme) y cuenta cómo salió.
// Sin JavaScript, el formulario se envía normal y sube hasta 20 por vez.
const TANDA = 10;
const CLAVE = 'fotosEnLoteResultado';

const resultado = document.querySelector('[data-lote-resultado]');
const guardado = sessionStorage.getItem(CLAVE);
if (resultado && guardado) {
  sessionStorage.removeItem(CLAVE);
  const { tipo, texto } = JSON.parse(guardado);
  resultado.textContent = texto;
  resultado.className = `aviso aviso-${tipo === 'ok' ? 'ok' : 'error'}`;
  resultado.hidden = false;
}

const formulario = document.querySelector('[data-lote-form]');
if (formulario && window.fetch) {
  const entrada = formulario.querySelector('[data-lote-archivos]');
  const estado = formulario.querySelector('[data-lote-estado]');
  const boton = formulario.querySelector('[data-lote-subir]');

  formulario.addEventListener('submit', async (evento) => {
    const archivos = [...entrada.files];
    if (archivos.length === 0) return;
    evento.preventDefault();
    boton.disabled = true;
    const csrf = formulario.querySelector('[name="_csrf"]').value;
    const total = { agregadas: 0, repetidas: 0, sinLugar: 0 };
    const errores = [];

    for (let i = 0; i < archivos.length; i += TANDA) {
      estado.textContent = `Subiendo ${Math.min(i + TANDA, archivos.length)} de ${archivos.length}…`;
      const datos = new FormData();
      datos.set('_csrf', csrf);
      for (const archivo of archivos.slice(i, i + TANDA)) datos.append('fotos', archivo);
      try {
        const respuesta = await fetch(formulario.action, { method: 'POST', body: datos, headers: { 'X-Lote': '1' }, credentials: 'same-origin' });
        const cuerpo = await respuesta.json();
        if (!respuesta.ok) errores.push(cuerpo.texto);
        else for (const clave of Object.keys(total)) total[clave] += cuerpo[clave] ?? 0;
      } catch {
        errores.push('Se cortó la conexión. Las que ya subieron están abajo; volvé a elegir las demás.');
        break;
      }
    }

    const partes = [];
    if (total.agregadas) partes.push(`Subimos ${total.agregadas} foto${total.agregadas === 1 ? '' : 's'}.`);
    if (total.repetidas) partes.push(`${total.repetidas} ya estaba${total.repetidas === 1 ? '' : 'n'} esperando y no se repitió.`);
    if (total.sinLugar) partes.push(`No entraron ${total.sinLugar}: pueden esperar hasta 300 a la vez. Completá algunas y subí el resto.`);
    partes.push(...new Set(errores));
    sessionStorage.setItem(CLAVE, JSON.stringify({ tipo: errores.length || (total.sinLugar && !total.agregadas) ? 'error' : 'ok', texto: partes.join(' ') }));
    location.reload();
  });
}
