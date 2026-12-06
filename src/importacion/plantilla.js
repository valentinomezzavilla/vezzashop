import writeExcelFile from 'write-excel-file/node';
import { COLUMNAS } from './interpretar.js';

const INSTRUCCIONES = [
  'Cómo completar la planilla de productos',
  '',
  'Cada fila es un producto, o una variante de un producto (por ejemplo, un talle o un color).',
  'Las filas con el mismo Nombre se juntan en un solo producto: cada una es una variante.',
  'Las columnas amarillas (ID y Nombre) son obligatorias. Las demás podés dejarlas vacías.',
  '',
  'ID: código único de cada variante (por ejemplo REM-NEGRA-M). Es lo que usamos para reconocer la variante: si el ID ya existe en tu tienda, NO se crea otro producto, se le SUMA el stock.',
  '   Si subís la planilla sin la columna ID, o con IDs vacíos, te ofrecemos generarlos antes de confirmar (por ejemplo REMERA-LISA-S-NEGRO).',
  'Precio: sin el signo $. Sirve 12500, 12.500 o 12.500,50. Es obligatorio para productos nuevos.',
  'Precio promocional: precio de oferta, menor al precio. Opcional.',
  'Stock: número entero. En un producto nuevo es el stock inicial (vacío = 0). Si el ID ya existe, es la cantidad que ingresó y se SUMA al stock actual.',
  'Atributo 1, 2 y 3 / Valor 1, 2 y 3: para las variantes. Ejemplo: Atributo 1 = Talle, Valor 1 = M.',
  '   Los nombres de los atributos alcanza con escribirlos en la primera fila de cada producto.',
  'Categorías: usá > para subcategorías y coma para poner varias. Ejemplo: Ropa > Remeras, Ofertas',
  'Visible: Sí o No. Si lo dejás vacío, el producto se muestra en la tienda.',
  'Peso y medidas: en kilos y centímetros. Los vas a necesitar para calcular envíos.',
  'img: pegá la foto adentro de la celda. En Excel: Insertar > Imágenes > Colocar en celda. También sirve pegarla encima de la celda.',
  'link-img: el link de la foto (JPG, PNG o WEBP). Sirven los links de Google Drive compartidos con "Cualquier persona con el enlace" y los de Dropbox.',
  '   Si completás las dos, se usa la foto de img. Si una está vacía, se usa la otra.',
  '   Las fotos de todas las filas de un producto se suman a ese producto. La de la primera fila es la principal.',
  '   Cada producto puede tener hasta 10 fotos de hasta 5 MB. Si volvés a subir la planilla, las fotos no se duplican.',
  '',
  'Si volvés a subir la planilla:',
  ' - Los productos que ya existen se actualizan (se reconocen por ID y por nombre): no se crean de nuevo.',
  ' - El stock de un ID que ya existe se suma al actual. Cuidado: si subís dos veces el mismo archivo, el stock se suma dos veces.',
  ' - Si un ID aparece en varias filas del mismo producto y con los mismos valores, se juntan en una sola variante y se suma su stock.',
  ' - Las celdas vacías no borran nada de lo que ya estaba cargado.',
  ' - Los productos que no estén en la planilla quedan como están.',
  ' - Para cargar solo stock alcanza con las columnas ID, Nombre y Stock.',
  '',
  'Ejemplo (fila por fila):',
  'REM-NEG-S | Remera Lisa | Algodón peinado | Ropa > Remeras | 12500 | 15 | Talle | S | Color | Negro',
  'REM-NEG-M | Remera Lisa |                 |                | 12500 | 8  |       | M |       | Negro',
  'TAZA-01   | Taza Cerámica |               | Cocina         | 4500  | 30 |       |   |       |',
];

const ANCHOS = { descripcion: 40, img: 24, linkImg: 40 };

export function generarPlantilla() {
  const encabezados = COLUMNAS.map((columna) => ({
    value: columna.titulo,
    fontWeight: 'bold',
    backgroundColor: columna.obligatoria ? '#FFE699' : '#DDEBF7',
  }));
  return writeExcelFile([
    {
      sheet: 'Productos',
      data: [encabezados],
      columns: COLUMNAS.map((columna) => ({ width: ANCHOS[columna.clave] ?? 18 })),
      stickyRowsCount: 1,
    },
    {
      sheet: 'Instrucciones',
      data: INSTRUCCIONES.map((linea, i) => [i === 0 ? { value: linea, fontWeight: 'bold' } : linea]),
      columns: [{ width: 120 }],
    },
  ]).toBuffer();
}
