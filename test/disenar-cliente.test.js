// Las cuentas que hace el navegador en Diseñar (publico/disenar/colores.js y tema.js) tienen que dar lo mismo que las del servidor (diseno-por-plan.js, diseno.js y portada.js): son las que avisan
// del contraste en el momento y las que pintan los bocetos con lo que la tienda va eligiendo. Lo que vale (y bloquea el guardado) es la validación del servidor, pero si las dos cuentas se
// separan el cliente vería una cosa y la tienda otra. Estos tests las comparan con muchos colores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorDeTextoSobre, estiloDeTienda } from '../src/diseno.js';
import { REDONDEO, POR_FILA, FOTO_ALTO, radios } from '../src/publico/rangos.js';
import { COLORES, contraste, esOscuro, estiloAvanzado, luminancia, textoLegibleSobre } from '../src/diseno-por-plan.js';
import { ELEMENTOS } from '../src/diseno-editor.js';
import { estiloDeBloque } from '../src/portada.js';
import * as cliente from '../src/publico/disenar/colores.js';
import { hojasDeFuente, opcionDe, resolverColor, temaDe, temaDeBloque } from '../src/publico/disenar/tema.js';

// Colores de muestra: una grilla pareja y unos cuantos "al azar" (con una semilla fija, para que el test sea siempre el mismo).
function muestras() {
  const pasos = [0, 51, 102, 153, 204, 255];
  const hex = (n) => n.toString(16).padStart(2, '0');
  const colores = pasos.flatMap((r) => pasos.flatMap((g) => pasos.map((b) => `#${hex(r)}${hex(g)}${hex(b)}`)));
  let semilla = 123456789;
  const siguiente = () => {
    semilla = (semilla * 1664525 + 1013904223) % 4294967296;
    return semilla;
  };
  for (let i = 0; i < 300; i++) colores.push(`#${hex(siguiente() % 256)}${hex(siguiente() % 256)}${hex(siguiente() % 256)}`);
  return colores;
}
const COLORES_DE_MUESTRA = muestras();

test('colores: el cliente y el servidor calculan igual la luminancia, qué texto se lee mejor y el texto sobre el color principal', () => {
  for (const color of COLORES_DE_MUESTRA) {
    assert.ok(Math.abs(cliente.luminancia(color) - luminancia(color)) < 1e-12, `luminancia ${color}`);
    assert.equal(cliente.textoLegibleSobre(color), textoLegibleSobre(color), `textoLegibleSobre ${color}`);
    assert.equal(cliente.esOscuro(color), esOscuro(color), `esOscuro ${color}`);
    assert.equal(cliente.colorDeTextoSobre(color), colorDeTextoSobre(color), `colorDeTextoSobre ${color}`);
  }
});

test('colores: el contraste entre dos colores es el mismo en el cliente y en el servidor, y el mínimo también', () => {
  assert.equal(cliente.CONTRASTE_MINIMO, 4.5);
  const pocos = COLORES_DE_MUESTRA.filter((_, i) => i % 7 === 0);
  for (const a of pocos) {
    for (const b of pocos.filter((_, i) => i % 5 === 0)) assert.ok(Math.abs(cliente.contraste(a, b) - contraste(a, b)) < 1e-12, `${a} sobre ${b}`);
  }
  assert.equal(cliente.contraste('#000000', '#ffffff'), 21);
  assert.equal(cliente.contraste('#777777', '#777777'), 1);
});

test('colores: esColor y mezclar (la mezcla de dos colores, como color-mix en sRGB)', () => {
  for (const bueno of ['#000000', '#ffffff', '#1a2b3c']) assert.equal(cliente.esColor(bueno), true, bueno);
  for (const malo of ['#FFFFFF', '#fff', 'rojo', '', null, undefined, 5, '#gggggg', '#ffffff00']) assert.equal(cliente.esColor(malo), false, String(malo));
  assert.equal(cliente.mezclar('#000000', '#ffffff', 50), '#808080');
  assert.equal(cliente.mezclar('#ff0000', '#0000ff', 100), '#ff0000');
  assert.equal(cliente.mezclar('#ff0000', '#0000ff', 0), '#0000ff');
  assert.equal(cliente.mezclar('#102030', '#ffffff', 5).length, 7);
  assert.ok(cliente.PALETA.every(cliente.esColor) && new Set(cliente.PALETA).size === cliente.PALETA.length, 'la paleta son colores válidos y sin repetir');
});

test('tema: sin elegir nada es la tienda de siempre (los valores de tienda.css y de los ajustes por defecto)', () => {
  const tema = temaDe({}, ELEMENTOS);
  assert.equal(tema['--pv-fondo'], '#ffffff');
  assert.equal(tema['--pv-texto'], COLORES.colorTexto.defecto);
  assert.equal(tema['--pv-acento'], '#1a1a1a');
  assert.equal(tema['--pv-acento-texto'], '#ffffff');
  assert.equal(tema['--pv-pie'], COLORES.colorPie.defecto);
  assert.equal(tema['--pv-franja'], '#1a1a1a', 'la franja usa el color principal si no tiene el suyo');
  assert.equal(tema['--pv-cabecera'], '#ffffff');
  assert.deepEqual([tema['--pv-radio-chico'], tema['--pv-radio'], tema['--pv-radio-grande'], tema['--pv-radio-foto'], tema['--pv-radio-boton']], ['10px', '14px', '20px', '12px', '999px']);
});

test('tema: el texto, la franja y el pie salen de lo que se eligió, con la misma regla que la tienda', () => {
  // Solo el fondo: el texto es el que mejor se lee sobre él (igual que estiloAvanzado en el servidor).
  for (const fondo of ['#111111', '#ffffff', '#fef3c7', '#1d4ed8', '#9ca3af']) {
    const tema = temaDe({ colorFondo: fondo }, ELEMENTOS);
    assert.equal(tema['--pv-texto'], textoLegibleSobre(fondo), fondo);
    assert.ok(estiloAvanzado({ colorFondo: fondo, colorPrincipal: '#1a1a1a', pieEstilo: 'claro' }).css.includes(`--texto: ${tema['--pv-texto']}`), `${fondo}: la tienda usa el mismo texto`);
  }
  const elegido = temaDe({ colorFondo: '#111111', colorTexto: '#ffe08a', colorPrincipal: '#aa3300', colorFranja: '#ffd166', colorCabecera: '#222222', colorTarjetas: '#1f1f1f' }, ELEMENTOS);
  assert.equal(elegido['--pv-texto'], '#ffe08a');
  assert.equal(elegido['--pv-franja'], '#ffd166');
  assert.equal(elegido['--pv-franja-texto'], colorDeTextoSobre('#ffd166'), 'el texto de la franja se calcula como el de los botones');
  assert.equal(elegido['--pv-cabecera'], '#222222');
  assert.equal(elegido['--pv-cabecera-texto'], textoLegibleSobre('#222222'));
  assert.equal(elegido['--pv-tarjeta'], '#1f1f1f');
  // El pie: oscuro, del color de la marca, de otro color o claro (que sigue a los colores de la página).
  const pie = (estilo) => temaDe({ colorPrincipal: '#aa3300', ...estilo }, ELEMENTOS);
  assert.equal(pie({ pieEstilo: 'oscuro' })['--pv-pie'], '#18181b');
  assert.equal(pie({ pieEstilo: 'marca' })['--pv-pie'], '#aa3300');
  assert.equal(pie({ pieEstilo: 'propio', colorPie: '#0a2540' })['--pv-pie'], '#0a2540');
  assert.equal(pie({ pieEstilo: 'propio' })['--pv-pie'], COLORES.colorPie.defecto, 'otro color sin elegir: el de siempre');
  assert.equal(pie({ pieEstilo: 'oscuro' })['--pv-pie-texto'], textoLegibleSobre('#18181b'));
  assert.equal(pie({ pieEstilo: 'inventado' })['--pv-pie'], COLORES.colorPie.defecto);
  // Lo que no es un color no se usa.
  const roto = temaDe({ colorFondo: 'rojo', colorTexto: '#FFF', colorPrincipal: 5 }, ELEMENTOS);
  assert.deepEqual([roto['--pv-fondo'], roto['--pv-texto'], roto['--pv-acento']], ['#ffffff', COLORES.colorTexto.defecto, '#1a1a1a']);
});

test('tema: las esquinas, los productos por fila, la foto y las tipografías son los de la tienda', () => {
  // En cada paso de la barra de esquinas, el editor dibuja con los mismos radios que la tienda imprime (con lo de siempre, la tienda no imprime nada: ahí valen los de tienda.css).
  for (let redondeo = REDONDEO.min; redondeo <= REDONDEO.max; redondeo += REDONDEO.paso) {
    const r = radios(redondeo);
    const tema = temaDe({ esquinas: redondeo }, ELEMENTOS);
    assert.deepEqual([tema['--pv-radio-chico'], tema['--pv-radio'], tema['--pv-radio-grande'], tema['--pv-radio-foto'], tema['--pv-radio-boton']], [r.chico, r.medio, r.grande, r.foto, r.boton].map((n) => `${n}px`), `${redondeo} %`);
    const variables = estiloDeTienda({ fuente: 'sistema', esquinas: redondeo, tarjetas: POR_FILA.defecto, colorFranja: '' }).variables;
    assert.equal(variables, redondeo === REDONDEO.defecto ? '' : `--radio-chico: ${r.chico}px; --radio: ${r.medio}px; --radio-grande: ${r.grande}px; --radio-foto: ${r.foto}px; --radio-boton: ${r.boton}px`, `${redondeo} %`);
  }
  assert.equal(temaDe({}, ELEMENTOS)['--pv-radio-boton'], '999px', 'sin esquinas elegidas, las de siempre');
  // Los productos por fila y la proporción de la foto, igual que la tienda.
  assert.deepEqual([3, 5].map((porFila) => temaDe({ tarjetas: porFila }, ELEMENTOS)['--pv-columnas']), [3, 5]);
  assert.deepEqual([temaDe({}, ELEMENTOS)['--pv-columnas'], temaDe({}, ELEMENTOS)['--pv-foto-alto']], [POR_FILA.defecto, FOTO_ALTO.defecto]);
  assert.equal(temaDe({ tarjetaFoto: 75 }, ELEMENTOS)['--pv-foto-alto'], 75);
  const elegante = estiloDeTienda({ fuente: 'elegante', esquinas: 100, tarjetas: 4, colorFranja: '' });
  assert.ok(elegante.variables.includes(`--fuente-titulos: ${temaDe({ fuente: 'elegante' }, ELEMENTOS)['--pv-fuente-titulos']}`), 'la letra de los títulos');
  // Las hojas de Google Fonts a pedir son las mismas que pide la tienda: la del menú y las escritas a mano.
  const ajustes = { fuente: 'moderna', fuenteTitulos: 'Playfair Display', fuenteTexto: 'Lora', esquinas: 100, tarjetas: 4, colorFranja: '' };
  const servidor = estiloDeTienda(ajustes);
  assert.deepEqual(hojasDeFuente(ajustes, ELEMENTOS), [servidor.hojaDeFuente, ...servidor.hojasExtra]);
  assert.deepEqual(hojasDeFuente({ fuente: 'sistema', fuenteTitulos: 'no válida!!' }, ELEMENTOS), []);
  assert.equal(opcionDe(ELEMENTOS, 'logoPosicion', 'centro').titulo, 'Al centro');
  assert.equal(opcionDe(ELEMENTOS, 'esquinas', 50), null, 'las esquinas ya no son opciones: son una barra');
  assert.equal(opcionDe(ELEMENTOS, 'campo-que-no-existe', 'x'), null);
});

test('tema de un bloque: sus colores son los que calcula la tienda (estiloDeBloque en el servidor)', () => {
  const paginas = [{}, { colorFondo: '#111111' }, { colorFondo: '#fef3c7', colorPrincipal: '#aa3300' }];
  const bloques = [
    {},
    { colorFondo: '#111111' },
    { colorFondo: '#fef3c7' },
    { colorFondo: 'marca' },
    { colorFondo: 'marca', ancho: 'completo' },
    { colorFondo: '#1d4ed8', colorTexto: '#ffe08a', ancho: 'completo' },
    { colorTexto: '#7a1f1f' },
    { colorFondo: 'rojo', colorTexto: '#GGG' },
  ];
  for (const pagina of paginas) {
    const ajustes = { colorPrincipal: '#1a1a1a', ...pagina };
    const tema = temaDe(ajustes, ELEMENTOS);
    for (const props of bloques) {
      const servidor = estiloDeBloque(props, ajustes);
      const propio = temaDeBloque(props, ajustes, tema);
      if (!servidor.estilo) {
        assert.equal(propio, null, JSON.stringify({ pagina, props }));
        continue;
      }
      const fondo = servidor.estilo.match(/^background: (#[0-9a-f]{6});/)?.[1] ?? '';
      const texto = servidor.estilo.match(/(?:^|; )color: (#[0-9a-f]{6});/)?.[1];
      assert.deepEqual(propio, { fondo, texto, completo: servidor.clase.includes('bloque-completo') }, JSON.stringify({ pagina, props }));
    }
  }
  assert.equal(resolverColor('marca', '#aa3300'), '#aa3300');
  assert.equal(resolverColor('marca', 'nada'), '');
});
