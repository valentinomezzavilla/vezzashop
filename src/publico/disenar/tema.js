// El "tema" con el que el editor dibuja lo que se está armando: de los ajustes de la tienda (colores, letra, esquinas...) salen las variables CSS con las que se pintan los bocetos y los
// marcos de la cabecera y el pie. Son cuentas simples y sin DOM (se pueden probar solas): lo que vale es lo que después muestra la vidriera, con las reglas de src/diseno-por-plan.js.
import { colorDeTextoSobre, esColor, mezclar, textoLegibleSobre, textoLegibleSobreAmbos } from './colores.js';
import { altoDeFoto, columnas, radios } from '../rangos.js';

// Lo de siempre en la vidriera (tienda.css): blanco y tinta casi negra (las esquinas, las columnas y la foto, en rangos.js).
const FONDO = '#ffffff';
const TEXTO = '#18181b';
const ACENTO = '#1a1a1a';
const PIE_CLARO = '#f5f5f6';
const FUENTE_DEL_SISTEMA = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// La opción elegida de un campo de opciones del esquema (para sacarle lo que necesita para dibujarse: `vista`).
export function opcionDe(esquema, clave, valor) {
  for (const elemento of Object.values(esquema)) {
    for (const grupo of elemento.grupos) {
      const campo = grupo.campos.find((c) => c.clave === clave);
      if (campo) return campo.opciones?.[valor] ?? null;
    }
  }
  return null;
}

const nombreDeFuente = (nombre) => (typeof nombre === 'string' && /^[A-Za-z][A-Za-z0-9 ]{1,39}$/.test(nombre.trim()) ? nombre.trim() : '');

// Las hojas de Google Fonts que hay que pedir para ver la tipografía elegida (la del menú de opciones y las que se escribieron a mano).
export function hojasDeFuente(estilo, esquema) {
  const hojas = [];
  const google = opcionDe(esquema, 'fuente', estilo.fuente)?.vista?.google;
  if (google) hojas.push(`https://fonts.googleapis.com/css2?family=${google}&display=swap`);
  for (const clave of ['fuenteTitulos', 'fuenteTexto']) {
    const nombre = nombreDeFuente(estilo[clave]);
    const hoja = nombre && `https://fonts.googleapis.com/css?family=${nombre.replaceAll(' ', '+')}:400,500,600,700&display=swap`;
    if (hoja && !hojas.includes(hoja)) hojas.push(hoja);
  }
  return hojas;
}

// El color de un bloque ya resuelto: "marca" es el color principal de la tienda.
export const resolverColor = (valor, colorPrincipal) => (valor === 'marca' ? (esColor(colorPrincipal) ? colorPrincipal : '') : esColor(valor) ? valor : '');

// Las variables CSS del tema de la página, como { '--pv-fondo': '#ffffff', ... }.
export function temaDe(estilo, esquema) {
  const hayFondo = esColor(estilo.colorFondo);
  const fondo = hayFondo ? estilo.colorFondo : FONDO;
  const hayTexto = esColor(estilo.colorTexto);
  const texto = hayTexto ? estilo.colorTexto : hayFondo ? textoLegibleSobre(fondo) : TEXTO;
  const acento = esColor(estilo.colorPrincipal) ? estilo.colorPrincipal : ACENTO;
  const cabecera = esColor(estilo.colorCabecera) ? estilo.colorCabecera : fondo;
  const franja = esColor(estilo.colorFranja) ? estilo.colorFranja : acento;
  // El pie: claro (el gris de siempre, o el que sale de los colores de la página), oscuro, del color de la marca o de otro color.
  const superficie = hayFondo || hayTexto ? mezclar(texto, fondo, 5) : PIE_CLARO;
  const pie = { oscuro: '#18181b', marca: acento, propio: esColor(estilo.colorPie) ? estilo.colorPie : superficie }[estilo.pieEstilo] ?? superficie;
  const esquinas = radios(estilo.esquinas);
  const fuente = opcionDe(esquema, 'fuente', estilo.fuente)?.vista ?? {};
  const propiaTitulos = nombreDeFuente(estilo.fuenteTitulos);
  const propiaTexto = nombreDeFuente(estilo.fuenteTexto);
  return {
    '--pv-fondo': fondo,
    '--pv-texto': texto,
    '--pv-acento': acento,
    '--pv-acento-texto': colorDeTextoSobre(acento),
    '--pv-tarjeta': esColor(estilo.colorTarjetas) ? estilo.colorTarjetas : 'transparent',
    '--pv-superficie': superficie,
    '--pv-cabecera': cabecera,
    '--pv-cabecera-texto': textoLegibleSobre(cabecera),
    '--pv-franja': franja,
    '--pv-franja-texto': colorDeTextoSobre(franja),
    '--pv-pie': pie,
    '--pv-pie-texto': textoLegibleSobre(pie),
    '--pv-fuente-titulos': propiaTitulos ? `"${propiaTitulos}", ${FUENTE_DEL_SISTEMA}` : fuente.titulos ?? FUENTE_DEL_SISTEMA,
    '--pv-fuente-texto': propiaTexto ? `"${propiaTexto}", ${FUENTE_DEL_SISTEMA}` : fuente.texto ?? FUENTE_DEL_SISTEMA,
    '--pv-radio-chico': `${esquinas.chico}px`,
    '--pv-radio': `${esquinas.medio}px`,
    '--pv-radio-grande': `${esquinas.grande}px`,
    '--pv-radio-foto': `${esquinas.foto}px`,
    '--pv-radio-boton': `${esquinas.boton}px`,
    '--pv-columnas': columnas(estilo.tarjetas).ancha,
    '--pv-foto-alto': altoDeFoto(estilo.tarjetaFoto),
  };
}

// Los colores de un bloque (de su fondo y su texto), o null si no tiene: { fondo, texto, completo } y, con un degradé, también fondo2. `fondo` puede ser '' (solo cambió el texto).
// Es la misma regla que estiloDeBloque en src/portada.js: sin texto elegido, el que mejor se lee sobre el fondo (sobre los dos colores, en un degradé; o sobre el de la página, si el
// bloque no tiene).
export function temaDeBloque(props, estilo, tema) {
  const fondo = resolverColor(props.colorFondo, estilo.colorPrincipal);
  const fondo2 = fondo ? resolverColor(props.colorFondo2, estilo.colorPrincipal) : '';
  const degrade = Boolean(fondo2) && fondo2 !== fondo;
  const elegido = esColor(props.colorTexto) ? props.colorTexto : '';
  if (!fondo && !elegido) return null;
  const base = fondo || tema['--pv-fondo'];
  const texto = elegido || (degrade ? textoLegibleSobreAmbos(fondo, fondo2) : textoLegibleSobre(base));
  return { fondo, texto, completo: Boolean(fondo) && props.ancho === 'completo', ...(degrade && { fondo2 }) };
}
