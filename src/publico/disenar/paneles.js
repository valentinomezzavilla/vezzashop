// Las propiedades de lo que se eligió en Diseñar: un bloque de la portada o una parte de la página (toda la página, la franja de anuncios, la cabecera o el pie). Se arman solas a partir de los
// campos de cada uno (portada.js para los bloques, diseno-editor.js para el resto): un campo nuevo no necesita código acá. Lo que el plan no incluye se muestra bloqueado, con qué plan lo trae.
import { el } from './dom.js';
import { crearCampo } from './campos.js';
import { resolverColor, temaDe } from './tema.js';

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

// Las propiedades de un bloque de la portada: sus campos, sus colores y, el catálogo y los banners, también lo de la tienda que tiene que ver con ellos.
export function panelDeBloque(bloque, ctx) {
  const { estilo, errores } = ctx.estado();
  const def = ctx.catalogo[bloque.tipo];
  const general = errores.bloques[bloque.id]?.[''];
  const deContenido = def.campos.filter((campo) => campo.grupo !== 'estilo');
  const deColor = def.campos.filter((campo) => campo.grupo === 'estilo');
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
  const enlaceBanners = bloque.tipo === 'banners' && ctx.datos.enlaceBanners
    ? el('a', { clase: 'boton boton-secundario boton-chico', href: ctx.datos.enlaceBanners, target: '_blank', rel: 'noopener' }, 'Cargar o cambiar los banners')
    : null;
  return [
    el('h3', { clase: 'panel-bloque', texto: def.titulo }),
    el('p', { clase: 'ayuda', texto: def.ayuda }),
    general ? el('p', { clase: 'error-campo', role: 'alert', texto: general }) : null,
    ...deContenido.map(crear),
    def.campos.length === 0 && !ctx.datos.esquema[bloque.tipo] ? el('p', { clase: 'ayuda', texto: 'Este bloque no tiene nada para completar acá.' }) : null,
    deColor.length ? grupoPlegable(ctx, 'Colores y fondo', deColor.map(crear)) : null,
    // Lo de la tienda entera que se cambia desde este bloque.
    ...(ctx.datos.esquema[bloque.tipo] && estilo ? gruposDe(ctx, bloque.tipo) : []),
    enlaceBanners,
    def.obligatorio ? null : el('button', { type: 'button', clase: 'boton boton-peligro-suave boton-chico', 'data-quitar-panel': true }, ctx.icono('basura'), ' Quitar este bloque'),
  ].filter(Boolean);
}

// Las propiedades de una parte de la página: toda la página, la franja, la cabecera o el pie.
export function panelDeElemento(clave, ctx) {
  const elemento = ctx.datos.esquema[clave];
  return [
    el('h3', { clase: 'panel-bloque', texto: elemento.titulo }),
    el('p', { clase: 'ayuda', texto: elemento.ayuda }),
    ...gruposDe(ctx, clave),
  ];
}

// Vuelve a calcular los avisos de contraste de los colores que se ven (cuando cambia el color del que dependen).
export function refrescarContrastes(contenedor) {
  contenedor.querySelectorAll('.campo-color').forEach((campo) => campo.refrescarContraste?.());
}
