// El borde de abajo de un bloque (ola, curva, diagonal) y el fondo de punta a punta: lo que el editor Diseñar avisa y dibuja tiene que ser lo que hace la tienda.
// Se probaba lo del servidor (qué clases recibe cada bloque), el aviso del editor (acciones.js) y que cada vista de bloque tenga lo que el CSS necesita para recortar el borde.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { BLOQUES, estiloDeBloque } from '../src/portada.js';
import { avisosDeDiseno } from '../src/publico/disenar/acciones.js';

const FORMAS = ['ola', 'curva', 'diagonal'];
const pagina = { colorPrincipal: '#9a3412', colorFondoPagina: '#ffffff' };

test('el editor avisa justo cuando la tienda no dibuja el borde o el fondo de punta a punta', () => {
  const casos = [
    { props: { forma: 'ola' }, avisa: ['forma'] },
    { props: { forma: 'ola', ancho: 'completo' }, avisa: ['forma', 'ancho'] },
    { props: { ancho: 'completo' }, avisa: ['ancho'] },
    { props: { forma: 'ola', colorFondo: '#111111' }, avisa: [] },
    { props: { forma: 'curva', colorFondo: 'marca', ancho: 'completo' }, avisa: [] },
    { props: { forma: 'recta' }, avisa: [] },
    { props: {}, avisa: [] },
    // Un fondo casi igual al de la página: el borde existe pero no se distingue.
    { props: { forma: 'ola', colorFondo: '#fcfcfc' }, avisa: ['forma'] },
    { props: { forma: 'recta', colorFondo: '#fcfcfc' }, avisa: [] },
  ];
  for (const { props, avisa } of casos) {
    assert.deepEqual(avisosDeDiseno(props, pagina).map((a) => a.clave), avisa, JSON.stringify(props));
  }
  // Sin fondo, lo que el editor avisa es lo que la tienda no hace; con fondo, la tienda lo hace.
  for (const forma of FORMAS) {
    assert.ok(!estiloDeBloque({ forma }, pagina).clase.includes('bloque-forma-'));
    assert.ok(estiloDeBloque({ forma, colorFondo: '#111111' }, pagina).clase.includes(`bloque-forma-${forma}`));
  }
  assert.ok(!estiloDeBloque({ ancho: 'completo' }, pagina).clase.includes('bloque-completo'));
  assert.ok(avisosDeDiseno({ forma: 'ola' }, pagina)[0].arreglo === 'poner-fondo');
  assert.equal(avisosDeDiseno({ forma: 'ola', colorFondo: '#fcfcfc' }, pagina)[0].arreglo, null);
});

test('las franjas con forma se apilan de arriba hacia abajo para que no se tapen las curvas entre sí', () => {
  const con = estiloDeBloque({ forma: 'ola', colorFondo: '#111111' }, pagina, { capa: 7 });
  assert.match(con.estilo, /; --capa: 7;$/);
  assert.ok(!/;;/.test(con.estilo));
  // Sin forma, o sin lugar en la pila, no se agrega nada.
  assert.ok(!estiloDeBloque({ colorFondo: '#111111' }, pagina, { capa: 7 }).estilo.includes('--capa'));
  assert.ok(!estiloDeBloque({ forma: 'ola', colorFondo: '#111111' }, pagina).estilo.includes('--capa'));
  // Solo enteros: nada raro se imprime en el estilo de la vidriera.
  assert.ok(!estiloDeBloque({ forma: 'ola', colorFondo: '#111111' }, pagina, { capa: '7;} x{' }).estilo.includes('--capa'));
});

test('toda vista de bloque deja que el CSS recorte su borde: tiene la clase que define el alto de la forma', () => {
  const css = readFileSync(new URL('../src/publico/tienda.css', import.meta.url), 'utf8');
  const definidas = css.match(/^:is\(([^)]*)\)\s*\{\s*--forma-alto/m)?.[1] ?? css.match(/^(\.[\w-]+)\s*\{\s*--forma-alto/m)?.[1] ?? '';
  const clases = definidas.split(',').map((c) => c.trim().replace(/^\./, ''));
  assert.ok(clases.includes('bloque') && clases.includes('seccion-destacados'));
  const dir = new URL('../src/vistas/tienda/', import.meta.url);
  // Los bloques que ofrecen la forma del borde (los banners, el espacio y el catálogo no la tienen).
  const conForma = Object.entries(BLOQUES).filter(([, def]) => def.campos.some((c) => c.clave === 'forma')).map(([tipo]) => tipo);
  const vistas = readdirSync(dir).filter((f) => /^portada-.*\.ejs$/.test(f) && conForma.includes(f.slice('portada-'.length, -'.ejs'.length)));
  assert.equal(vistas.length, conForma.length, 'cada bloque con forma tiene su vista');
  for (const archivo of vistas) {
    const texto = readFileSync(new URL(archivo, dir), 'utf8');
    const clasesDeLaRaiz = ((texto.match(/<section class="([^"]*)/) ?? [])[1] ?? '').replace(/<%[\s\S]*?%>/g, ' ');
    assert.ok(texto.includes('e.estilo'), `${archivo}: no usa el estilo del bloque`);
    assert.ok(clases.some((c) => clasesDeLaRaiz.split(/\s+/).includes(c)), `${archivo}: su <section> no tiene ninguna de ${clases.join(', ')}`);
  }
});
