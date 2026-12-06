// Cruza los productos interpretados del Excel con lo que ya hay en la base.
// Reglas:
//  - Un producto se reconoce por su nombre (slug) y una variante por su ID, dentro de la tienda. Nunca se crea dos veces el mismo producto ni el mismo ID.
//  - Si el ID ya existe, el stock del Excel se SUMA al que hay (no lo reemplaza).
//  - Una celda vacía no cambia lo que ya estaba cargado.
//  - Las filas sin ID (ver interpretar.js) reutilizan el ID de la variante que ya existe con esos valores; si no existe, quedan con el ID generado.
//  - Lo que no está en el Excel no se toca.
//  - Si hay un solo error, no se guarda nada.
//  - Las fotos se reconocen por su huella: una foto que el producto ya tiene no se vuelve a agregar.

import { enTransaccion } from '../db.js';
import { slugificar } from '../util/slug.js';
import { MAX_FOTOS, agregarFoto } from '../productos.js';
import { MAX_ID_PRODUCTO } from '../util/id-producto.js';

export class ErrorDeImportacion extends Error {
  constructor(errores) {
    super(`La importación tiene ${errores.length} error(es)`);
    this.errores = errores;
  }
}

const describir = (atributos) => (atributos.length ? `(${atributos.join(', ')})` : '(ninguno)');
const mismosAtributos = (a, b) => a.length === b.length && a.every((x, i) => x.toLowerCase() === b[i].toLowerCase());
const columnasAtributos = (lista) => [lista[0] ?? null, lista[1] ?? null, lista[2] ?? null];
const aEnteroSQL = (booleano) => (booleano === null ? null : Number(booleano));

// Identifica una foto nueva de un producto en el mapa de archivos ya guardados que recibe aplicarImportacion.
export const claveFoto = (slug, huella) => `${slug}\u0000${huella}`;

// limites (opcional): { maxProductos, maxFotos } del plan de la tienda. Sin ellos valen los máximos de siempre.
async function analizar(db, tiendaId, productos, limites = {}) {
  const maxFotos = Math.min(MAX_FOTOS, limites.maxFotos ?? MAX_FOTOS);
  const topeProductos = limites.maxProductos ?? null;
  const yaCargados = topeProductos === null ? 0 : Number((await db.prepare('SELECT count(*) AS n FROM productos WHERE tienda_id = ?').get(tiendaId)).n);
  let avisoTope = false;
  const buscarProducto = db.prepare(
    'SELECT id, nombre, atributo1, atributo2, atributo3 FROM productos WHERE tienda_id = ? AND slug = ?',
  );
  const contarVariantes = db.prepare('SELECT count(*) AS n FROM variantes WHERE producto_id = ?');
  const huellasDeProducto = db.prepare('SELECT huella FROM producto_fotos WHERE producto_id = ?');
  const buscarVariante = db.prepare(
    `SELECT v.id, p.slug, p.nombre FROM variantes v JOIN productos p ON p.id = v.producto_id
     WHERE v.tienda_id = ? AND v.id_producto = ?`,
  );
  const variantesDeProducto = db.prepare(
    'SELECT id, id_producto AS "idProducto", valor1, valor2, valor3 FROM variantes WHERE producto_id = ? ORDER BY id',
  );
  const idsDelArchivo = new Set(productos.flatMap((p) => p.variantes.filter((v) => !v.idGenerado).map((v) => v.idProducto.toLowerCase())));

  // Los IDs ya tomados: los del archivo y los que se fueron armando. Se le suma -2, -3... a un ID armado que chocaría con otro.
  const armados = new Set();
  const idDisponible = async (base) => {
    let candidato = base;
    for (let n = 2; ; n++) {
      const clave = candidato.toLowerCase();
      if (!armados.has(clave) && !idsDelArchivo.has(clave) && !(await buscarVariante.get(tiendaId, candidato))) break;
      const sufijo = `-${n}`;
      candidato = `${base.slice(0, MAX_ID_PRODUCTO - sufijo.length)}${sufijo}`;
    }
    armados.add(candidato.toLowerCase());
    return candidato;
  };

  const errores = [];
  const resumen = { productosNuevos: 0, productosActualizados: 0, variantesNuevas: 0, variantesActualizadas: 0, fotosNuevas: 0, stockSumado: 0 };
  const idsGenerados = []; // los IDs que se armaron por filas sin ID, para mostrarlos antes de confirmar
  const plan = [];
  const fotosAGuardar = [];

  for (const producto of productos) {
    const existente = await buscarProducto.get(tiendaId, producto.slug);
    const atributosExistentes = existente
      ? [existente.atributo1, existente.atributo2, existente.atributo3].filter((a) => a !== null)
      : [];

    if (
      existente &&
      producto.atributos.length > 0 &&
      (await contarVariantes.get(existente.id)).n > 0 &&
      !mismosAtributos(atributosExistentes, producto.atributos)
    ) {
      errores.push({
        fila: producto.primeraFila,
        mensaje:
          `"${existente.nombre}" ya tiene los atributos ${describir(atributosExistentes)} ` +
          `y en el Excel figuran ${describir(producto.atributos)}`,
      });
    }
    if (existente) resumen.productosActualizados++;
    else resumen.productosNuevos++;
    // Una sola vez, en el primer producto que se pasa del tope del plan.
    if (!existente && !avisoTope && topeProductos !== null && yaCargados + resumen.productosNuevos > topeProductos) {
      avisoTope = true;
      errores.push({
        fila: producto.primeraFila,
        mensaje: `Tu plan permite hasta ${topeProductos} productos y ya tenés ${yaCargados}: no se pueden crear más. Sacá los productos nuevos de la planilla o ampliá tu plan`,
      });
    }

    const variantes = [];
    const delProducto = existente ? await variantesDeProducto.all(existente.id) : [];
    for (const variante of producto.variantes) {
      let varianteExistente;
      if (variante.idGenerado) {
        // Sin ID en el Excel: si la variante ya existe (mismos valores), se usa su ID; si no, se arma uno que no choque con ninguno.
        const valores = columnasAtributos(variante.valores).map((v) => v?.toLowerCase() ?? null);
        const igual = delProducto.find((d) => [d.valor1, d.valor2, d.valor3].every((x, i) => (x?.toLowerCase() ?? null) === valores[i]));
        if (igual) {
          variante.idProducto = igual.idProducto;
          varianteExistente = { id: igual.id, slug: producto.slug, nombre: existente.nombre };
        } else {
          variante.idProducto = await idDisponible(variante.idProducto);
        }
      } else {
        varianteExistente = await buscarVariante.get(tiendaId, variante.idProducto);
      }
      if (varianteExistente && varianteExistente.slug !== producto.slug) {
        errores.push({
          fila: variante.fila,
          mensaje: `El ID "${variante.idProducto}" ya es de otro producto: "${varianteExistente.nombre}"`,
        });
        continue;
      }
      if (varianteExistente) {
        resumen.variantesActualizadas++;
        resumen.stockSumado += variante.stock ?? 0;
      } else {
        resumen.variantesNuevas++;
        if (variante.precioCentavos === null) {
          errores.push({ fila: variante.fila, mensaje: 'Falta el precio (es obligatorio para variantes nuevas)' });
        }
        if (producto.atributos.length === 0 && atributosExistentes.length > 0) {
          errores.push({
            fila: variante.fila,
            mensaje: `Para agregar una variante a "${existente.nombre}" completá sus atributos ${describir(atributosExistentes)} y los valores`,
          });
        }
        // Una variante con los mismos valores que otra del producto, pero con otro ID, sería la misma duplicada.
        const valores = columnasAtributos(variante.valores).map((v) => v?.toLowerCase() ?? null);
        const duplicada = variante.valores.length > 0 && delProducto.find((d) => [d.valor1, d.valor2, d.valor3].every((x, i) => (x?.toLowerCase() ?? null) === valores[i]));
        if (duplicada) {
          errores.push({
            fila: variante.fila,
            mensaje: `"${existente.nombre}" ya tiene la variante ${variante.valores.join(' / ')} con el ID "${duplicada.idProducto}". Usá ese ID para sumarle stock`,
          });
        }
      }
      if (variante.idGenerado) {
        idsGenerados.push({ fila: variante.fila, producto: producto.nombre, valores: variante.valores, idProducto: variante.idProducto, existente: Boolean(varianteExistente) });
      }
      variantes.push({ ...variante, id: varianteExistente?.id ?? null });
    }

    const huellasExistentes = existente ? (await huellasDeProducto.all(existente.id)).map((f) => f.huella) : [];
    const conocidas = new Set(huellasExistentes);
    const fotosNuevas = (producto.fotos ?? []).filter((foto) => !conocidas.has(foto.huella));
    const totalFotos = huellasExistentes.length + fotosNuevas.length;
    if (fotosNuevas.length > 0 && totalFotos > maxFotos) {
      errores.push({
        fila: producto.primeraFila,
        mensaje: `"${existente?.nombre ?? producto.nombre}" quedaría con ${totalFotos} fotos y el máximo es ${maxFotos}`,
      });
    }
    resumen.fotosNuevas += fotosNuevas.length;
    for (const { huella, contenido } of fotosNuevas) fotosAGuardar.push({ slug: producto.slug, huella, contenido });

    plan.push({ ...producto, id: existente?.id ?? null, variantes, fotosNuevas });
  }

  errores.sort((a, b) => a.fila - b.fila);
  return { resumen, errores, plan, fotosAGuardar, idsGenerados };
}

// fotosAGuardar: las fotos que hay que escribir antes de aplicarImportacion (una por producto y huella).
// idsGenerados: los IDs que se armaron para filas sin ID, [{ fila, producto, valores, idProducto, existente }], para ofrecérselos a la persona.
export async function previsualizar(db, tiendaId, productos, limites = {}) {
  const { resumen, errores, fotosAGuardar, idsGenerados } = await analizar(db, tiendaId, productos, limites);
  return { resumen, errores, fotosAGuardar, idsGenerados };
}

async function obtenerCategoria(db, tiendaId, ruta) {
  const buscar = db.prepare('SELECT id FROM categorias WHERE tienda_id = ? AND coalesce(padre_id, 0) = ? AND slug = ?');
  const crear = db.prepare('INSERT INTO categorias (tienda_id, padre_id, nombre, slug) VALUES (?, ?, ?, ?) RETURNING id');
  let padreId = null;
  for (const nombre of ruta) {
    const slug = slugificar(nombre);
    const existente = await buscar.get(tiendaId, padreId ?? 0, slug);
    padreId = existente ? existente.id : (await crear.run(tiendaId, padreId, nombre, slug)).rows[0].id;
  }
  return padreId;
}

// archivos: claveFoto(slug, huella) -> nombre del archivo ya guardado. Las fotos nuevas sin archivo no se agregan.
export function aplicarImportacion(db, tiendaId, productos, archivos = new Map(), limites = {}) {
  return enTransaccion(db, async (tx) => {
    const { resumen, errores, plan } = await analizar(tx, tiendaId, productos, limites);
    if (errores.length > 0) throw new ErrorDeImportacion(errores);

    const insertarProducto = tx.prepare(
      `INSERT INTO productos (tienda_id, slug, nombre, descripcion, marca, atributo1, atributo2, atributo3, visible)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    );
    const actualizarProducto = tx.prepare(
      `UPDATE productos SET descripcion = coalesce(?, descripcion), marca = coalesce(?, marca),
       visible = coalesce(?, visible), actualizado_en = ahora() WHERE id = ?`,
    );
    const actualizarAtributos = tx.prepare(
      'UPDATE productos SET atributo1 = ?, atributo2 = ?, atributo3 = ? WHERE id = ?',
    );
    const borrarCategorias = tx.prepare('DELETE FROM producto_categorias WHERE producto_id = ?');
    const asignarCategoria = tx.prepare(
      'INSERT INTO producto_categorias (producto_id, categoria_id) VALUES (?, ?) ON CONFLICT DO NOTHING',
    );
    const insertarVariante = tx.prepare(
      `INSERT INTO variantes (tienda_id, producto_id, id_producto, valor1, valor2, valor3, precio_centavos,
       precio_promocional_centavos, stock, peso_kg, alto_cm, ancho_cm, profundidad_cm)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const actualizarVariante = tx.prepare(
      `UPDATE variantes SET precio_centavos = coalesce(?, precio_centavos),
       precio_promocional_centavos = coalesce(?, precio_promocional_centavos), stock = stock + coalesce(?, 0),
       peso_kg = coalesce(?, peso_kg), alto_cm = coalesce(?, alto_cm), ancho_cm = coalesce(?, ancho_cm),
       profundidad_cm = coalesce(?, profundidad_cm), actualizado_en = ahora() WHERE id = ?`,
    );
    const actualizarValores = tx.prepare('UPDATE variantes SET valor1 = ?, valor2 = ?, valor3 = ? WHERE id = ?');
    let fotosAgregadas = 0;

    for (const producto of plan) {
      let productoId = producto.id;
      if (productoId === null) {
        const { rows } = await insertarProducto.run(
          tiendaId,
          producto.slug,
          producto.nombre,
          producto.descripcion ?? '',
          producto.marca ?? '',
          ...columnasAtributos(producto.atributos),
          aEnteroSQL(producto.visible) ?? 1,
        );
        productoId = rows[0].id;
      } else {
        await actualizarProducto.run(producto.descripcion, producto.marca, aEnteroSQL(producto.visible), productoId);
        if (producto.atributos.length > 0) await actualizarAtributos.run(...columnasAtributos(producto.atributos), productoId);
      }

      if (producto.categorias !== null) {
        await borrarCategorias.run(productoId);
        for (const ruta of producto.categorias) await asignarCategoria.run(productoId, await obtenerCategoria(tx, tiendaId, ruta));
      }

      for (const v of producto.variantes) {
        const medidas = [v.pesoKg, v.altoCm, v.anchoCm, v.profundidadCm];
        if (v.id === null) {
          await insertarVariante.run(
            tiendaId,
            productoId,
            v.idProducto,
            ...columnasAtributos(v.valores),
            v.precioCentavos,
            v.precioPromocionalCentavos,
            v.stock ?? 0,
            ...medidas,
          );
        } else {
          await actualizarVariante.run(v.precioCentavos, v.precioPromocionalCentavos, v.stock, ...medidas, v.id);
          if (v.valores.length > 0) await actualizarValores.run(...columnasAtributos(v.valores), v.id);
        }
      }

      for (const { huella } of producto.fotosNuevas) {
        const archivo = archivos.get(claveFoto(producto.slug, huella));
        if (!archivo) continue;
        await agregarFoto(tx, tiendaId, productoId, archivo, huella);
        fotosAgregadas++;
      }
    }
    return { ...resumen, fotosNuevas: fotosAgregadas };
  });
}
