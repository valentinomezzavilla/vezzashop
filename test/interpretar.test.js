import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarHoja } from '../src/importacion/interpretar.js';

const VACIO = { pesoKg: null, altoCm: null, anchoCm: null, profundidadCm: null, link: null, textoImg: null };

test('agrupa en un producto las filas con el mismo nombre y arma sus variantes', () => {
  const { productos, errores } = interpretarHoja([
    ['ID', 'Nombre', 'Descripción', 'Categorías', 'Marca', 'Precio', 'Precio promocional', 'Stock',
      'Atributo 1', 'Valor 1', 'Atributo 2', 'Valor 2', 'Visible', 'Peso (kg)'],
    ['REM-S-NEG', 'Remera Básica', 'Algodón', 'Ropa > Remeras', 'Marca X', 12500, null, 10,
      'Talle', 'S', 'Color', 'Negro', 'Sí', '0,2'],
    ['REM-M-NEG', 'remera basica', null, null, null, '12.500', null, 5,
      null, 'M', null, 'Negro', null, null],
    ['GORRA-1', 'Gorra', null, 'Accesorios', null, 8000, 7000, 3,
      null, null, null, null, 'No', null],
  ]);

  assert.deepEqual(errores, []);
  assert.deepEqual(productos, [
    {
      slug: 'remera-basica', nombre: 'Remera Básica', descripcion: 'Algodón', marca: 'Marca X',
      categorias: [['Ropa', 'Remeras']], visible: true, atributos: ['Talle', 'Color'], primeraFila: 2,
      variantes: [
        { fila: 2, idProducto: 'REM-S-NEG', valores: ['S', 'Negro'], precioCentavos: 1250000,
          precioPromocionalCentavos: null, stock: 10, ...VACIO, pesoKg: 0.2 },
        { fila: 3, idProducto: 'REM-M-NEG', valores: ['M', 'Negro'], precioCentavos: 1250000,
          precioPromocionalCentavos: null, stock: 5, ...VACIO },
      ],
    },
    {
      slug: 'gorra', nombre: 'Gorra', descripcion: null, marca: null,
      categorias: [['Accesorios']], visible: false, atributos: [], primeraFila: 4,
      variantes: [
        { fila: 4, idProducto: 'GORRA-1', valores: [], precioCentavos: 800000,
          precioPromocionalCentavos: 700000, stock: 3, ...VACIO },
      ],
    },
  ]);
});

test('reconoce encabezados sin tildes ni mayúsculas, y columnas en otro orden', () => {
  const { productos, errores } = interpretarHoja([
    ['precio', 'NOMBRE', 'categoria', 'sku'], // "sku" es el nombre de antes del ID: se sigue entendiendo
    [1000, 'Taza', 'Cocina > Tazas, Ofertas', 'TAZA-1'],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(productos[0].variantes[0].precioCentavos, 100000);
  assert.deepEqual(productos[0].categorias, [['Cocina', 'Tazas'], ['Ofertas']]);
});

test('alcanza con ID, Nombre y Stock para cargar stock', () => {
  const { productos, errores } = interpretarHoja([
    ['ID', 'Nombre', 'Stock'],
    ['TAZA-1', 'Taza', 7],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(productos[0].variantes[0].stock, 7);
  assert.equal(productos[0].variantes[0].precioCentavos, null);
  assert.equal(productos[0].descripcion, null);
  assert.equal(productos[0].categorias, null);
  assert.equal(productos[0].visible, null);
});

test('avisa qué columna obligatoria falta', () => {
  const { productos, errores } = interpretarHoja([['ID', 'Precio'], ['A', 100]]);
  assert.deepEqual(productos, []);
  assert.equal(errores.length, 1);
  assert.equal(errores[0].fila, 1);
  assert.match(errores[0].mensaje, /Nombre/);
});

test('la columna ID también se reconoce como SKU o código (planillas de antes)', () => {
  for (const encabezado of ['SKU', 'Código', 'ID producto']) {
    const { productos, errores, sinId } = interpretarHoja([[encabezado, 'Nombre'], ['A-1', 'Taza']]);
    assert.deepEqual(errores, []);
    assert.deepEqual(sinId, []);
    assert.equal(productos[0].variantes[0].idProducto, 'A-1');
  }
});

test('sin la columna ID no es un error: se arman los IDs y se avisa para ofrecerlos', () => {
  const { productos, errores, sinId, faltaColumnaId } = interpretarHoja([
    ['Nombre', 'Precio', 'Atributo 1', 'Valor 1'],
    ['Remera Lisa', 100, 'Talle', 'S'],
    ['Remera Lisa', 100, null, 'M'],
    ['Taza', 50, null, null],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(faltaColumnaId, true);
  assert.deepEqual(sinId, [2, 3, 4]);
  assert.deepEqual(productos.flatMap((p) => p.variantes.map((v) => [v.idProducto, v.idGenerado])), [
    ['REMERA-LISA-S', true],
    ['REMERA-LISA-M', true],
    ['TAZA', true],
  ]);
});

test('una fila con el ID vacío recibe un ID armado y las demás conservan el suyo', () => {
  const { productos, errores, sinId, faltaColumnaId } = interpretarHoja([
    ['ID', 'Nombre', 'Precio'],
    ['MATE-1', 'Mate', 100],
    [null, 'Bombilla', 50],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(faltaColumnaId, false);
  assert.deepEqual(sinId, [3]);
  assert.deepEqual(productos.map((p) => [p.variantes[0].idProducto, p.variantes[0].idGenerado]), [['MATE-1', undefined], ['BOMBILLA', true]]);
});

test('un ID armado no choca con el ID que otra fila ya trae', () => {
  const { productos, errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio'],
    ['BOMBILLA', 'Mate', 100],
    [null, 'Bombilla', 50],
  ]);
  assert.deepEqual(errores, []);
  assert.deepEqual(productos.map((p) => p.variantes[0].idProducto), ['BOMBILLA', 'BOMBILLA-2']);
});

test('el mismo ID del mismo producto y con los mismos valores es una sola variante: se suma el stock', () => {
  const { productos, errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Stock', 'Atributo 1', 'Valor 1'],
    ['REM-S', 'Remera', 100, 4, 'Talle', 'S'],
    ['REM-S', 'Remera', null, 6, null, 'S'],
    ['REM-M', 'Remera', 100, 1, null, 'M'],
  ]);
  assert.deepEqual(errores, []);
  assert.deepEqual(productos[0].variantes.map((v) => [v.idProducto, v.stock]), [['REM-S', 10], ['REM-M', 1]]);
  assert.deepEqual(productos[0].repetidas.map((v) => v.fila), [3]);
});

test('las filas sin ID del mismo producto y con los mismos valores también se juntan', () => {
  const { productos, errores } = interpretarHoja([
    ['Nombre', 'Precio', 'Stock'],
    ['Taza', 100, 2],
    ['taza', 100, 3],
  ]);
  assert.deepEqual(errores, []);
  assert.deepEqual(productos[0].variantes.map((v) => [v.idProducto, v.stock]), [['TAZA', 5]]);
});

test('un ID repetido para otro producto o con otros valores es un error', () => {
  const { errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Atributo 1', 'Valor 1'],
    ['X', 'Remera', 100, 'Talle', 'S'],
    ['X', 'Remera', 100, null, 'M'],
    ['X', 'Gorra', 100, null, null],
  ]);
  assert.equal(errores.length, 2);
  assert.match(errores[0].mensaje, /"X" está repetido en la fila 2 con otros valores/);
  assert.match(errores[1].mensaje, /"X" está repetido: ya es de "Remera"/);
});

test('saltea filas vacías sin marcar error', () => {
  const { productos, errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio'],
    [null, null, null],
    ['TAZA-1', 'Taza', 100],
    ['', '  ', null],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(productos.length, 1);
});

test('informa cada error con el número de fila del Excel', () => {
  const { errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Precio promocional', 'Stock'],
    [null, 'Taza', 100, null, 1], // fila 2: sin ID (no es error: se arma uno)
    ['B', null, 100, null, 1], // fila 3: sin nombre
    ['C', 'Plato', 'caro', null, 1], // fila 4: precio inválido
    ['D', 'Vaso', 100, 150, 1], // fila 5: promo mayor al precio
    ['E', 'Jarra', 100, null, -2], // fila 6: stock negativo
    ['C', 'Bowl', 100, null, 1], // fila 7: ID repetido de la fila 4, pero de otro producto
    ['F', 'Fuente', 0, null, 1], // fila 8: precio cero
  ]);
  const porFila = Object.fromEntries(errores.map((e) => [e.fila, e.mensaje]));
  assert.deepEqual(Object.keys(porFila).map(Number), [3, 4, 5, 6, 7, 8]);
  assert.match(porFila[3], /nombre/i);
  assert.match(porFila[4], /precio inválido/i);
  assert.match(porFila[5], /promocional/i);
  assert.match(porFila[6], /entero/i);
  assert.match(porFila[7], /repetido.*fila 4/);
  assert.equal(porFila[2], undefined);
  assert.match(porFila[8], /mayor a 0/);
});

test('valida que las variantes de un producto sean consistentes', () => {
  const { errores } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Atributo 1', 'Valor 1', 'Atributo 2', 'Valor 2'],
    ['A1', 'Buzo', 100, 'Talle', 'S', null, null],
    ['A2', 'Buzo', 100, null, null, null, null], // fila 3: falta Valor 1
    ['A3', 'Buzo', 100, null, 'M', null, 'Rojo'], // fila 4: valor 2 sin atributo 2
    ['A4', 'Buzo', 100, null, 'S', null, null], // fila 5: repite la combinación de la fila 2
    ['A5', 'Buzo', 100, 'Color', 'L', null, null], // fila 6: atributo 1 distinto
    // filas 7 y 8: mismo producto en varias filas sin atributos (se informa en la primera)
    ['B1', 'Media', 100, null, null, null, null],
    ['B2', 'Media', 100, null, null, null, null],
  ]);
  const porFila = Object.fromEntries(errores.map((e) => [e.fila, e.mensaje]));
  assert.deepEqual(Object.keys(porFila).map(Number), [3, 4, 5, 6, 7]);
  assert.match(porFila[3], /Valor 1/);
  assert.match(porFila[4], /Atributo 2/);
  assert.match(porFila[5], /combinación.*fila 2/);
  assert.match(porFila[6], /Atributo 1/);
  assert.match(porFila[7], /varias filas/);
});

test('lee img y link-img (también por sus alias) y dice en qué columna está img', () => {
  const { productos, errores, columnaImg } = interpretarHoja([
    ['ID', 'Nombre', 'Precio', 'Foto', 'Link imagen'],
    ['A', 'Uno', 100, null, ' https://ejemplo.com/a.jpg '],
    ['B', 'Dos', 100, 'texto', null],
  ]);
  assert.deepEqual(errores, []);
  assert.equal(columnaImg, 3);
  assert.deepEqual(productos.map((p) => [p.variantes[0].link, p.variantes[0].textoImg]), [
    ['https://ejemplo.com/a.jpg', null],
    [null, 'texto'],
  ]);
  assert.equal(interpretarHoja([['ID', 'Nombre'], ['A', 'Uno']]).columnaImg, null);
  assert.equal(interpretarHoja([['Nombre'], ['Uno']]).columnaImg, null);
});
