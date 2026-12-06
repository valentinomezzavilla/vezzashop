// El ID de una variante: el código con el que se reconoce en la tienda, en los pedidos y al subir el Excel.
// generarIdProducto arma uno legible a partir del nombre y de los valores de la variante:
// ("Remera Lisa", ["S", "Negro"]) -> "REMERA-LISA-S-NEGRO". Nunca pasa de 64 caracteres (el máximo de un ID).
export const MAX_ID_PRODUCTO = 64;

export function generarIdProducto(nombre, valores = []) {
  return [String(nombre ?? '').slice(0, 20), ...valores]
    .join('-')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_ID_PRODUCTO)
    .replace(/-+$/g, '');
}

// Si `base` ya está tomado, le suma -2, -3... hasta encontrar uno libre (sin pasarse de 64 caracteres).
export function idLibre(base, tomado) {
  let candidato = base || 'PRODUCTO';
  for (let n = 2; tomado(candidato); n++) {
    const sufijo = `-${n}`;
    candidato = `${(base || 'PRODUCTO').slice(0, MAX_ID_PRODUCTO - sufijo.length)}${sufijo}`;
  }
  return candidato;
}
