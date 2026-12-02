// Un solo diseño a la vez. La tienda se ve con uno de tres diseños, y solo con ese:
//  - manual: el de la sección Diseño del panel (cada opción elegida a mano, con la portada de siempre).
//  - dinamico: el del editor Diseñar (la portada armada con bloques y el resto de la página desde ahí). Función "Portada personalizable" del plan.
//  - maqueta: el de una maqueta web, dibujada en la tienda igual que en la vista previa (ver tema-maqueta.js). Función "Kit de marca y maqueta web".
// Mientras uno está en uso, los otros dos quedan desactivados: sus pantallas lo dicen y no dejan cambiar el diseño (el panel y el servidor), y la
// vidriera no toma nada de ellos.
//
// Cómo se guarda: los ajustes de diseño de ajustes_tienda (CLAVES_DE_DISENO) son los del diseño manual o el dinámico, el que esté en uso. El otro
// queda guardado aparte (disenos_guardados) y, al volver a él, vuelve tal cual estaba. La primera vez que se usa uno, arranca como copia de lo que
// hay (el manual, con la portada de siempre). El de la maqueta no toca esos ajustes: la vidriera los reemplaza al dibujar (ver tema-maqueta.js), así
// que al dejar la maqueta vuelve el diseño de antes.
// Lo que no es diseño es de la tienda y vale para los tres: el logo, los banners, "Sobre la tienda", el contacto y las redes, el orden del catálogo,
// los productos sin stock y las categorías del menú.
import { enTransaccion } from './db.js';
import { AJUSTES_POR_DEFECTO, actualizarAjustes, leerAjustes } from './diseno.js';
import { AJUSTES_AVANZADOS_POR_DEFECTO } from './diseno-por-plan.js';
import { imagenesDeBloques, leerBloques } from './portada.js';

// `funcion`: la función del plan que lo habilita (el manual lo tienen todos). `ruta` y `pantalla`: dónde se arma, en el panel.
export const MODOS = {
  manual: { titulo: 'Diseño manual', ruta: '/admin/diseno', pantalla: 'Diseño', funcion: null },
  dinamico: { titulo: 'Diseño dinámico', ruta: '/admin/disenar', pantalla: 'Diseñar tu portada', funcion: 'portada' },
  maqueta: { titulo: 'Diseño de maqueta', ruta: '/admin/marca/maqueta', pantalla: 'Maqueta web', funcion: 'kit_de_marca' },
};
export const esModo = (valor) => typeof valor === 'string' && Object.hasOwn(MODOS, valor);
export const modoDe = (ajustes) => (esModo(ajustes?.disenoActivo) ? ajustes.disenoActivo : 'manual');
// ¿El plan deja usar este diseño?
export const modoPermitido = (modo, funciones) => esModo(modo) && (MODOS[modo].funcion === null || funciones.includes(MODOS[modo].funcion));

// Los ajustes que son "diseño": los que cambian con el diseño en uso. Todo lo demás de ajustes_tienda es de la tienda.
export const CLAVES_DE_DISENO = [
  'colorPrincipal',
  'franjaTexto',
  'colorFranja',
  'franjaEnlace',
  'fuente',
  'esquinas',
  'tarjetas',
  'tituloDestacados',
  'tituloCatalogo',
  'categoriasPortada',
  'menuEstilo',
  'logoTamano',
  ...Object.keys(AJUSTES_AVANZADOS_POR_DEFECTO),
];
const DE_DISENO = new Set(CLAVES_DE_DISENO);
export const esDeDiseno = (clave) => DE_DISENO.has(clave);
export const soloDiseno = (ajustes) => Object.fromEntries(CLAVES_DE_DISENO.map((clave) => [clave, ajustes[clave] ?? AJUSTES_POR_DEFECTO[clave]]));
// Los ajustes de diseño tal como son en una tienda recién creada.
export const disenoPorDefecto = () => soloDiseno(AJUSTES_POR_DEFECTO);

// Lo que necesitan las pantallas del panel para el aviso del diseño en uso (parciales/diseno-activo.ejs): cuál se usa, cuáles deja el plan y la
// maqueta a la que se puede volver ({ maquetaId, usadaEn } o null).
export async function estadoDelDiseno(db, tiendaId, { ajustes, funciones }) {
  const maqueta = await db.prepare('SELECT maqueta_id AS "maquetaId", usada_en AS "usadaEn" FROM diseno_maqueta WHERE tienda_id = ?').get(tiendaId);
  return {
    activo: modoDe(ajustes),
    modos: MODOS,
    permitido: Object.fromEntries(Object.keys(MODOS).map((modo) => [modo, modoPermitido(modo, funciones)])),
    maqueta: maqueta ?? null,
  };
}

// Un diseño guardado (JSON), con solo las claves de diseño y del mismo tipo que su valor por defecto: lo que falte o no sirva, por defecto.
function leerGuardado(texto) {
  let crudo;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return null;
  }
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) return null;
  const porDefecto = disenoPorDefecto();
  return Object.fromEntries(CLAVES_DE_DISENO.map((clave) => [clave, typeof crudo[clave] === typeof porDefecto[clave] ? crudo[clave] : porDefecto[clave]]));
}

// Las imágenes que usan los diseños guardados (las de los bloques de la portada de Diseñar): no se pueden borrar mientras se pueda volver a ellos.
export async function imagenesDeDisenosGuardados(db, tiendaId) {
  const filas = await db.prepare('SELECT ajustes FROM disenos_guardados WHERE tienda_id = ?').all(tiendaId);
  return new Set(filas.flatMap((fila) => [...imagenesDeBloques(leerBloques(leerGuardado(fila.ajustes)?.portadaBloques ?? '') ?? [])]));
}

// Pasa la tienda a usar `modo`. Para la maqueta, `maqueta` es { id, datos } (datos ya armados por tema-maqueta.js, con sus imágenes ya copiadas): sin
// él, vuelve a la que ya usó. Todo junto y con la tienda bloqueada. Devuelve { cambio, desde, maquetaAnterior } (los datos de la maqueta que se
// reemplazó, para borrar sus imágenes) o { error: 'sin-maqueta' } si no hay una maqueta a la que volver.
export async function activarDiseno(db, tiendaId, modo, { maqueta = null } = {}) {
  if (!esModo(modo)) throw new Error(`Diseño desconocido: ${modo}`);
  return enTransaccion(db, async (tx) => {
    await tx.prepare('SELECT id FROM tiendas WHERE id = ? FOR UPDATE').get(tiendaId);
    const ajustes = await leerAjustes(tx, tiendaId);
    const desde = modoDe(ajustes);
    let maquetaAnterior = null;
    if (modo === 'maqueta') {
      const fila = await tx.prepare('SELECT datos FROM diseno_maqueta WHERE tienda_id = ?').get(tiendaId);
      if (maqueta) {
        maquetaAnterior = fila?.datos ?? null;
        await tx
          .prepare(
            `INSERT INTO diseno_maqueta (tienda_id, maqueta_id, datos, usada_en) VALUES (?, ?, ?, ahora())
             ON CONFLICT (tienda_id) DO UPDATE SET maqueta_id = excluded.maqueta_id, datos = excluded.datos, usada_en = excluded.usada_en`,
          )
          .run(tiendaId, maqueta.id, JSON.stringify(maqueta.datos));
      } else if (!fila) {
        return { error: 'sin-maqueta' };
      }
    }
    if (desde === modo) return { cambio: Boolean(maqueta), desde, maquetaAnterior };

    // Lo que se deja (el manual o el dinámico) queda guardado tal cual. Con la maqueta en uso, ya está guardado: los ajustes no cambiaron.
    if (desde !== 'maqueta') {
      await tx
        .prepare(
          `INSERT INTO disenos_guardados (tienda_id, modo, ajustes, guardado_en) VALUES (?, ?, ?, ahora())
           ON CONFLICT (tienda_id, modo) DO UPDATE SET ajustes = excluded.ajustes, guardado_en = excluded.guardado_en`,
        )
        .run(tiendaId, desde, JSON.stringify(soloDiseno(ajustes)));
    }
    if (modo === 'maqueta') {
      await actualizarAjustes(tx, tiendaId, { disenoActivo: 'maqueta' });
    } else {
      const fila = await tx.prepare('SELECT ajustes FROM disenos_guardados WHERE tienda_id = ? AND modo = ?').get(tiendaId, modo);
      // La primera vez, una copia de lo que hay; el manual, con la portada de siempre (los bloques son de Diseñar).
      const diseno = (fila && leerGuardado(fila.ajustes)) ?? { ...soloDiseno(ajustes), ...(modo === 'manual' && { portadaBloques: '' }) };
      await tx.prepare('DELETE FROM disenos_guardados WHERE tienda_id = ? AND modo = ?').run(tiendaId, modo);
      await actualizarAjustes(tx, tiendaId, { ...diseno, disenoActivo: modo });
    }
    return { cambio: true, desde, maquetaAnterior };
  });
}
