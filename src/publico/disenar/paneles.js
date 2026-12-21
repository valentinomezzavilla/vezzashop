// Las propiedades de lo que se eligió en Diseñar: un bloque de la portada o una parte de la página (toda la página, la franja de anuncios, la cabecera o el pie). Se arman solas a partir de los
// campos de cada uno (portada.js para los bloques, diseno-editor.js para el resto): un campo nuevo no necesita código acá. Lo que el plan no incluye se muestra bloqueado, con qué plan lo trae.
import { el } from './dom.js';
import { crearCampo } from './campos.js';
import { seccionDeBanners } from './banners.js';
import { resolverColor, temaDe } from './tema.js';
import { esColor, textoLegibleSobre, textoLegibleSobreAmbos } from './colores.js';
import { MODOS_DE_GAMA, gamaDesdeColor } from '../gama.js';
import { GRUPOS_DE_BLOQUE, avisosDeDiseno, estiloRapidoActual, estilosRapidos, grupoDe, paletaActual, seMuestra } from './acciones.js';

const idDeCampoDeBloque = (bloque, campo) => `campo-${bloque.id}-${campo.clave}`;
const idDeCampoDeEstilo = (campo) => `estilo-${campo.clave}`;

// El aviso de lo que el plan no incluye: qué función falta y qué planes la tienen.
function avisoDePlan(ctx, funciones) {
  const { plan } = ctx.datos;
  return el('div', { clase: 'plan-bloqueo-mini', role: 'note' },
    ctx.icono('candado', { tamano: 16 }),
    el('span', {},
      el('strong', { texto: `Tu plan no incluye ${funciones.map((f) => `«${plan.titulos[f]}»`).join(' ni ')}. ` }),
      ...funciones.map((f) => (plan.incluyen[f]?.length ? el('span', { texto: `La incluye${plan.incluyen[f].length === 1 ? '' : 'n'}: ${plan.incluyen[f].join(', ')}. ` }) : null)),
    ),
  );
}

// Un grupo de campos de ajustes de la tienda (con su título y, si el plan no incluye algo, su aviso).
function grupoDeEstilo(ctx, grupo) {
  const { estilo, errores } = ctx.estado();
  const { plan } = ctx.datos;
  const visibles = grupo.campos.filter((campo) => !campo.mostrarSi || Object.entries(campo.mostrarSi).every(([clave, valor]) => estilo[clave] === valor));
  if (visibles.length === 0) return null;
  const bloqueadas = [...new Set(visibles.filter((c) => c.funcion && !plan.puede[c.funcion]).map((c) => c.funcion))];
  const campos = visibles.map((campo) => {
    const bloqueado = Boolean(campo.funcion && !plan.puede[campo.funcion]);
    const referencia = campo.contraste ? () => (esValido(estilo[campo.contraste]) ? estilo[campo.contraste] : temaDe(estilo, ctx.esquema)['--pv-fondo']) : null;
    return crearCampo(ctx, campo, {
      id: idDeCampoDeEstilo(campo),
      valor: estilo[campo.clave],
      error: errores.estilo[campo.clave],
      bloqueado,
      referencia,
      alCambiar: (valor, entrada) => ctx.cambiarEstilo(campo, valor, entrada),
    });
  });
  const cuerpo = [bloqueadas.length ? avisoDePlan(ctx, bloqueadas) : null, ...campos];
  return grupoPlegable(ctx, grupo.titulo, cuerpo);
}

// El color principal de la tienda, siempre a mano (arriba de "Estilo de la tienda", en la columna de la izquierda): es el color que más se cambia y no hay que ir a buscarlo
// a «Toda la página». Es el mismo campo del esquema (mismo plan, mismo valor), con otro id para no repetir el del panel.
export function controlDeColorPrincipal(ctx) {
  const campo = ctx.datos.esquema.pagina?.grupos.flatMap((g) => g.campos).find((c) => c.clave === 'colorPrincipal');
  if (!campo) return null;
  const { estilo, errores } = ctx.estado();
  const bloqueado = Boolean(campo.funcion && !ctx.datos.plan.puede[campo.funcion]);
  const control = crearCampo(ctx, campo, {
    id: 'rapido-colorPrincipal',
    valor: estilo.colorPrincipal,
    error: errores.estilo.colorPrincipal,
    bloqueado,
    referencia: null,
    alCambiar: (valor, entrada) => ctx.cambiarEstilo(campo, valor, entrada),
  });
  return bloqueado ? el('div', {}, avisoDePlan(ctx, [campo.funcion]), control) : control;
}

// Un grupo de campos con su título: se puede cerrar para achicar el panel (y queda cerrado mientras se siga editando, aunque el panel se vuelva a armar).
function grupoPlegable(ctx, titulo, contenido) {
  if (!titulo) return el('section', { clase: 'panel-grupo' }, ...contenido);
  const abierto = !ctx.gruposCerrados.has(titulo);
  const detalles = el('details', { clase: 'panel-grupo', open: abierto }, el('summary', { clase: 'panel-grupo-titulo', texto: titulo }), el('div', { clase: 'panel-grupo-cuerpo' }, ...contenido));
  detalles.addEventListener('toggle', () => (detalles.open ? ctx.gruposCerrados.delete(titulo) : ctx.gruposCerrados.add(titulo)));
  return detalles;
}

const esValido = (valor) => typeof valor === 'string' && /^#[0-9a-f]{6}$/.test(valor);

const gruposDe = (ctx, clave) => ctx.datos.esquema[clave].grupos.map((grupo) => grupoDeEstilo(ctx, grupo)).filter(Boolean);

// Las acciones de un bloque, arriba de sus propiedades: duplicarlo, ocultarlo (sin borrarlo) y copiar o pegar su diseño en otro.
function accionesDeBloque(bloque, ctx) {
  const def = ctx.catalogo[bloque.tipo];
  const { bloques, portapapeles } = ctx.estado();
  const lleno = bloques.filter((b) => b.tipo === bloque.tipo).length >= def.maximo || bloques.length >= ctx.datos.maxBloques;
  const oculto = bloque.props.oculto === true;
  const conDiseno = def.campos.some((c) => ['estilo', 'diseno'].includes(grupoDe(c)));
  const boton = (accion, icono, texto, extra = {}) => el('button', { type: 'button', clase: 'boton boton-chico boton-secundario', 'data-accion': accion, ...extra }, ctx.icono(icono, { tamano: 16 }), ` ${texto}`);
  return el('div', { clase: 'panel-acciones', role: 'group', 'aria-label': `Acciones de «${def.titulo}»` },
    def.obligatorio ? null : boton('duplicar', 'copiar', 'Duplicar', { disabled: lleno, title: lleno ? 'Ya tenés el máximo de este bloque' : 'Agrega una copia justo debajo (Ctrl+D)' }),
    def.obligatorio || !def.campos.some((c) => c.clave === 'oculto') ? null : boton('ocultar', oculto ? 'ojo' : 'ojo-tachado', oculto ? 'Mostrar' : 'Ocultar', { 'aria-pressed': String(oculto), title: oculto ? 'Vuelve a verse en tu tienda' : 'Deja de verse en tu tienda, sin borrarlo' }),
    conDiseno ? boton('copiar-diseno', 'pincel', 'Copiar diseño', { title: 'Copia los colores, el fondo, el aire y el movimiento para pegarlos en otro bloque' }) : null,
    conDiseno ? boton('pegar-diseno', 'varita', 'Pegar diseño', { disabled: !portapapeles, title: portapapeles ? `Pega el diseño de «${portapapeles.titulo}»` : 'Primero copiá el diseño de otro bloque' }) : null,
  );
}

// Los estilos de un toque para el fondo de un bloque (ver estilosRapidos en acciones.js).
function estilosRapidosDe(bloque, ctx) {
  const { estilo } = ctx.estado();
  const actual = estiloRapidoActual(bloque.props, estilo);
  return el('div', { clase: 'estilos-rapidos-caja' },
    el('span', { clase: 'etiqueta', texto: 'Estilos rápidos' }),
    el('div', { clase: 'estilos-rapidos', role: 'group', 'aria-label': 'Estilos rápidos' },
      ...estilosRapidos(estilo).map((opcion) => {
        const muestra = el('span', { clase: 'estilo-rapido-muestra', 'aria-hidden': 'true' }, el('span', { texto: 'Aa' }));
        muestra.style.background = opcion.muestra;
        const fondo = opcion.props.colorFondo === 'marca' ? estilo.colorPrincipal : opcion.props.colorFondo;
        muestra.style.color = esColor(fondo) ? textoLegibleSobre(fondo) : 'inherit';
        if (opcion.clave === 'degrade') muestra.style.color = textoLegibleSobreAmbos(resolverColor('marca', estilo.colorPrincipal) || '#1a1a1a', opcion.props.colorFondo2);
        return el('button', { type: 'button', clase: 'estilo-rapido', 'data-estilo-rapido': opcion.clave, 'aria-pressed': String(actual === opcion.clave) }, muestra, el('span', { texto: opcion.titulo }));
      }),
    ),
  );
}

// El bloque de WhatsApp necesita el número de la tienda (se carga en el pie): si no está, se avisa con un atajo para ir a cargarlo.
function avisoDeWhatsapp(bloque, ctx) {
  if (bloque.tipo !== 'contacto' || ctx.estado().estilo.whatsapp) return null;
  return el('div', { clase: 'aviso-mini', role: 'note' },
    ctx.icono('alerta', { tamano: 16 }),
    el('span', {}, el('strong', { texto: 'Falta tu número de WhatsApp. ' }), 'Sin él, este bloque no se ve en tu tienda. '),
    el('button', { type: 'button', clase: 'enlace', 'data-ir-elemento': 'pie', 'data-ir-campo': 'whatsapp', texto: 'Cargarlo en el pie' }),
  );
}

// Lo que está elegido en el diseño del bloque pero no se va a ver en la tienda (un borde sin color de fondo, por ejemplo), con un atajo cuando se arregla con un toque.
// Se vuelve a armar cada vez que cambia algo del bloque (el contenedor se queda en el panel).
export function refrescarAvisosDeDiseno(contenedor, bloque, ctx) {
  const { estilo } = ctx.estado();
  const tema = temaDe(estilo, ctx.esquema);
  const avisos = avisosDeDiseno(bloque.props, { colorPrincipal: estilo.colorPrincipal, colorFondoPagina: tema['--pv-fondo'] });
  contenedor.replaceChildren(
    ...avisos.map((aviso) => el('div', { clase: 'aviso-mini', role: 'note' },
      ctx.icono('alerta', { tamano: 16 }),
      el('span', {}, aviso.texto, ' '),
      aviso.arreglo ? el('button', { type: 'button', clase: 'enlace', 'data-poner-fondo': true, texto: 'Usar el color de mi marca' }) : null,
    )),
  );
}

// Las propiedades de un bloque de la portada: sus acciones, su contenido y, en grupos que se pliegan, sus colores, su espacio y movimiento y cuándo se ve. El catálogo y los
// banners, además, con lo de la tienda que tiene que ver con ellos.
export function panelDeBloque(bloque, ctx) {
  const { estilo, errores } = ctx.estado();
  const def = ctx.catalogo[bloque.tipo];
  const general = errores.bloques[bloque.id]?.[''];
  const visibles = def.campos.filter((campo) => seMuestra(campo, bloque.props));
  const crear = (campo) =>
    crearCampo(ctx, campo.clave === 'colorTexto' ? { ...campo, contraste: true } : campo, {
      id: idDeCampoDeBloque(bloque, campo),
      valor: bloque.props[campo.clave] ?? '',
      error: errores.bloques[bloque.id]?.[campo.clave],
      bloqueado: false,
      // El texto se tiene que leer sobre el fondo del bloque, o sobre el de la página si el bloque no tiene.
      referencia: campo.clave === 'colorTexto' ? () => resolverColor(bloque.props.colorFondo, ctx.estado().estilo.colorPrincipal) || temaDe(ctx.estado().estilo, ctx.esquema)['--pv-fondo'] : null,
      alCambiar: (valor, entrada) => ctx.cambiarBloque(bloque, campo, valor, entrada),
    });
  const grupos = GRUPOS_DE_BLOQUE.flatMap(({ clave, titulo }) => {
    const campos = visibles.filter((campo) => grupoDe(campo) === clave);
    if (campos.length === 0) return [];
    if (!titulo) return campos.map(crear);
    return [grupoPlegable(ctx, titulo, [clave === 'estilo' ? estilosRapidosDe(bloque, ctx) : null, ...campos.map(crear)].filter(Boolean))];
  });
  const titulo = el('div', { clase: 'panel-titulo-bloque' }, def.icono ? ctx.icono(def.icono) : null, el('h3', { clase: 'panel-bloque', texto: def.titulo }));
  const contenedorDeAvisos = el('div', { clase: 'avisos-diseno', 'data-avisos-diseno': true });
  refrescarAvisosDeDiseno(contenedorDeAvisos, bloque, ctx);
  return [
    titulo,
    el('p', { clase: 'ayuda', texto: def.ayuda }),
    accionesDeBloque(bloque, ctx),
    avisoDeWhatsapp(bloque, ctx),
    contenedorDeAvisos,
    general ? el('p', { clase: 'error-campo', role: 'alert', texto: general }) : null,
    ...grupos,
    def.campos.length === 0 && !ctx.datos.esquema[bloque.tipo] ? el('p', { clase: 'ayuda', texto: 'Este bloque no tiene nada para completar acá.' }) : null,
    // Lo de la tienda entera que se cambia desde este bloque.
    ...(ctx.datos.esquema[bloque.tipo] && estilo ? gruposDe(ctx, bloque.tipo) : []),
    bloque.tipo === 'banners' ? seccionDeBanners(ctx) : null,
    def.obligatorio ? null : el('button', { type: 'button', clase: 'boton boton-peligro-suave boton-chico', 'data-quitar-panel': true }, ctx.icono('basura'), ' Quitar este bloque'),
  ].filter(Boolean);
}

// "Armá la tuya con un color": se elige el color principal y el sistema arma el resto de la gama (fondo, texto, tarjetas, cabecera, franja y pie). Las muestras se ven en vivo.
function gamaDeUnColor(ctx) {
  const { estilo } = ctx.estado();
  ctx.gama ??= { modo: 'claro' };
  const color = el('input', { type: 'color', id: 'gama-color', form: 'sin-formulario', value: esValido(estilo.colorPrincipal) ? estilo.colorPrincipal : '#1a1a1a', 'aria-label': 'Tu color principal', 'data-gama-color': true });
  const muestras = el('span', { clase: 'paleta-muestras gama-muestras', 'aria-hidden': 'true' });
  const pintar = () => {
    const gama = gamaDesdeColor(color.value, ctx.gama.modo);
    muestras.replaceChildren(...['colorFondo', 'colorTarjetas', 'colorPrincipal', 'colorTexto', 'colorFranja'].map((c) => {
      const punto = el('i');
      punto.style.background = gama?.[c] || '#ffffff';
      return punto;
    }));
  };
  const modos = el('div', { clase: 'gama-modos', role: 'group', 'aria-label': 'Cómo se viste tu color' },
    ...Object.entries(MODOS_DE_GAMA).map(([clave, modo]) => {
      const radio = el('input', { type: 'radio', form: 'sin-formulario', name: 'gama-modo', value: clave, checked: ctx.gama.modo === clave });
      radio.addEventListener('change', () => {
        ctx.gama.modo = clave;
        pintar();
      });
      return el('label', { clase: 'casilla', title: modo.ayuda }, radio, ` ${modo.titulo}`);
    }),
  );
  color.addEventListener('input', pintar);
  pintar();
  const aplicar = el('button', { type: 'button', clase: 'boton boton-chico', 'data-gama-aplicar': true, texto: 'Usar esta gama' });
  aplicar.addEventListener('click', () => ctx.aplicarGama?.(color.value, ctx.gama.modo));
  return el('div', { clase: 'gama', 'data-gama': true },
    el('label', { clase: 'etiqueta', for: 'gama-color', texto: 'Armá la tuya con un color' }),
    el('p', { clase: 'ayuda', texto: 'Elegí tu color principal y armamos el resto: el fondo, el texto, las tarjetas, la cabecera, la franja y el pie, siempre con buen contraste.' }),
    el('div', { clase: 'gama-fila' }, color, muestras, aplicar),
    modos,
  );
}

// Las combinaciones de colores pensadas para tiendas: un toque cambia los colores de toda la página (lo que el plan incluye).
function combinacionesDeColores(ctx) {
  const { estilo } = ctx.estado();
  const paletas = ctx.datos.paletas ?? {};
  const actual = paletaActual(estilo, paletas);
  const lista = el('div', { clase: 'paletas', role: 'group', 'aria-label': 'Combinaciones de colores' },
    ...Object.entries(paletas).map(([clave, paleta]) => {
      const muestras = el('span', { clase: 'paleta-muestras', 'aria-hidden': 'true' }, ...['colorFondo', 'colorPrincipal', 'colorTexto', 'colorFranja'].map((c) => {
        const punto = el('i');
        punto.style.background = paleta[c] || '#ffffff';
        return punto;
      }));
      return el('button', { type: 'button', clase: 'paleta-boton', 'data-paleta-colores': clave, 'aria-pressed': String(actual === clave), title: paleta.ayuda }, muestras, el('span', { texto: paleta.titulo }));
    }),
  );
  return grupoPlegable(ctx, 'Combinaciones de colores', [gamaDeUnColor(ctx), el('p', { clase: 'ayuda', texto: 'Pensadas para que todo combine y se lea bien. Un toque cambia los colores de toda tu tienda; después podés ajustar cada uno.' }), lista]);
}

// Las propiedades de una parte de la página: toda la página, la franja, la cabecera o el pie.
export function panelDeElemento(clave, ctx) {
  const elemento = ctx.datos.esquema[clave];
  return [
    el('h3', { clase: 'panel-bloque', texto: elemento.titulo }),
    el('p', { clase: 'ayuda', texto: elemento.ayuda }),
    clave === 'pagina' && Object.keys(ctx.datos.paletas ?? {}).length ? combinacionesDeColores(ctx) : null,
    ...gruposDe(ctx, clave),
  ].filter(Boolean);
}

// Vuelve a calcular los avisos de contraste de los colores que se ven (cuando cambia el color del que dependen).
export function refrescarContrastes(contenedor) {
  contenedor.querySelectorAll('.campo-color').forEach((campo) => campo.refrescarContraste?.());
}
