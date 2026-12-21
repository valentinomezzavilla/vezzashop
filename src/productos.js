// Productos desde el panel: listado con búsqueda y filtros, alta y edición de a uno, fotos.
// La carga masiva por Excel está en importacion/; las dos usan las mismas tablas y reglas.
import { enTransaccion } from './db.js';
import { slugificar } from './util/slug.js';
import { ErrorDeValor, parsearPrecio, parsearEntero } from './importacion/valores.js';

export const MAX_ATRIBUTOS = 3;
export const MAX_FOTOS = 10;

// "Pocas unidades": alguna variante con 1 a 3 en stock (es lo mismo que avisa el Inicio del panel).
export const POCAS_UNIDADES = 3;

export const FILTROS = {
  todos: { titulo: 'Todos', sql: '' },
  visibles: { titulo: 'Visibles', sql: 'AND p.visible = 1' },
  ocultos: { titulo: 'Ocultos', sql: 'AND p.visible = 0' },
  destacados: { titulo: 'Destacados', sql: 'AND p.destacado = 1' },
  'con-stock': { titulo: 'Con stock', sql: 'AND exists (SELECT 1 FROM variantes s WHERE s.producto_id = p.id AND s.stock > 0)' },
  'pocas-unidades': { titulo: 'Pocas unidades', sql: `AND exists (SELECT 1 FROM variantes s WHERE s.producto_id = p.id AND s.stock BETWEEN 1 AND ${POCAS_UNIDADES})` },
  'sin-stock': { titulo: 'Sin stock', sql: 'AND NOT exists (SELECT 1 FROM variantes s WHERE s.producto_id = p.id AND s.stock > 0)' },
  'en-oferta': { titulo: 'En oferta', sql: 'AND exists (SELECT 1 FROM variantes s WHERE s.producto_id = p.id AND s.precio_promocional_centavos IS NOT NULL)' },
  'sin-foto': { titulo: 'Sin foto', sql: 'AND NOT exists (SELECT 1 FROM producto_fotos f WHERE f.producto_id = p.id)' },
};
export const esFiltro = (valor) => typeof valor === 'string' && Object.hasOwn(FILTROS, valor);

// Cómo se ordena el listado del panel. El SQL sale de acá, nunca de lo que manda el navegador.
// El precio es el de lista de la variante más barata (o más cara) de cada producto, el mismo que muestra la tabla.
export const ORDENES_ADMIN = {
  nombre: { titulo: 'Nombre (A-Z)', sql: 'lower(p.nombre), p.id' },
  'nombre-desc': { titulo: 'Nombre (Z-A)', sql: 'lower(p.nombre) DESC, p.id DESC' },
  'precio-menor': { titulo: 'Precio: menor a mayor', sql: '"precioMinimo" NULLS LAST, lower(p.nombre), p.id' },
  'precio-mayor': { titulo: 'Precio: mayor a menor', sql: '"precioMaximo" DESC NULLS LAST, lower(p.nombre), p.id' },
  'stock-menor': { titulo: 'Stock: menos unidades primero', sql: 'stock, lower(p.nombre), p.id' },
  'stock-mayor': { titulo: 'Stock: más unidades primero', sql: 'stock DESC, lower(p.nombre), p.id' },
  nuevos: { titulo: 'Más nuevos primero', sql: 'p.id DESC' },
  viejos: { titulo: 'Más viejos primero', sql: 'p.id' },
};
export const esOrdenAdmin = (valor) => typeof valor === 'string' && Object.hasOwn(ORDENES_ADMIN, valor);

// De la URL (?categoria=12 o ?categoria=sin) a lo que entiende el listado: un id, 'sin' (sin categoría) o null (todas).
export function categoriaDeFiltro(valor) {
  if (valor === 'sin') return 'sin';
  return /^\d{1,9}$/.test(String(valor ?? '')) ? Number(valor) : null;
}

// "50%_off" -> "50\%\_off" para buscarlo literal con LIKE ... ESCAPE '\'.
const escaparLike = (texto) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);

const PRIMERA_FOTO = '(SELECT archivo FROM producto_fotos f WHERE f.producto_id = p.id ORDER BY f.orden, f.id LIMIT 1)';

// categoria: el id de una categoría (incluye sus subcategorías), 'sin' (productos sin categoría) o null (todas).
export function listarProductosAdmin(db, tiendaId, { busqueda = '', filtro = 'todos', orden = 'nombre', categoria = null } = {}) {
  const texto = busqueda.trim();
  const parametros = [tiendaId];
  let condicionBusqueda = '';
  if (texto) {
    // ILIKE: sin importar mayúsculas (el LIKE de Postgres sí las distingue).
    condicionBusqueda = `AND (p.nombre ILIKE ? ESCAPE '\\' OR p.marca ILIKE ? ESCAPE '\\'
      OR exists (SELECT 1 FROM variantes b WHERE b.producto_id = p.id AND b.id_producto ILIKE ? ESCAPE '\\'))`;
    const patron = `%${escaparLike(texto)}%`;
    parametros.push(patron, patron, patron);
  }
  let condicionCategoria = '';
  if (categoria === 'sin') {
    condicionCategoria = 'AND NOT exists (SELECT 1 FROM producto_categorias pc WHERE pc.producto_id = p.id)';
  } else if (Number.isInteger(categoria)) {
    condicionCategoria = `AND p.id IN (
      WITH RECURSIVE arbol(id) AS (SELECT CAST(? AS INTEGER) UNION ALL SELECT c.id FROM categorias c JOIN arbol a ON c.padre_id = a.id)
      SELECT producto_id FROM producto_categorias WHERE categoria_id IN (SELECT id FROM arbol))`;
    parametros.push(categoria);
  }
  return db
    .prepare(
      `SELECT p.id, p.slug, p.nombre, p.marca, p.visible, p.destacado, ${PRIMERA_FOTO} AS foto,
              count(v.id) AS variantes, coalesce(sum(v.stock), 0) AS stock,
              coalesce(sum(CASE WHEN v.stock = 0 THEN 1 ELSE 0 END), 0) AS "variantesSinStock",
              min(v.precio_centavos) AS "precioMinimo", max(v.precio_centavos) AS "precioMaximo"
       FROM productos p LEFT JOIN variantes v ON v.producto_id = p.id
       WHERE p.tienda_id = ? ${(esFiltro(filtro) ? FILTROS[filtro] : FILTROS.todos).sql} ${condicionBusqueda} ${condicionCategoria}
       GROUP BY p.id
       ORDER BY ${ORDENES_ADMIN[esOrdenAdmin(orden) ? orden : 'nombre'].sql}`,
    )
    .all(...parametros);
}

export async function contarPorFiltro(db, tiendaId) {
  const cuentas = {};
  for (const [clave, filtro] of Object.entries(FILTROS)) {
    cuentas[clave] = (await db.prepare(`SELECT count(*) AS n FROM productos p WHERE p.tienda_id = ? ${filtro.sql}`).get(tiendaId)).n;
  }
  return cuentas;
}

// Cuántos productos están visibles en la tienda y no tienen stock en ninguna variante (los que "Ocultar sin stock" saca de la vidriera).
export async function contarSinStockVisibles(db, tiendaId) {
  return (
    await db
      .prepare(
        `SELECT count(*) AS n FROM productos p
         WHERE p.tienda_id = ? AND p.visible = 1 ${FILTROS['sin-stock'].sql}`,
      )
      .get(tiendaId)
  ).n;
}

// 1250000 -> "12.500"; 1250050 -> "12.500,50". Es lo que acepta parsearPrecio de vuelta.
export function precioParaEditar(centavos) {
  if (centavos === null || centavos === undefined) return '';
  const decimales = centavos % 100 === 0 ? 0 : 2;
  return new Intl.NumberFormat('es-AR', { minimumFractionDigits: decimales, maximumFractionDigits: 2 }).format(centavos / 100);
}

export async function leerProducto(db, tiendaId, id) {
  const p = await db
    .prepare(
      `SELECT id, slug, nombre, descripcion, marca, visible, destacado, avisar_pocas AS "avisarPocas", atributo1, atributo2, atributo3
       FROM productos WHERE id = ? AND tienda_id = ?`,
    )
    .get(id, tiendaId);
  if (!p) return null;
  const atributos = [p.atributo1, p.atributo2, p.atributo3].filter((a) => a !== null);
  return {
    id: p.id,
    slug: p.slug,
    nombre: p.nombre,
    descripcion: p.descripcion,
    marca: p.marca,
    visible: Boolean(p.visible),
    destacado: Boolean(p.destacado),
    avisarPocas: Boolean(p.avisarPocas),
    atributos,
    variantes: (await db
      .prepare(
        `SELECT id, id_producto AS "idProducto", valor1, valor2, valor3, precio_centavos AS precio, precio_promocional_centavos AS "precioPromocional", stock
         FROM variantes WHERE producto_id = ? ORDER BY id`,
      )
      .all(p.id))
      .map((v) => ({
        id: v.id,
        idProducto: v.idProducto,
        valores: [v.valor1, v.valor2, v.valor3].slice(0, atributos.length),
        precio: v.precio,
        precioPromocional: v.precioPromocional,
        stock: v.stock,
      })),
    categoriaIds: (await db
      .prepare('SELECT categoria_id AS id FROM producto_categorias WHERE producto_id = ?')
      .all(p.id))
      .map((f) => f.id),
  };
}

// Lo que se muestra en el formulario: lo guardado, o lo que se mandó si hubo errores.
export function formularioDesdeProducto(producto) {
  return {
    nombre: producto?.nombre ?? '',
    descripcion: producto?.descripcion ?? '',
    marca: producto?.marca ?? '',
    visible: producto?.visible ?? true,
    destacado: producto?.destacado ?? false,
    avisarPocas: producto?.avisarPocas ?? true,
    atributos: producto?.atributos ?? [],
    categoriaIds: producto?.categoriaIds ?? [],
    variantes: (producto?.variantes ?? [{ id: null, idProducto: '', valores: [], precio: null, precioPromocional: null, stock: 0 }]).map(
      (v) => ({
        id: v.id ?? '',
        idProducto: v.idProducto,
        valores: v.valores,
        precio: precioParaEditar(v.precio),
        precioPromocional: precioParaEditar(v.precioPromocional),
        stock: String(v.stock ?? 0),
      }),
    ),
  };
}

const lista = (valor) => (valor === undefined ? [] : Array.isArray(valor) ? valor : [valor]);
const texto = (valor) => String(valor ?? '').trim();

// Interpreta y valida el formulario de un producto.
// Devuelve { datos, formulario, errores }: datos listos para guardar (si no hay errores), el formulario
// tal como vino (para volver a mostrarlo) y errores = { campo: mensaje, filas: { indice: [mensajes] } }.
export async function validarProducto(db, tiendaId, productoId, campos) {
  const errores = { filas: {} };
  const errorFila = (i, mensaje) => (errores.filas[i] ??= []).push(mensaje);

  const nombre = texto(campos.nombre);
  const slug = slugificar(nombre);
  if (!nombre) errores.nombre = 'Escribí el nombre del producto';
  else if (nombre.length > 150) errores.nombre = 'Máximo 150 caracteres';
  else if (!slug) errores.nombre = 'El nombre tiene que tener al menos una letra o número';
  else {
    const otro = await db.prepare('SELECT id FROM productos WHERE tienda_id = ? AND slug = ? AND id IS DISTINCT FROM ?').get(tiendaId, slug, productoId);
    if (otro) errores.nombre = 'Ya tenés otro producto con este nombre';
  }

  const descripcion = texto(campos.descripcion);
  if (descripcion.length > 5000) errores.descripcion = 'Máximo 5000 caracteres';
  const marca = texto(campos.marca);
  if (marca.length > 100) errores.marca = 'Máximo 100 caracteres';

  const atributosCrudos = Array.from({ length: MAX_ATRIBUTOS }, (_, n) => texto(campos[`atributo${n + 1}`]));
  const ultimo = atributosCrudos.findLastIndex((a) => a !== '');
  const atributos = atributosCrudos.slice(0, ultimo + 1);
  if (atributos.includes('')) errores.atributos = 'Completá las variantes en orden: primero la 1, después la 2';
  else if (new Set(atributos.map((a) => a.toLowerCase())).size !== atributos.length) {
    errores.atributos = 'Dos tipos de variante tienen el mismo nombre';
  } else if (atributos.some((a) => a.length > 40)) errores.atributos = 'Máximo 40 caracteres por nombre';

  // Las filas del formulario vienen como listas paralelas: idProducto[0], precio[0], ...
  const columnas = {
    id: lista(campos.varianteId),
    idProducto: lista(campos.idProducto),
    precio: lista(campos.precio),
    precioPromocional: lista(campos.precioPromocional),
    stock: lista(campos.stock),
    valores: Array.from({ length: MAX_ATRIBUTOS }, (_, n) => lista(campos[`valor${n + 1}`])),
  };
  const filasFormulario = columnas.idProducto.map((_, i) => ({
    id: texto(columnas.id[i]),
    idProducto: texto(columnas.idProducto[i]),
    valores: atributos.map((_, n) => texto(columnas.valores[n][i])),
    precio: texto(columnas.precio[i]),
    precioPromocional: texto(columnas.precioPromocional[i]),
    stock: texto(columnas.stock[i]),
  }));
  const vacia = (f) => !f.idProducto && !f.precio && !f.precioPromocional && (!f.stock || f.stock === '0') && f.valores.every((v) => !v);

  const idsPropios = new Set(
    productoId === null ? [] : (await db.prepare('SELECT id FROM variantes WHERE producto_id = ?').all(productoId)).map((f) => f.id),
  );
  const buscarId = db.prepare('SELECT producto_id AS "productoId" FROM variantes WHERE tienda_id = ? AND id_producto = ?');
  const ids = new Map();
  const combinaciones = new Map();
  const variantes = [];

  for (const [i, fila] of filasFormulario.entries()) {
    if (vacia(fila)) continue;
    const variante = { id: null, idProducto: fila.idProducto, valores: fila.valores, precio: null, precioPromocional: null, stock: 0 };

    if (fila.id) {
      const id = Number(fila.id);
      if (!idsPropios.has(id)) {
        errorFila(i, 'Esta variante no es de este producto. Recargá la página');
        continue;
      }
      variante.id = id;
    }

    if (!fila.idProducto) errorFila(i, 'Falta el ID');
    else if (fila.idProducto.length > 64) errorFila(i, 'El ID puede tener hasta 64 caracteres');
    else if (ids.has(fila.idProducto.toLowerCase())) errorFila(i, `El ID "${fila.idProducto}" está repetido`);
    else {
      ids.set(fila.idProducto.toLowerCase(), i);
      const duenio = await buscarId.get(tiendaId, fila.idProducto);
      if (duenio && duenio.productoId !== productoId) errorFila(i, `El ID "${fila.idProducto}" ya lo usa otro producto`);
    }

    try {
      variante.precio = parsearPrecio(fila.precio);
      if (variante.precio === null) errorFila(i, 'Falta el precio');
      else if (variante.precio === 0) errorFila(i, 'El precio tiene que ser mayor a 0');
    } catch (error) {
      if (!(error instanceof ErrorDeValor)) throw error;
      errorFila(i, error.message);
    }
    try {
      variante.precioPromocional = parsearPrecio(fila.precioPromocional);
      if (variante.precioPromocional !== null && variante.precio !== null && variante.precioPromocional >= variante.precio) {
        errorFila(i, 'El precio de oferta tiene que ser menor que el precio');
      }
      if (variante.precioPromocional === 0) errorFila(i, 'El precio de oferta tiene que ser mayor a 0');
    } catch (error) {
      if (!(error instanceof ErrorDeValor)) throw error;
      errorFila(i, `Oferta: ${error.message}`);
    }
    try {
      variante.stock = parsearEntero(fila.stock) ?? 0;
    } catch (error) {
      if (!(error instanceof ErrorDeValor)) throw error;
      errorFila(i, `Stock: ${error.message}`);
    }

    atributos.forEach((atributo, n) => {
      if (!fila.valores[n]) errorFila(i, `Falta ${atributo.toLowerCase()}`);
      else if (fila.valores[n].length > 60) errorFila(i, `${atributo}: máximo 60 caracteres`);
    });
    if (atributos.length && fila.valores.every(Boolean)) {
      const clave = fila.valores.map((v) => v.toLowerCase()).join('\u0000');
      if (combinaciones.has(clave)) errorFila(i, `${fila.valores.join(' / ')} está repetida`);
      else combinaciones.set(clave, i);
    }
    variantes.push(variante);
  }

  if (variantes.length === 0) errores.variantes = 'Cargá al menos una variante con su ID y su precio';
  else if (atributos.length === 0 && variantes.length > 1) {
    errores.variantes = 'Para tener varias variantes, poné qué cambia entre ellas (por ejemplo Talle o Color)';
  }

  const categoriasValidas = new Set((await db.prepare('SELECT id FROM categorias WHERE tienda_id = ?').all(tiendaId)).map((c) => c.id));
  const categoriaIds = [...new Set(lista(campos.categorias).map(Number))].filter((id) => categoriasValidas.has(id));

  const formulario = {
    nombre,
    descripcion,
    marca,
    visible: Boolean(campos.visible),
    destacado: Boolean(campos.destacado),
    // El formulario manda siempre este campo (un 0 de respaldo y, tildado, un 1); quien no lo manda deja el aviso como está de fábrica: activado.
    avisarPocas: campos.avisarPocas === undefined ? true : [].concat(campos.avisarPocas).includes('1'),
    atributos,
    categoriaIds,
    variantes: filasFormulario.length ? filasFormulario : formularioDesdeProducto(null).variantes,
  };
  if (Object.keys(errores.filas).length === 0) delete errores.filas;
  return {
    datos: { slug, nombre, descripcion, marca, visible: formulario.visible, destacado: formulario.destacado, avisarPocas: formulario.avisarPocas, atributos, categoriaIds, variantes },
    formulario,
    errores,
  };
}

const atributosSQL = (atributos) => Array.from({ length: MAX_ATRIBUTOS }, (_, n) => atributos[n] ?? null);

// Guarda un producto ya validado. Devuelve su id.
export function guardarProducto(db, tiendaId, productoId, datos) {
  return enTransaccion(db, async (tx) => {
    const columnas = [datos.slug, datos.nombre, datos.descripcion, datos.marca, ...atributosSQL(datos.atributos), Number(datos.visible), Number(datos.destacado), Number(datos.avisarPocas)];
    let id = productoId;
    if (id === null) {
      const { rows } = await tx
        .prepare(
          `INSERT INTO productos (slug, nombre, descripcion, marca, atributo1, atributo2, atributo3, visible, destacado, avisar_pocas, tienda_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
        )
        .run(...columnas, tiendaId);
      id = rows[0].id;
    } else {
      await tx.prepare(
        `UPDATE productos SET slug = ?, nombre = ?, descripcion = ?, marca = ?, atributo1 = ?, atributo2 = ?, atributo3 = ?,
         visible = ?, destacado = ?, avisar_pocas = ?, actualizado_en = ahora() WHERE id = ? AND tienda_id = ?`,
      ).run(...columnas, id, tiendaId);
    }

    const conservadas = new Set(datos.variantes.filter((v) => v.id !== null).map((v) => v.id));
    for (const { id: varianteId } of await tx.prepare('SELECT id FROM variantes WHERE producto_id = ?').all(id)) {
      if (!conservadas.has(varianteId)) await tx.prepare('DELETE FROM variantes WHERE id = ?').run(varianteId);
    }
    // Primero un ID provisorio en las que se actualizan, por si dos variantes intercambian sus ID.
    const provisorio = tx.prepare("UPDATE variantes SET id_producto = '~' || id WHERE id = ?");
    for (const varianteId of conservadas) await provisorio.run(varianteId);

    const actualizar = tx.prepare(
      `UPDATE variantes SET id_producto = ?, valor1 = ?, valor2 = ?, valor3 = ?, precio_centavos = ?, precio_promocional_centavos = ?,
       stock = ?, actualizado_en = ahora() WHERE id = ?`,
    );
    const insertar = tx.prepare(
      `INSERT INTO variantes (tienda_id, producto_id, id_producto, valor1, valor2, valor3, precio_centavos, precio_promocional_centavos, stock)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const v of datos.variantes) {
      const valores = [...atributosSQL(v.valores)];
      if (v.id === null) await insertar.run(tiendaId, id, v.idProducto, ...valores, v.precio, v.precioPromocional, v.stock);
      else await actualizar.run(v.idProducto, ...valores, v.precio, v.precioPromocional, v.stock, v.id);
    }

    await tx.prepare('DELETE FROM producto_categorias WHERE producto_id = ?').run(id);
    const asignar = tx.prepare('INSERT INTO producto_categorias (producto_id, categoria_id) VALUES (?, ?)');
    for (const categoriaId of datos.categoriaIds) await asignar.run(id, categoriaId);
    return id;
  });
}

// Borra el producto con sus variantes y fotos. Devuelve los archivos de las fotos para borrarlos, o null si no es de la tienda.
export function borrarProducto(db, tiendaId, id) {
  return enTransaccion(db, async (tx) => {
    const producto = await tx.prepare('SELECT id FROM productos WHERE id = ? AND tienda_id = ?').get(id, tiendaId);
    if (!producto) return null;
    const fotos = (await tx.prepare('SELECT archivo FROM producto_fotos WHERE producto_id = ?').all(id)).map((f) => f.archivo);
    await tx.prepare('DELETE FROM productos WHERE id = ?').run(id);
    return fotos;
  });
}

// ids que llegan de un formulario (uno, varios o ninguno): enteros positivos, sin repetir, hasta 5000.
// (El límite de campos por formulario está en app.js.)
export function idsDeFormulario(valor) {
  const lista = Array.isArray(valor) ? valor : valor === undefined || valor === null ? [] : [valor];
  const ids = new Set();
  for (const v of lista) {
    const n = Number(v);
    if (Number.isSafeInteger(n) && n > 0) ids.add(n);
    if (ids.size >= 5000) break;
  }
  return [...ids];
}

// Los productos de la tienda entre esos ids, para mostrarlos antes de borrarlos. Los de otra tienda no aparecen.
export async function productosParaBorrar(db, tiendaId, ids) {
  if (ids.length === 0) return [];
  return db
    .prepare(
      `SELECT p.id, p.nombre, ${PRIMERA_FOTO} AS foto,
              (SELECT count(*) FROM variantes v WHERE v.producto_id = p.id) AS variantes
       FROM productos p WHERE p.tienda_id = ? AND p.id = ANY(?)
       ORDER BY lower(p.nombre), p.id`,
    )
    .all(tiendaId, ids);
}

// Borra juntos los productos de la tienda entre esos ids (con sus variantes y fotos, por ON DELETE CASCADE).
// Devuelve cuántos se borraron y los archivos de sus fotos, para borrarlos del disco.
export function borrarProductos(db, tiendaId, ids) {
  if (ids.length === 0) return Promise.resolve({ borrados: 0, fotos: [] });
  return enTransaccion(db, async (tx) => {
    const fotos = (await tx.prepare('SELECT archivo FROM producto_fotos WHERE tienda_id = ? AND producto_id = ANY(?)').all(tiendaId, ids))
      .map((f) => f.archivo);
    const { rows } = await tx.prepare('DELETE FROM productos WHERE tienda_id = ? AND id = ANY(?) RETURNING id').run(tiendaId, ids);
    return { borrados: rows.length, fotos };
  });
}

// Cambia visible o destacado. Devuelve false si el producto no es de la tienda.
export async function cambiarMarca(db, tiendaId, id, campo, valor) {
  if (campo !== 'visible' && campo !== 'destacado') throw new Error(`Campo inválido: ${campo}`);
  return (await db.prepare(`UPDATE productos SET ${campo} = ? WHERE id = ? AND tienda_id = ?`).run(Number(valor), id, tiendaId)).changes > 0;
}

// Cambia visible, destacado o avisar_pocas (el aviso de "¡Últimas unidades!") de varios productos a la vez. Devuelve cuántos cambió (los que ya estaban así o no son de la tienda no cuentan).
export async function cambiarMarcaVarios(db, tiendaId, ids, campo, valor) {
  if (campo !== 'visible' && campo !== 'destacado' && campo !== 'avisar_pocas') throw new Error(`Campo inválido: ${campo}`);
  if (ids.length === 0) return 0;
  const { rows } = await db
    .prepare(`UPDATE productos SET ${campo} = ? WHERE tienda_id = ? AND id = ANY(?) AND ${campo} <> ? RETURNING id`)
    .run(Number(valor), tiendaId, ids, Number(valor));
  return rows.length;
}

// Pone en oferta todas las variantes de los productos con un porcentaje (1 a 99) sobre el precio normal, redondeado a pesos enteros.
// Siempre parte del precio normal: aplicar otra vez reemplaza la oferta anterior, no la suma. Las variantes donde el redondeo no baja el precio quedan como estaban.
// Devuelve cuántas variantes quedaron en oferta.
export async function aplicarDescuento(db, tiendaId, ids, porcentaje) {
  if (ids.length === 0) return 0;
  const { rows } = await db
    .prepare(
      `UPDATE variantes SET precio_promocional_centavos = round(precio_centavos * (100 - ?::int) / 10000.0) * 100, actualizado_en = ahora()
       WHERE tienda_id = ? AND producto_id = ANY(?)
         AND round(precio_centavos * (100 - ?::int) / 10000.0) * 100 BETWEEN 1 AND precio_centavos - 1
       RETURNING id`,
    )
    .run(porcentaje, tiendaId, ids, porcentaje);
  return rows.length;
}

// Saca la oferta de todas las variantes de los productos. Devuelve cuántas variantes tenían.
export async function quitarOfertas(db, tiendaId, ids) {
  if (ids.length === 0) return 0;
  const { rows } = await db
    .prepare(
      `UPDATE variantes SET precio_promocional_centavos = NULL, actualizado_en = ahora()
       WHERE tienda_id = ? AND producto_id = ANY(?) AND precio_promocional_centavos IS NOT NULL RETURNING id`,
    )
    .run(tiendaId, ids);
  return rows.length;
}

// Oculta de la tienda todos los productos visibles que no tienen stock en ninguna variante. Devuelve cuántos ocultó.
export async function ocultarSinStock(db, tiendaId) {
  const { rows } = await db
    .prepare(
      `UPDATE productos SET visible = 0
       WHERE tienda_id = ? AND visible = 1
         AND NOT exists (SELECT 1 FROM variantes v WHERE v.producto_id = productos.id AND v.stock > 0)
       RETURNING id`,
    )
    .run(tiendaId);
  return rows.length;
}

export function listarFotos(db, tiendaId, productoId) {
  return db
    .prepare('SELECT id, archivo, valor FROM producto_fotos WHERE producto_id = ? AND tienda_id = ? ORDER BY orden, id')
    .all(productoId, tiendaId);
}

// Las opciones de cada atributo de un producto, en el orden en que aparecen en sus variantes: [{ atributo: 'Color', valores: ['Negro', 'Blanco'] }, ...].
export const opcionesDeProducto = (atributos, variantes) =>
  atributos.map((atributo, n) => ({ atributo, valores: [...new Set(variantes.map((v) => v.valores[n]).filter(Boolean))] }));

// A qué opción pertenece una foto: el valor guardado si todavía existe en las variantes; si no (por ejemplo, se le cambió el nombre a la opción), es una foto general.
export const valorDeFoto = (valor, opciones) => (valor && opciones.some((o) => o.valores.includes(valor)) ? valor : null);

// Asigna una foto a una opción de las variantes (o la vuelve general con null). Devuelve false si la foto no es de este producto.
export async function asignarValorFoto(db, tiendaId, productoId, fotoId, valor) {
  const { rows } = await db
    .prepare('UPDATE producto_fotos SET valor = ? WHERE id = ? AND producto_id = ? AND tienda_id = ? RETURNING id')
    .run(valor, fotoId, productoId, tiendaId);
  return rows.length > 0;
}

export async function agregarFoto(db, tiendaId, productoId, archivo, huella = null) {
  await db.prepare(
    `INSERT INTO producto_fotos (tienda_id, producto_id, archivo, huella, orden)
     VALUES (?, ?, ?, ?, (SELECT coalesce(max(orden), 0) + 1 FROM producto_fotos WHERE producto_id = ?))`,
  ).run(tiendaId, productoId, archivo, huella, productoId);
}

// Mueve una foto un lugar (-1 antes, +1 después) o al principio ('principal').
export function moverFoto(db, tiendaId, productoId, fotoId, movimiento) {
  return enTransaccion(db, async (tx) => {
    const fotos = await listarFotos(tx, tiendaId, productoId);
    const i = fotos.findIndex((f) => f.id === fotoId);
    if (i === -1) return;
    if (movimiento === 'principal') fotos.unshift(...fotos.splice(i, 1));
    else {
      const j = i + movimiento;
      if (j < 0 || j >= fotos.length) return;
      [fotos[i], fotos[j]] = [fotos[j], fotos[i]];
    }
    const actualizar = tx.prepare('UPDATE producto_fotos SET orden = ? WHERE id = ?');
    for (const [n, foto] of fotos.entries()) await actualizar.run(n + 1, foto.id);
  });
}

// Devuelve el archivo de la foto borrada, o null si no es de este producto.
export async function borrarFoto(db, tiendaId, productoId, fotoId) {
  return (
    (await db
      .prepare('DELETE FROM producto_fotos WHERE id = ? AND producto_id = ? AND tienda_id = ? RETURNING archivo')
      .get(fotoId, productoId, tiendaId))?.archivo ?? null
  );
}
