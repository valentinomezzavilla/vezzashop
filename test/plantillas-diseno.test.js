// Las plantillas (portadas enteras por rubro) y las combinaciones de colores que ofrece Diseñar (src/plantillas-diseno.js). Lo que se aplica con un toque
// tiene que poder guardarse tal cual: colores que se leen, bloques válidos, sin texto de relleno y sin nada fuera de los catálogos cerrados.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLAVES_DE_PALETA, PALETAS, PLANTILLAS, estiloDePaleta, paletasParaElEditor, plantillasParaElEditor } from '../src/plantillas-diseno.js';
import { validarEstilo } from '../src/diseno-editor.js';
import { AJUSTES_POR_DEFECTO, FUENTES } from '../src/diseno.js';
import { CLAVES_DE_FUNCIONES, contraste, textoLegibleSobre } from '../src/diseno-por-plan.js';
import { BLOQUES, normalizarBloques, validarColoresDeBloques } from '../src/portada.js';

test('combinaciones de colores: cada una se guarda sin errores y lo que va sobre la cabecera y el pie se lee', () => {
  assert.ok(Object.keys(PALETAS).length >= 10);
  for (const [clave, paleta] of Object.entries(PALETAS)) {
    assert.ok(paleta.titulo && paleta.ayuda, clave);
    const { errores } = validarEstilo(estiloDePaleta(clave), AJUSTES_POR_DEFECTO, CLAVES_DE_FUNCIONES);
    assert.deepEqual(errores, {}, clave);
    assert.ok(contraste(paleta.colorTexto, paleta.colorFondo) >= 4.5, `${clave}: el texto sobre el fondo`);
    assert.ok(contraste(textoLegibleSobre(paleta.colorCabecera), paleta.colorCabecera) >= 4.5, `${clave}: la cabecera`);
    if (paleta.colorPie) assert.ok(contraste(textoLegibleSobre(paleta.colorPie), paleta.colorPie) >= 4.5, `${clave}: el pie`);
    assert.deepEqual(Object.keys(estiloDePaleta(clave)), CLAVES_DE_PALETA);
  }
  // Lo que recibe el editor es una copia: tocarla no cambia las combinaciones.
  const copia = paletasParaElEditor();
  copia.clasica.colorPrincipal = '#ff0000';
  assert.notEqual(PALETAS.clasica.colorPrincipal, '#ff0000');
});

test('plantillas: cada una trae una portada válida, con colores que se leen y una letra que existe', () => {
  const plantillas = plantillasParaElEditor();
  assert.deepEqual(Object.keys(plantillas), Object.keys(PLANTILLAS));
  for (const [clave, plantilla] of Object.entries(plantillas)) {
    assert.ok(plantilla.titulo && plantilla.ayuda && Object.hasOwn(PALETAS, plantilla.paleta), clave);
    assert.ok(Object.hasOwn(FUENTES, plantilla.estilo.fuente), `${clave}: fuente ${plantilla.estilo.fuente}`);
    const { errores: erroresEstilo, efectivos } = validarEstilo(plantilla.estilo, AJUSTES_POR_DEFECTO, CLAVES_DE_FUNCIONES);
    assert.deepEqual(erroresEstilo, {}, clave);
    // Los bloques llegan sin id (el editor les da uno nuevo) y el servidor no les encuentra nada para corregir.
    assert.ok(plantilla.bloques.every((b) => !('id' in b) && Object.hasOwn(BLOQUES, b.tipo)), clave);
    const { bloques, errores } = normalizarBloques(plantilla.bloques);
    assert.deepEqual(errores, [], clave);
    assert.ok(bloques.some((b) => b.tipo === 'catalogo'), `${clave}: tiene el catálogo`);
    assert.deepEqual(validarColoresDeBloques(bloques, { colorPrincipal: efectivos.colorPrincipal, colorFondoPagina: efectivos.colorFondo }), [], `${clave}: colores`);
    // Sin texto de relleno: los títulos que trae son de sección ("Novedades"), nunca frases inventadas sobre la tienda.
    for (const bloque of plantilla.bloques) {
      for (const campo of ['texto', 'antetitulo', 'botonTexto', 'botonEnlace', 'imagen']) assert.ok(!bloque.props?.[campo], `${clave}/${bloque.tipo}.${campo}: sin relleno`);
    }
  }
});

test('las plantillas son variadas: distintas combinaciones de colores, letras y primeras secciones', () => {
  const plantillas = Object.values(PLANTILLAS);
  assert.ok(new Set(plantillas.map((p) => p.paleta)).size >= 6);
  assert.ok(new Set(plantillas.map((p) => p.estilo.fuente)).size >= 4);
  assert.ok(new Set(plantillas.map((p) => p.bloques.map((b) => b.tipo).join())).size === plantillas.length, 'no hay dos iguales');
});

test('plantillas: la forma (esquinas, productos por fila y foto) son números de las barras y de verdad se aplican', () => {
  for (const [clave, plantilla] of Object.entries(plantillasParaElEditor())) {
    const { ajustes } = validarEstilo(plantilla.estilo, AJUSTES_POR_DEFECTO, CLAVES_DE_FUNCIONES);
    for (const campo of ['esquinas', 'tarjetas', 'tarjetaFoto']) {
      assert.equal(typeof plantilla.estilo[campo], 'number', `${clave}: ${campo} es un número (no un nombre de antes)`);
      assert.equal(ajustes[campo], plantilla.estilo[campo], `${clave}: ${campo} llega a los ajustes tal cual`);
    }
  }
  // Las rectas son de verdad rectas, no las esquinas de siempre.
  assert.equal(plantillasParaElEditor().moda.estilo.esquinas, 0);
});
