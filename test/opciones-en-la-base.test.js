// Cada opción que el código ofrece para un ajuste de la tienda (una tipografía, un estilo de tarjeta...) tiene que poder guardarse en la base.
//
// Varias columnas de ajustes_tienda llevan un CHECK con la lista de valores válidos. Si se suma una opción en el código (por ejemplo una tipografía nueva
// o una plantilla que la usa) y la lista de la base no se amplía, la pantalla la ofrece, el servidor la valida bien y recién al guardar la base la rechaza
// con un error 500. Esta prueba lo atrapa: guarda cada opción de cada lista.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { abrirBase } from '../src/db.js';
import { crearTienda } from '../src/tiendas.js';
import { actualizarAjustes, leerAjustes, ESTILOS_MENU, FUENTES, SIN_STOCK, CATEGORIAS_PORTADA } from '../src/diseno.js';
import { LOGO_POSICIONES, PIE_ESTILOS, TARJETA_ESTILOS, TARJETA_TEXTOS, BANNERS_ANCHOS } from '../src/diseno-por-plan.js';
import { PLANTILLAS } from '../src/plantillas-diseno.js';

let db;
let tiendaId;

before(async () => {
  db = await abrirBase(':memory:');
  tiendaId = (await crearTienda(db, { nombre: 'Opciones', email: 'opciones@ejemplo.com', slug: 'opciones' })).tienda.id;
});

// Las que siguen siendo una lista de nombres. (Las esquinas, los productos por fila, el ancho de la página, la proporción de la foto y el tamaño del logo ya son
// números en una barra y sin CHECK: ver las migraciones 029 y 030.)
const LISTAS = {
  menuEstilo: ESTILOS_MENU,
  fuente: FUENTES,
  sinStock: SIN_STOCK,
  categoriasPortada: CATEGORIAS_PORTADA,
  logoPosicion: LOGO_POSICIONES,
  pieEstilo: PIE_ESTILOS,
  tarjetaEstilo: TARJETA_ESTILOS,
  tarjetaTexto: TARJETA_TEXTOS,
  bannersAncho: BANNERS_ANCHOS,
};

for (const [ajuste, lista] of Object.entries(LISTAS)) {
  test(`la base guarda todas las opciones de "${ajuste}" que ofrece el código`, async () => {
    for (const opcion of Object.keys(lista)) {
      await actualizarAjustes(db, tiendaId, { [ajuste]: opcion });
      assert.equal((await leerAjustes(db, tiendaId))[ajuste], opcion, `${ajuste} = ${opcion}`);
    }
  });
}

test('cada plantilla de Diseñar se puede guardar completa: los ajustes de estilo que trae entran en la base', async () => {
  for (const [clave, plantilla] of Object.entries(PLANTILLAS)) {
    const estilo = Object.fromEntries(Object.entries(plantilla.estilo ?? {}).filter(([ajuste]) => ajuste in LISTAS));
    await actualizarAjustes(db, tiendaId, estilo);
    const guardados = await leerAjustes(db, tiendaId);
    for (const [ajuste, valor] of Object.entries(estilo)) assert.equal(guardados[ajuste], valor, `${clave}: ${ajuste}`);
  }
});
