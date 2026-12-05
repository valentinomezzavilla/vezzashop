// Las barras de Diseño (src/publico/rangos.js): sus topes, cómo se lee lo elegido y las cuentas que las llevan a medidas, que comparten el servidor y el navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { abrirBase } from '../src/db.js';
import { crearTienda } from '../src/tiendas.js';
import { actualizarAjustes, leerAjustes, AJUSTES_POR_DEFECTO } from '../src/diseno.js';
import { ANCHO_PAGINA, FOTO_ALTO, POR_FILA, RANGOS, REDONDEO, altoDeFoto, anchoMaximo, columnas, lectura, mensajeDeRango, radios, valorDeRango } from '../src/publico/rangos.js';

const css = readFileSync(new URL('../src/publico/tienda.css', import.meta.url), 'utf8');

// Cada paso de una barra, de punta a punta.
const pasos = ({ min, max, paso }) => Array.from({ length: Math.floor((max - min) / paso) + 1 }, (_, i) => min + i * paso);

test('cada barra llega justo a su extremo, lo de siempre cae en un paso y tiene todo lo que hace falta para dibujarla', () => {
  for (const [clave, r] of Object.entries(RANGOS)) {
    assert.ok(Number.isInteger(r.min) && Number.isInteger(r.max) && r.min < r.max && r.paso > 0, clave);
    assert.equal((r.max - r.min) % r.paso, 0, `${clave}: el paso llega justo al final de la barra`);
    assert.equal((r.defecto - r.min) % r.paso, 0, `${clave}: lo de siempre es un paso de la barra`);
    assert.ok(r.defecto >= r.min && r.defecto <= r.max, clave);
    assert.equal(AJUSTES_POR_DEFECTO[clave], r.defecto, `${clave}: el ajuste por defecto es el de la barra`);
    assert.ok(r.etiqueta && r.ayuda && r.extremos.length === 2 && r.extremos.every(Boolean), clave);
    assert.ok(r.muestra === undefined || ['esquinas', 'columnas', 'ancho', 'foto'].includes(r.muestra), clave);
    // Lo elegido se lee en cualquier punto de la barra, sin números sueltos ni textos rotos.
    for (const valor of pasos(r)) assert.match(lectura(clave, valor), /^[^\s].*[^\s]$/, `${clave} ${valor}`);
    assert.ok(!/undefined|NaN|\[object/.test(pasos(r).map((valor) => lectura(clave, valor)).join('|')), clave);
  }
  // El logo conserva sus topes de siempre: "Grande" (56 px) queda justo a la mitad de lo que puede medir.
  assert.equal(RANGOS.logoTamano.max / 2, 56);
});

test('valorDeRango: un entero dentro de la barra, también como número; lo demás no vale', () => {
  for (const [clave, { min, max }] of Object.entries(RANGOS)) {
    for (const valor of [min, max, Math.round((min + max) / 2)]) {
      assert.equal(valorDeRango(clave, String(valor)), valor, `${clave} ${valor}`);
      assert.equal(valorDeRango(clave, valor), valor, `${clave} ${valor} (número)`);
    }
    for (const raro of [min - 1, max + 1, '', '  ', null, undefined, 'x', '1e1', '0x20', '-5', `${min}.5`, '٣٢', ['40', '50'], {}, '__proto__', 'completo', 'cuadrada', 'suaves']) {
      assert.equal(valorDeRango(clave, raro), null, `${clave} ${JSON.stringify(raro)}`);
    }
    assert.ok(mensajeDeRango(clave).includes(`entre ${min} y ${max}`), clave);
  }
});

test('lo elegido se lee con palabras: los extremos y el medio de cada barra', () => {
  assert.equal(lectura('logoTamano', 40), '40 px de alto');
  assert.equal(lectura('esquinas', REDONDEO.max), 'Redondeadas: botones en forma de píldora');
  assert.equal(lectura('esquinas', REDONDEO.min), 'Rectas: todo en ángulo recto');
  assert.equal(lectura('esquinas', 60), '60 % de redondeo');
  assert.equal(lectura('tarjetas', 4), '4 por fila en la computadora');
  assert.equal(lectura('anchoPagina', 1240), '1240 px como máximo');
  assert.equal(lectura('anchoPagina', ANCHO_PAGINA.max), 'Todo el ancho de la pantalla');
  assert.equal(lectura('tarjetaFoto', 125), 'Vertical: el alto es el 125 % del ancho');
  assert.equal(lectura('tarjetaFoto', 100), 'Cuadrada: tan alta como ancha');
  assert.equal(lectura('tarjetaFoto', 75), 'Apaisada: el alto es el 75 % del ancho');
});

test('lo de siempre de cada barra es lo que dice tienda.css: con ese valor la tienda no agrega nada', () => {
  assert.deepEqual(radios(REDONDEO.defecto), { chico: 10, medio: 14, grande: 20, foto: 12, boton: 999 });
  for (const [variable, px] of [['--radio-chico', 10], ['--radio', 14], ['--radio-grande', 20], ['--radio-foto', 12]]) {
    assert.match(css, new RegExp(`${variable}: ${px}px;`), variable);
  }
  assert.match(css, /var\(--radio-boton, 999px\)/, 'el botón es una píldora');
  assert.deepEqual(columnas(POR_FILA.defecto), { media: 3, ancha: 4 });
  assert.match(css, /repeat\(var\(--columnas-media, 3\)/);
  assert.match(css, /repeat\(var\(--columnas, 4\)/);
  assert.equal(anchoMaximo(ANCHO_PAGINA.defecto), 1240);
  assert.match(css, /--ancho: 1240px;/);
  assert.equal(altoDeFoto(FOTO_ALTO.defecto), 100);
  assert.match(css, /aspect-ratio: 100 \/ var\(--foto-alto, 100\)/, 'el alto de la foto es un % de su ancho');
  assert.doesNotMatch(css, /data-foto/, 'la foto ya no es un atributo del body');
  // Todo lo que se ve como un botón sigue a la barra de esquinas: los chips de categorías, el selector de orden y la barra de compra del celular (como el pie).
  for (const selector of ['\\.chip', '\\.ordenar select', '\\.barra-compra']) {
    assert.match(css, new RegExp(`${selector} \\{[^}]*border-radius: var\\(--radio-boton, 99+px\\)`), selector);
  }
});

test('los nombres de antes valían lo mismo que sus números: cada tienda sigue con la forma que tenía', () => {
  // Esquinas: "Rectas" y "Redondeadas" son los extremos y "Suaves" queda en 60 % (la foto, a un píxel de lo que era).
  assert.deepEqual(radios(0), { chico: 0, medio: 0, grande: 0, foto: 0, boton: 0 });
  assert.deepEqual(radios(60), { chico: 6, medio: 8, grande: 12, foto: 7, boton: 10 });
  // Tarjetas "chicas", "normales" y "grandes": 5, 4 y 3 por fila, y una menos en la tableta.
  assert.deepEqual([5, 4, 3].map(columnas), [{ media: 4, ancha: 5 }, { media: 3, ancha: 4 }, { media: 2, ancha: 3 }]);
  // Ancho: angosto, normal, ancho y "todo el ancho", que es lo último de la barra (sin tope).
  assert.deepEqual([960, 1240, 1440, ANCHO_PAGINA.max].map(anchoMaximo), [960, 1240, 1440, null]);
  // Foto vertical (4:5), cuadrada (1:1) y apaisada (4:3): su alto en % del ancho.
  assert.deepEqual([125, 100, 75].map((alto) => 100 / alto), [0.8, 1, 4 / 3]);
});

test('radios y columnas: siempre enteros, crecen con la barra y se quedan dentro de ella aunque llegue un número cualquiera', () => {
  let anterior = radios(REDONDEO.min);
  for (const redondeo of pasos(REDONDEO).slice(1)) {
    const r = radios(redondeo);
    for (const medida of Object.keys(r)) {
      assert.ok(Number.isInteger(r[medida]) && r[medida] >= anterior[medida], `${medida} a ${redondeo} %`);
    }
    anterior = r;
  }
  // El botón es una píldora solo del todo redondeado: un paso antes sigue al radio de las tarjetas.
  assert.equal(radios(REDONDEO.max).boton, 999);
  assert.ok(radios(REDONDEO.max - REDONDEO.paso).boton < 20);
  // Lo que se sale de la barra se lleva adentro, y lo que no es un número vuelve a lo de siempre: el CSS siempre es válido.
  assert.deepEqual(radios(-30), radios(REDONDEO.min));
  assert.deepEqual(radios(5000), radios(REDONDEO.max));
  for (const raro of ['x', NaN, undefined, null, {}]) assert.deepEqual(radios(raro), radios(REDONDEO.defecto), String(raro));
  assert.deepEqual([columnas(1), columnas(99), columnas('x')], [{ media: 2, ancha: 2 }, { media: 4, ancha: 6 }, { media: 3, ancha: 4 }]);
  for (const porFila of pasos(POR_FILA)) {
    const c = columnas(porFila);
    assert.ok(c.media >= 2 && c.media <= 4 && c.media <= c.ancha, `${porFila} por fila`);
  }
  assert.equal(anchoMaximo(1), ANCHO_PAGINA.min);
  assert.equal(anchoMaximo(99_999), null);
  assert.equal(anchoMaximo('x'), ANCHO_PAGINA.defecto);
  assert.deepEqual([altoDeFoto(1), altoDeFoto(9_999), altoDeFoto('x')], [FOTO_ALTO.min, FOTO_ALTO.max, FOTO_ALTO.defecto]);
});

test('la migración 030 pasa la forma de la tienda de nombres a números, también en los diseños guardados y en la versión anterior', async () => {
  const base = await abrirBase(':memory:');
  const migracion = readFileSync(new URL('../src/migraciones/030_forma_en_barras.sql', import.meta.url), 'utf8');
  // Cada tienda con una forma distinta: las esquinas, los productos por fila, el ancho y la foto.
  const formas = [
    { esquinas: 60, tarjetas: 5, anchoPagina: 960, tarjetaFoto: 100 }, // suaves, chicas, angosto, cuadrada
    { esquinas: 0, tarjetas: 3, anchoPagina: 1680, tarjetaFoto: 75 }, // rectas, grandes, completo, apaisada
    { esquinas: 100, tarjetas: 4, anchoPagina: 1440, tarjetaFoto: 125 }, // redondeadas, normales, ancho, vertical
    { esquinas: 100, tarjetas: 4, anchoPagina: 1240, tarjetaFoto: 125 }, // todo de lo de antes
  ];
  const ids = [];
  for (const [n, forma] of formas.entries()) {
    const { tienda } = await crearTienda(base, { nombre: `Vieja ${n}`, email: `vieja-forma-${n}@ejemplo.com` });
    await actualizarAjustes(base, tienda.id, forma);
    ids.push(tienda.id);
  }
  // Se vuelve a como estaba la base antes de esa migración: cada columna con sus nombres y su CHECK.
  const antes = {
    esquinas: ["'redondeadas'", "CASE esquinas WHEN 60 THEN 'suaves' WHEN 0 THEN 'rectas' ELSE 'redondeadas' END", "'redondeadas', 'suaves', 'rectas'"],
    tarjetas: ["'normales'", "CASE tarjetas WHEN 5 THEN 'chicas' WHEN 3 THEN 'grandes' ELSE 'normales' END", "'chicas', 'normales', 'grandes'"],
    ancho_pagina: ["'normal'", "CASE ancho_pagina WHEN 960 THEN 'angosto' WHEN 1440 THEN 'ancho' WHEN 1680 THEN 'completo' ELSE 'normal' END", "'angosto', 'normal', 'ancho', 'completo'"],
    tarjeta_foto: ["'vertical'", "CASE tarjeta_foto WHEN 100 THEN 'cuadrada' WHEN 75 THEN 'apaisada' ELSE 'vertical' END", "'vertical', 'cuadrada', 'apaisada'"],
  };
  for (const [columna, [defecto, usando, lista]] of Object.entries(antes)) {
    await base.exec(`
      ALTER TABLE ajustes_tienda ALTER COLUMN ${columna} DROP DEFAULT;
      ALTER TABLE ajustes_tienda ALTER COLUMN ${columna} TYPE TEXT USING (${usando});
      ALTER TABLE ajustes_tienda ALTER COLUMN ${columna} SET DEFAULT ${defecto};
      ALTER TABLE ajustes_tienda ADD CONSTRAINT ajustes_tienda_${columna}_check CHECK (${columna} IN (${lista}))`);
  }
  assert.deepEqual(
    (await base.prepare('SELECT esquinas, tarjetas, ancho_pagina AS ancho, tarjeta_foto AS foto FROM ajustes_tienda ORDER BY tienda_id').all()).map((f) => [f.esquinas, f.tarjetas, f.ancho, f.foto]),
    [['suaves', 'chicas', 'angosto', 'cuadrada'], ['rectas', 'grandes', 'completo', 'apaisada'], ['redondeadas', 'normales', 'ancho', 'vertical'], ['redondeadas', 'normales', 'normal', 'vertical']],
  );
  const guardado = (esquinas, tarjetas, anchoPagina, tarjetaFoto) => JSON.stringify({ colorPrincipal: '#336699', esquinas, tarjetas, anchoPagina, tarjetaFoto, logoTamano: 40 });
  await base.prepare("INSERT INTO disenos_guardados (tienda_id, modo, ajustes) VALUES (?, 'manual', ?)").run(ids[1], guardado('rectas', 'grandes', 'completo', 'apaisada'));
  await base.prepare('INSERT INTO portada_anterior (tienda_id, bloques, ajustes) VALUES (?, ?, ?)').run(ids[0], '[]', guardado('suaves', 'chicas', 'angosto', 'cuadrada'));
  // Una versión anterior de cuando Diseñar solo manejaba los bloques (sin ajustes) no se toca.
  await base.prepare("INSERT INTO portada_anterior (tienda_id, bloques, ajustes) VALUES (?, '[]', '')").run(ids[2]);

  await base.exec(migracion);

  for (const [i, forma] of formas.entries()) {
    const ajustes = await leerAjustes(base, ids[i]);
    assert.deepEqual({ esquinas: ajustes.esquinas, tarjetas: ajustes.tarjetas, anchoPagina: ajustes.anchoPagina, tarjetaFoto: ajustes.tarjetaFoto }, forma, `la tienda ${i} sigue con la forma que tenía`);
  }
  const json = async (tabla) => Object.fromEntries((await base.prepare(`SELECT tienda_id AS id, ajustes FROM ${tabla}`).all()).map((f) => [f.id, f.ajustes]));
  assert.deepEqual(JSON.parse((await json('disenos_guardados'))[ids[1]]), { colorPrincipal: '#336699', esquinas: 0, tarjetas: 3, anchoPagina: 1680, tarjetaFoto: 75, logoTamano: 40 });
  assert.deepEqual(JSON.parse((await json('portada_anterior'))[ids[0]]), { colorPrincipal: '#336699', esquinas: 60, tarjetas: 5, anchoPagina: 960, tarjetaFoto: 100, logoTamano: 40 });
  assert.equal((await json('portada_anterior'))[ids[2]], '');
  // Las columnas ya no son de nombres: aceptan cualquier paso de la barra y las tiendas nuevas arrancan en lo de siempre.
  await base.prepare('UPDATE ajustes_tienda SET esquinas = 35, tarjetas = 6, ancho_pagina = 800, tarjeta_foto = 65 WHERE tienda_id = ?').run(ids[3]);
  const { tienda: nueva } = await crearTienda(base, { nombre: 'Nueva', email: 'nueva-forma@ejemplo.com' });
  await base.prepare('INSERT INTO ajustes_tienda (tienda_id) VALUES (?)').run(nueva.id);
  const elegida = await leerAjustes(base, ids[3]);
  assert.deepEqual([elegida.esquinas, elegida.tarjetas, elegida.anchoPagina, elegida.tarjetaFoto], [35, 6, 800, 65]);
  const sinTocar = await leerAjustes(base, nueva.id);
  // Solo con la 030 puesta, la foto de las tiendas nuevas todavía es la vertical de antes: la 031 la pasa a cuadrada.
  assert.deepEqual([sinTocar.esquinas, sinTocar.tarjetas, sinTocar.anchoPagina, sinTocar.tarjetaFoto], [REDONDEO.defecto, POR_FILA.defecto, ANCHO_PAGINA.defecto, 125]);
});

test('la migración 031: las tiendas nuevas arrancan con la foto cuadrada y las que ya estaban conservan la suya', async () => {
  const base = await abrirBase(':memory:');
  const migracion = readFileSync(new URL('../src/migraciones/031_foto_cuadrada_por_defecto.sql', import.meta.url), 'utf8');
  // La base como estaba antes de la 031: la foto de las tiendas nuevas era la vertical.
  await base.exec('ALTER TABLE ajustes_tienda ALTER COLUMN tarjeta_foto SET DEFAULT 125');
  const { tienda: vieja } = await crearTienda(base, { nombre: 'Vieja', email: 'vieja-foto@ejemplo.com' });
  await base.prepare('INSERT INTO ajustes_tienda (tienda_id) VALUES (?)').run(vieja.id);
  await base.exec(migracion);
  const { tienda: nueva } = await crearTienda(base, { nombre: 'Nueva', email: 'nueva-foto@ejemplo.com' });
  await base.prepare('INSERT INTO ajustes_tienda (tienda_id) VALUES (?)').run(nueva.id);
  assert.equal((await leerAjustes(base, vieja.id)).tarjetaFoto, 125, 'la que ya estaba conserva su foto vertical');
  assert.equal((await leerAjustes(base, nueva.id)).tarjetaFoto, FOTO_ALTO.defecto, 'la nueva arranca con la cuadrada');
  assert.equal(FOTO_ALTO.defecto, 100);
});
