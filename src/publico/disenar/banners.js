// Los banners de bienvenida, desde el panel del bloque de los banners: ver los que hay, subir uno, ordenarlos, borrarlos y darle a cada uno otra imagen para los celulares. Cada cambio vale al instante (los banners son de la tienda, no de la
// portada que se está armando: no esperan al botón de guardar). La imagen se guarda entera; para recortarla con precisión se usa Diseño (ver el link).
import { el } from './dom.js';

// Un pedido a los banners: el servidor responde { banners, maxBanners } con la lista nueva, o { error }.
async function pedir(ctx, url, cuerpo) {
  const respuesta = await fetch(url, { method: 'POST', body: cuerpo, headers: { accept: 'application/json' }, credentials: 'same-origin' });
  if (respuesta.redirected || !(respuesta.headers.get('content-type') ?? '').includes('json')) {
    throw new Error('No pudimos hacer el cambio: puede que tu sesión haya vencido. Volvé a cargar la página e intentá de nuevo.');
  }
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !datos?.banners) throw new Error(datos?.error ?? 'No pudimos hacer el cambio. Probá de nuevo.');
  ctx.actualizarBanners(datos);
}

export function seccionDeBanners(ctx) {
  const { datos, icono, token } = ctx;
  const { banners, maxBanners } = datos;
  const estado = el('p', { clase: 'ayuda imagen-estado', role: 'status' });
  const accion = async (hacer) => {
    estado.textContent = 'Un momento…';
    try {
      await hacer();
      ctx.anunciar('Listo.');
    } catch (error) {
      estado.textContent = error.message;
    }
  };

  const filas = banners.map((banner, n) => {
    const boton = (clase, nombre, titulo, accionDelBanner, deshabilitado = false) => {
      const nodo = el('button', { type: 'button', clase: `boton-icono boton-icono-chico ${clase}`.trim(), 'aria-label': `${titulo} el banner ${n + 1}`, title: titulo, disabled: deshabilitado }, icono(nombre));
      nodo.addEventListener('click', () => accion(() => pedir(ctx, `${datos.rutaBanners}/${banner.id}/${accionDelBanner}`, new URLSearchParams({ _csrf: token }))));
      return nodo;
    };
    // Otra imagen para los celulares (opcional): se sube, se cambia o se saca al instante. Sin ella, el celular usa la imagen de arriba.
    const entradaMovil = el('input', { type: 'file', id: `banner-movil-${banner.id}`, form: 'sin-formulario', clase: 'visualmente-oculto', accept: 'image/jpeg,image/png,image/webp', 'aria-label': `Imagen para celular del banner ${n + 1}` });
    entradaMovil.addEventListener('change', () => {
      const elegido = entradaMovil.files?.[0];
      if (!elegido) return;
      if (elegido.size > datos.maxMegas * 1024 * 1024) {
        estado.textContent = `La imagen pesa más de ${datos.maxMegas} MB. Achicala y probá de nuevo.`;
        entradaMovil.value = '';
        return;
      }
      accion(() => {
        const formulario = new FormData();
        formulario.set('_csrf', token);
        formulario.set('imagen', elegido);
        return pedir(ctx, `${datos.rutaBanners}/${banner.id}/movil`, formulario);
      });
    });
    const quitarMovil = el('button', { type: 'button', clase: 'boton boton-secundario boton-chico', 'aria-label': `Quitar la imagen para celular del banner ${n + 1}` }, 'Quitar');
    quitarMovil.addEventListener('click', () => accion(() => pedir(ctx, `${datos.rutaBanners}/${banner.id}/quitar-movil`, new URLSearchParams({ _csrf: token }))));
    const movil = el('div', { clase: 'banner-movil' },
      banner.urlMovil ? el('img', { src: banner.urlMovil, alt: '', clase: 'banner-miniatura-movil', loading: 'lazy' }) : null,
      el('span', { clase: 'ayuda', texto: banner.urlMovil ? 'Celular: tiene su propia imagen.' : 'Celular: usa la misma imagen.' }),
      el('label', { clase: 'boton boton-secundario boton-chico', for: `banner-movil-${banner.id}` }, icono('imagen', { tamano: 14 }), banner.urlMovil ? ' Cambiar' : ' Otra imagen para celular', entradaMovil),
      banner.urlMovil ? quitarMovil : null,
    );
    return el('li', { clase: 'banner-item' },
      el('img', { src: banner.url, alt: '', clase: 'banner-miniatura', loading: 'lazy' }),
      el('span', { clase: 'banner-datos' }, el('strong', { texto: banner.textoAlternativo || `Banner ${n + 1}` }), banner.enlace ? el('span', { clase: 'ayuda', texto: `Lleva a ${banner.enlace}` }) : null),
      el('span', { clase: 'banner-acciones' },
        boton('', 'arriba', 'Subir', 'subir', n === 0),
        boton('', 'abajo', 'Bajar', 'bajar', n === banners.length - 1),
        boton('boton-icono-peligro', 'basura', 'Borrar', 'borrar'),
      ),
      movil,
    );
  });

  // Agregar uno: se elige la imagen y, antes de subirla, se pueden completar el link y el texto.
  const archivo = el('input', { type: 'file', id: 'banner-nuevo', form: 'sin-formulario', clase: 'visualmente-oculto', accept: 'image/jpeg,image/png,image/webp', disabled: banners.length >= maxBanners });
  const nombre = el('span', { clase: 'zona-archivo-texto', texto: 'Elegir la imagen del banner' });
  const zona = el('label', { clase: 'zona-archivo zona-archivo-chica', for: 'banner-nuevo' }, icono('imagen'), nombre, archivo);
  const enlace = el('input', { type: 'text', id: 'banner-enlace', form: 'sin-formulario', maxlength: '300', inputmode: 'url', placeholder: '/categoria/ofertas o https://…', autocapitalize: 'off', spellcheck: 'false' });
  const texto = el('input', { type: 'text', id: 'banner-texto', form: 'sin-formulario', maxlength: '150' });
  const subir = el('button', { type: 'button', clase: 'boton boton-chico' }, icono('mas', { tamano: 14 }), ' Agregar el banner');
  const datosDelNuevo = el('div', { clase: 'banner-nuevo-datos', hidden: true },
    el('div', { clase: 'campo' }, el('label', { for: 'banner-enlace', texto: 'A dónde lleva (opcional)' }), enlace),
    el('div', { clase: 'campo' }, el('label', { for: 'banner-texto', texto: 'Texto de la imagen (opcional)' }), texto, el('span', { clase: 'ayuda', texto: 'Para quien no puede ver la imagen y para los buscadores.' })),
    subir,
  );
  archivo.addEventListener('change', () => {
    const elegido = archivo.files?.[0];
    datosDelNuevo.hidden = !elegido;
    nombre.textContent = elegido ? elegido.name : 'Elegir la imagen del banner';
    estado.textContent = elegido && elegido.size > datos.maxMegas * 1024 * 1024 ? `La imagen pesa más de ${datos.maxMegas} MB. Achicala y probá de nuevo.` : '';
    subir.disabled = Boolean(elegido && elegido.size > datos.maxMegas * 1024 * 1024);
  });
  subir.addEventListener('click', () =>
    accion(() => {
      const formulario = new FormData();
      formulario.set('_csrf', token);
      formulario.set('imagen', archivo.files[0]);
      formulario.set('enlace', enlace.value);
      formulario.set('textoAlternativo', texto.value);
      subir.disabled = true;
      return pedir(ctx, datos.rutaBanners, formulario).finally(() => {
        subir.disabled = false;
      });
    }),
  );

  return el('section', { clase: 'panel-grupo banners-gestion' },
    el('h4', { clase: 'panel-grupo-titulo', texto: 'Imágenes del carrusel' }),
    banners.length ? el('ol', { clase: 'banners-lista' }, filas) : el('p', { clase: 'ayuda', texto: 'Todavía no cargaste banners. Sin banners el carrusel no se muestra.' }),
    banners.length >= maxBanners
      ? el('p', { clase: 'ayuda', texto: maxBanners === 0 ? 'Tu plan no incluye banners.' : `Llegaste al máximo de ${maxBanners} banners de tu plan: borrá alguno para agregar otro.` })
      : [zona, datosDelNuevo],
    estado,
    el('p', { clase: 'ayuda', texto: 'Los banners se guardan al instante: no esperan al botón de guardar. La imagen se usa entera; para recortarla con precisión, usá Diseño.' }),
    datos.enlaceBanners ? el('a', { clase: 'boton boton-secundario boton-chico', href: datos.enlaceBanners, target: '_blank', rel: 'noopener' }, 'Recortar y acomodar en Diseño') : null,
  );
}
