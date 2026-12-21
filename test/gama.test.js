// La gama de colores que el sistema arma a partir de un color principal (src/publico/gama.js): siempre se lee, tiene el tono del color elegido y la acepta el servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODOS_DE_GAMA, gamaDesdeColor, modoDeGama, recolorearBloques } from '../src/publico/gama.js';
import { CONTRASTE_MINIMO, contraste, esColor } from '../src/publico/disenar/colores.js';
import { CLAVES_DE_PALETA, plantillasParaElEditor } from '../src/plantillas-diseno.js';
import { validarEstilo } from '../src/diseno-editor.js';
import { AJUSTES_POR_DEFECTO } from '../src/diseno.js';
import { CLAVES_DE_FUNCIONES } from '../src/diseno-por-plan.js';

// Colores de todos los matices, intensidades y claros: de los chillones a los casi blancos, negros y grises.
function coloresDePrueba() {
  const hex = (h, s, l) => {
    const a = s * Math.min(l, 1 - l);
    const canal = (n) => {
      const k = (n + h / 30) % 12;
      return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0');
    };
    return `#${canal(0)}${canal(8)}${canal(4)}`;
  };
  const colores = [];
  for (let h = 0; h < 360; h += 20) for (const [s, l] of [[1, 0.5], [0.9, 0.2], [0.8, 0.85], [0.3, 0.5]]) colores.push(hex(h, s, l));
  return [...colores, '#000000', '#ffffff', '#808080', '#1a1a1a'];
}

test('la gama trae todas las claves de una combinación de colores, con colores válidos', () => {
  for (const modo of Object.keys(MODOS_DE_GAMA)) {
    const gama = gamaDesdeColor('#1d4ed8', modo);
    assert.deepEqual(Object.keys(gama), CLAVES_DE_PALETA, modo);
    for (const clave of CLAVES_DE_PALETA.filter((c) => c !== 'pieEstilo' && c !== 'colorPie')) assert.ok(esColor(gama[clave]), `${modo}: ${clave}`);
    assert.ok(['propio', 'marca'].includes(gama.pieEstilo));
  }
});

test('con cualquier color y en cualquier modo el texto se lee sobre el fondo y sobre las tarjetas', () => {
  for (const color of coloresDePrueba()) {
    for (const modo of Object.keys(MODOS_DE_GAMA)) {
      const g = gamaDesdeColor(color, modo);
      assert.ok(contraste(g.colorTexto, g.colorFondo) >= CONTRASTE_MINIMO, `${color} ${modo}: texto sobre el fondo`);
      assert.ok(contraste(g.colorTexto, g.colorTarjetas) >= CONTRASTE_MINIMO, `${color} ${modo}: texto sobre las tarjetas`);
    }
  }
});

test('el servidor acepta la gama armada (sin errores de contraste) con cualquier color y modo', () => {
  for (const color of coloresDePrueba()) {
    for (const modo of Object.keys(MODOS_DE_GAMA)) {
      const { errores, ajustes } = validarEstilo(gamaDesdeColor(color, modo), AJUSTES_POR_DEFECTO, CLAVES_DE_FUNCIONES);
      assert.deepEqual(errores, {}, `${color} ${modo}`);
      assert.equal(ajustes.colorFondo, gamaDesdeColor(color, modo).colorFondo);
    }
  }
});

test('la gama tiene el tono del color elegido y cada modo se distingue', () => {
  const claro = gamaDesdeColor('#2563eb', 'claro');
  const oscuro = gamaDesdeColor('#2563eb', 'oscuro');
  const vivo = gamaDesdeColor('#2563eb', 'vivo');
  assert.equal(claro.colorPrincipal, '#2563eb');
  assert.ok(contraste(claro.colorFondo, '#ffffff') < 1.1, 'el fondo claro es casi blanco');
  assert.ok(contraste(oscuro.colorFondo, '#000000') < 2, 'el fondo oscuro es casi negro');
  assert.equal(modoDeGama(claro), 'claro');
  assert.equal(modoDeGama(oscuro), 'oscuro');
  assert.equal(modoDeGama(vivo), 'vivo');
  assert.equal(vivo.colorCabecera, vivo.colorPrincipal, 'en el modo vivo la cabecera va en el color de la marca');
  // El fondo azulado: el canal azul es el más alto.
  const [r, , b] = [1, 3, 5].map((i) => Number.parseInt(claro.colorFondo.slice(i, i + 2), 16));
  assert.ok(b > r);
});

test('un color que no es válido no arma nada, y un modo desconocido usa el claro', () => {
  assert.equal(gamaDesdeColor('rojo'), null);
  assert.equal(gamaDesdeColor(''), null);
  assert.deepEqual(gamaDesdeColor('#2563EB', 'inventado'), gamaDesdeColor('#2563eb', 'claro'));
});

test('las gamas de las plantillas se reconocen en su modo, y vestir una plantilla con otro color no rompe su portada', () => {
  for (const [clave, plantilla] of Object.entries(plantillasParaElEditor())) {
    const modo = modoDeGama(plantilla.estilo);
    const gama = gamaDesdeColor('#be185d', modo);
    const estilo = { ...plantilla.estilo, ...gama };
    const { errores } = validarEstilo(estilo, AJUSTES_POR_DEFECTO, CLAVES_DE_FUNCIONES);
    assert.deepEqual(errores, {}, clave);
    assert.equal(recolorearBloques(plantilla.bloques, plantilla.estilo, gama).length, plantilla.bloques.length, clave);
  }
});

test('al vestir la plantilla de hogar con otro color, su portada crema pasa al tono del pie de la gama nueva', () => {
  const hogar = plantillasParaElEditor().hogar;
  const gama = gamaDesdeColor('#0f766e', modoDeGama(hogar.estilo));
  const portada = (bloques) => bloques.find((b) => b.tipo === 'portada').props.colorFondo;
  assert.equal(portada(hogar.bloques), '#efe5d9');
  assert.equal(portada(recolorearBloques(hogar.bloques, hogar.estilo, gama)), gama.colorPie);
});

test('recolorearBloques cambia solo los colores de la combinación y no toca los bloques de entrada', () => {
  const de = { colorPrincipal: '#111111', colorFondo: '#efe5d9', colorPie: '#efe5d9' };
  const a = { colorPrincipal: '#2563eb', colorFondo: '#f7f8fa', colorPie: '#e4e8f1' };
  const bloques = [{ tipo: 'portada', props: { colorFondo: '#EFE5D9', titulo: 'Hola', colorFondo2: '#ffffff', ancho: 'completo' } }];
  const nuevos = recolorearBloques(bloques, de, a);
  assert.deepEqual(nuevos[0].props, { colorFondo: '#f7f8fa', titulo: 'Hola', colorFondo2: '#ffffff', ancho: 'completo' });
  assert.equal(bloques[0].props.colorFondo, '#EFE5D9');
});
