// La portada de la tienda (la página de inicio) como una lista de bloques: el cliente los ordena, los agrega y los completa desde Diseñar
// (/admin/disenar) y la vidriera los dibuja en ese orden (rutas/tienda.js y vistas/tienda/portada-*.ejs).
//
//  - Cada bloque es { id, tipo, props }. Los tipos (BLOQUES) son un catálogo cerrado, y las props de cada uno se limpian y se recortan con las
//    reglas de sus campos: lo que llega del navegador nunca se imprime tal cual (las vistas lo escapan, los links se validan, las imágenes son
//    archivos propios de la tienda, los videos son de YouTube o Vimeo y se guardan como su link de siempre).
//  - Lo que no se mueve de lugar no es un bloque: la cabecera va siempre arriba y el pie siempre abajo (son del diseño de la tienda y no se guardan
//    acá). El catálogo sí es un bloque, siempre uno y uno solo: se puede poner antes o después de los demás.
//  - Un tipo puede pedir un lugar fijo (`posicion: 'arriba' | 'abajo'`): la lista siempre lo deja primero o último, pase lo que pase.
//  - Casi todos los bloques comparten tres grupos de ajustes: sus colores (fondo, degradé, texto y ancho), su diseño (el aire, la forma del borde de
//    abajo y cómo aparece al bajar por la página) y cuándo y dónde se ven (solo en la computadora o en el celular, desde y hasta una fecha, u ocultos).
//    Un bloque oculto, programado para más adelante o vencido queda guardado pero la vidriera no lo dibuja (bloqueVisible).
//  - Sin nada guardado la portada es la de siempre (banners, destacados y el catálogo). Las tiendas que habían ordenado sus secciones con el ajuste
//    viejo (portada_secciones) siguen viéndose igual: ese orden se lee como bloques hasta que guarden la portada por primera vez.
//  - Como el resto del diseño por plan, se aplica al leer: si el plan no incluye "Diseño dinámico", se ve la de siempre (diseno-por-plan.js).
import { validarEnlace } from './diseno.js';
import { COLORES, CONTRASTE_MINIMO, contraste, textoLegibleSobre, variablesDerivadas } from './diseno-por-plan.js';

export const MAX_BLOQUES = 30;

const ID = /^[a-z0-9_-]{1,20}$/;
// Los archivos que guarda imagenes.js: "<uuid>.webp".
const ARCHIVO_DE_IMAGEN = /^[\w-]{1,80}\.webp$/;
// Una fecha y hora del selector del navegador (datetime-local), en la hora de la Argentina: "2026-12-24T20:00".
const FECHA = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
// Las tiendas venden en la Argentina: las fechas de los bloques (programar, cuenta regresiva) son de su hora, sin horario de verano.
export const ZONA_HORARIA = '-03:00';

// Los íconos que se pueden elegir para los puntos fuertes (los dibuja util/iconos.js).
export const ICONOS_DE_PUNTO = {
  check: 'Tilde',
  camion: 'Envío',
  tarjeta: 'Pago',
  refrescar: 'Cambios',
  escudo: 'Compra segura',
  chat: 'Atención',
  regalo: 'Regalo',
  estrella: 'Calidad',
  reloj: 'Rapidez',
  ubicacion: 'Local',
  corazon: 'Hecho con amor',
  hoja: 'Natural',
};

const OPCIONES = {
  alineacion: { izquierda: 'A la izquierda', centro: 'Centrado' },
  lado: { izquierda: 'Imagen a la izquierda', derecha: 'Imagen a la derecha' },
  ancho: { contenedor: 'Dentro de la página', completo: 'De punta a punta' },
  espaciado: { compacto: 'Poco', normal: 'Normal', amplio: 'Mucho' },
  forma: { recta: 'Recto', ola: 'Ola', curva: 'Curva', diagonal: 'Diagonal' },
  animacion: { ninguna: 'Ninguna', aparecer: 'Aparecer', subir: 'Subir', acercar: 'Acercar' },
  mostrarEn: { todos: 'Siempre', computadora: 'Solo computadora', celular: 'Solo celular' },
  productos: { grilla: 'En grilla', carrusel: 'Deslizable' },
};

// ---------- Los campos ----------
// tipo: 'texto' (una línea), 'parrafo', 'opciones', 'enlace', 'imagen', 'color', 'interruptor', 'fecha', 'categoria' (una de la tienda) o 'video'.
// grupo: dónde va en las propiedades ('contenido', 'estilo', 'diseno' o 'visibilidad'). ejemplo: lo que se ve en el campo vacío, como idea (nunca se publica).
// mostrarSi: { campo: valor } o { campo: true } (que tenga algo): solo se muestra así en el editor.

const campoTitulo = (etiqueta = 'Título', max = 80, ayuda = '', ejemplo = '') => ({ clave: 'titulo', tipo: 'texto', etiqueta, max, ayuda, ejemplo, defecto: '' });
const campoTexto = (max = 600, etiqueta = 'Texto', ejemplo = '') => ({ clave: 'texto', tipo: 'parrafo', etiqueta, max, ayuda: '', ejemplo, defecto: '' });
const campoAntetitulo = { clave: 'antetitulo', tipo: 'texto', etiqueta: 'Texto chico de arriba', max: 40, ayuda: 'Opcional. Una palabra o dos sobre el título.', ejemplo: 'Nueva temporada', defecto: '' };
const campoBoton = (n = '', etiqueta = 'botón') => [
  { clave: `boton${n}Texto`, tipo: 'texto', etiqueta: `Texto del ${etiqueta}`, max: 30, ayuda: 'Opcional. El botón aparece cuando están el texto y el link.', ejemplo: n ? 'Ver más' : 'Comprar ahora', defecto: '' },
  { clave: `boton${n}Enlace`, tipo: 'enlace', etiqueta: `A dónde lleva el ${etiqueta}`, max: 300, ayuda: 'Una página de tu tienda (por ejemplo /categoria/ofertas) o un link que empiece con https://', defecto: '' },
];
const opciones = (clave, etiqueta, defecto, catalogo = OPCIONES[clave], extra = {}) => ({ clave, tipo: 'opciones', etiqueta, opciones: catalogo, defecto, ...extra });
const campoImagen = (clave = 'imagen', etiqueta = 'Imagen', ayuda = 'JPG, PNG o WEBP de hasta 5 MB.') => ({ clave, tipo: 'imagen', etiqueta, ayuda, defecto: '' });
// Un color: vacío (el de siempre), #rrggbb y, si `marca`, la palabra "marca" (el color principal de la tienda, que sigue al que ella elija).
const campoColor = (clave, etiqueta, ayuda, { marca = false, mostrarSi = null } = {}) => ({ clave, tipo: 'color', etiqueta, ayuda, marca, grupo: 'estilo', defecto: '', ...(mostrarSi && { mostrarSi }) });

// Lo que se puede cambiar del aspecto de casi todos los bloques: el fondo (liso o en degradé), el color del texto y si el fondo llega de punta a punta.
const camposDeEstilo = [
  campoColor('colorFondo', 'Color de fondo', 'Opcional. Sin elegir, el bloque usa el fondo de tu página.', { marca: true }),
  campoColor('colorFondo2', 'Segundo color (degradé)', 'Opcional. El fondo pasa del primer color a este, en diagonal.', { marca: true, mostrarSi: { colorFondo: true } }),
  campoColor('colorTexto', 'Color del texto', 'Opcional. Sin elegir, se usa el que mejor se lee sobre el fondo.'),
  opciones('ancho', 'Ancho del fondo', 'contenedor', OPCIONES.ancho, { ayuda: 'Solo se nota si el bloque tiene color de fondo.', grupo: 'estilo' }),
];
// Su diseño: cuánto aire tiene arriba y abajo, la forma del borde de abajo (con fondo) y cómo aparece cuando se llega a él.
const camposDeDiseno = [
  opciones('espaciado', 'Aire arriba y abajo', 'normal', OPCIONES.espaciado, { grupo: 'diseno' }),
  opciones('forma', 'Borde de abajo', 'recta', OPCIONES.forma, { grupo: 'diseno', ayuda: 'Se nota cuando el bloque tiene color de fondo.' }),
  opciones('animacion', 'Al aparecer en pantalla', 'ninguna', OPCIONES.animacion, { grupo: 'diseno', ayuda: 'Un movimiento corto la primera vez que se ve. No se mueve para quien pidió menos movimiento en su dispositivo.' }),
];
// Cuándo y dónde se ve: en qué pantallas, desde y hasta qué fecha (para una promo), o guardado pero oculto.
const camposDeVisibilidad = [
  opciones('mostrarEn', 'Dónde se ve', 'todos', OPCIONES.mostrarEn, { grupo: 'visibilidad' }),
  { clave: 'desde', tipo: 'fecha', etiqueta: 'Mostrar desde', ayuda: 'Opcional. Hora de la Argentina.', grupo: 'visibilidad', defecto: '' },
  { clave: 'hasta', tipo: 'fecha', etiqueta: 'Mostrar hasta', ayuda: 'Opcional. Pasada esta fecha el bloque deja de verse solo (no se borra).', grupo: 'visibilidad', defecto: '' },
  { clave: 'oculto', tipo: 'interruptor', etiqueta: 'Ocultar este bloque', ayuda: 'Queda guardado en tu portada pero no se ve en la tienda.', grupo: 'visibilidad', defecto: false },
];
const todoElDiseno = [...camposDeEstilo, ...camposDeDiseno, ...camposDeVisibilidad];

// N campos numerados (punto 1, punto 2...) a partir de una función que arma los de cada uno.
const numerados = (cuantos, armar) => Array.from({ length: cuantos }, (_, i) => armar(i + 1)).flat();

// Las secciones de la lista de bloques del editor, en orden.
export const SECCIONES = {
  portada: 'Portada e imágenes',
  productos: 'Productos',
  textos: 'Textos',
  confianza: 'Confianza y contacto',
  promociones: 'Promociones',
  estructura: 'Estructura',
};

// El catálogo de bloques, en el orden en que se ofrecen. `maximo`: cuántos puede haber. `obligatorio`: tiene que estar siempre (se agrega solo).
// `posicion`: 'arriba' o 'abajo' si tiene que ir siempre primero o último; sin eso, va donde el cliente lo ponga. `icono` y `seccion`: cómo se muestra en la lista.
export const BLOQUES = {
  portada: {
    titulo: 'Portada con foto',
    ayuda: 'Una foto grande con un título y uno o dos botones. Lo primero que ve quien entra.',
    icono: 'pantalla',
    seccion: 'portada',
    maximo: 3,
    campos: [
      campoImagen('imagen', 'Foto', 'Una foto horizontal y grande (1600 px de ancho o más). Sin foto, se usa el color de fondo.'),
      opciones('disposicion', 'Cómo se arma', 'sobre', { sobre: 'Texto sobre la foto', dividido: 'Foto al costado' }),
      campoAntetitulo,
      campoTitulo('Título', 90, '', 'Todo lo que buscás, en un solo lugar'),
      campoTexto(300, 'Bajada', 'Envíos a todo el país y cambios sin vueltas.'),
      ...campoBoton(),
      ...campoBoton(2, 'segundo botón'),
      opciones('alineacion', 'Alineación del texto', 'centro'),
      opciones('alto', 'Alto', 'alto', { mediano: 'Mediano', alto: 'Alto', pantalla: 'Pantalla entera' }),
      opciones('velo', 'Capa sobre la foto', 'oscuro', { oscuro: 'Oscura', fuerte: 'Muy oscura', claro: 'Clara', marca: 'De tu marca' }, { ayuda: 'Para que el texto se lea sobre cualquier foto.', mostrarSi: { disposicion: 'sobre' } }),
      ...todoElDiseno,
    ],
  },
  banners: {
    titulo: 'Banners de bienvenida',
    ayuda: 'El carrusel con tus imágenes. Se cargan, se ordenan y se borran desde sus propiedades.',
    icono: 'imagen',
    seccion: 'portada',
    maximo: 1,
    campos: [...camposDeVisibilidad],
  },
  imagen_texto: {
    titulo: 'Imagen y texto',
    ayuda: 'Una imagen al lado de un título y un párrafo.',
    icono: 'imagen',
    seccion: 'portada',
    maximo: 8,
    campos: [
      campoImagen(),
      opciones('lado', 'Dónde va la imagen', 'izquierda'),
      opciones('proporcion', 'Forma de la imagen', 'horizontal', { horizontal: 'Horizontal', cuadrada: 'Cuadrada', vertical: 'Vertical' }),
      campoAntetitulo,
      campoTitulo('Título', 80, '', 'Nuestra historia'),
      campoTexto(600, 'Texto', 'Contá quiénes son, cómo trabajan o qué hace especial a este producto.'),
      ...campoBoton(),
      ...todoElDiseno,
    ],
  },
  galeria: {
    titulo: 'Galería de fotos',
    ayuda: 'Hasta 6 fotos en grilla, en mosaico o en una tira que se desliza.',
    icono: 'grilla',
    seccion: 'portada',
    maximo: 4,
    campos: [
      campoTitulo('Título', 60, 'Opcional.', 'En imágenes'),
      opciones('disposicion', 'Cómo se acomodan', 'mosaico', { grilla: 'Grilla', mosaico: 'Mosaico', tira: 'Tira' }),
      ...numerados(6, (n) => campoImagen(`imagen${n}`, `Foto ${n}`, n === 1 ? 'JPG, PNG o WEBP de hasta 5 MB. Se muestran las que cargues.' : '')),
      ...todoElDiseno,
    ],
  },
  video: {
    titulo: 'Video',
    ayuda: 'Un video de YouTube o de Vimeo. Carga recién cuando lo tocan, así la tienda sigue rápida.',
    icono: 'play',
    seccion: 'portada',
    maximo: 3,
    campos: [
      campoTitulo('Título', 80, 'Opcional.', 'Mirá cómo lo hacemos'),
      { clave: 'video', tipo: 'video', etiqueta: 'Link del video', max: 300, ayuda: 'El link de YouTube o de Vimeo, tal como lo copiás del navegador o de "Compartir".', ejemplo: 'https://www.youtube.com/watch?v=…', defecto: '' },
      campoTexto(300, 'Texto', ''),
      ...todoElDiseno,
    ],
  },
  destacados: {
    titulo: 'Productos destacados',
    ayuda: 'Los productos que marcaste como destacados.',
    icono: 'estrella',
    seccion: 'productos',
    maximo: 1,
    campos: [campoTitulo('Título', 60, 'Si lo dejás vacío se usa el que elegiste en Diseño.'), opciones('disposicion', 'Cómo se muestran', 'grilla', OPCIONES.productos), ...todoElDiseno],
  },
  ofertas: {
    titulo: 'Ofertas',
    ayuda: 'Los productos que tienen precio promocional.',
    icono: 'etiqueta',
    seccion: 'productos',
    maximo: 1,
    campos: [campoTitulo('Título', 60, 'Si lo dejás vacío dice "Ofertas".'), opciones('disposicion', 'Cómo se muestran', 'grilla', OPCIONES.productos), ...todoElDiseno],
  },
  coleccion: {
    titulo: 'Productos de una categoría',
    ayuda: 'Una vidriera con los productos de la categoría que elijas, o los más nuevos de toda la tienda.',
    icono: 'bolsa',
    seccion: 'productos',
    maximo: 8,
    campos: [
      campoTitulo('Título', 60, 'Si lo dejás vacío se usa el nombre de la categoría.', 'Lo más buscado'),
      { clave: 'categoria', tipo: 'categoria', etiqueta: 'Categoría', ayuda: 'Sin elegir, se muestran productos de toda la tienda.', defecto: '' },
      opciones('orden', 'Cuáles primero', 'nuevos', { nuevos: 'Más nuevos', nombre: 'Por nombre', 'precio-menor': 'Menor precio', 'precio-mayor': 'Mayor precio' }),
      opciones('cantidad', 'Cuántos', '4', { 4: '4', 8: '8', 12: '12' }),
      opciones('disposicion', 'Cómo se muestran', 'grilla', OPCIONES.productos),
      ...todoElDiseno,
    ],
  },
  categorias: {
    titulo: 'Categorías',
    ayuda: 'Tus categorías principales, con la foto de uno de sus productos o como botones.',
    icono: 'carpeta',
    seccion: 'productos',
    maximo: 2,
    campos: [
      campoTitulo('Título', 60, 'Opcional.', 'Comprá por categoría'),
      opciones('estilo', 'Cómo se ven', 'fotos', { fotos: 'Con fotos', botones: 'Botones' }),
      opciones('cantidad', 'Cuántas', '4', { 3: '3', 4: '4', 6: '6', 8: '8' }),
      ...todoElDiseno,
    ],
  },
  texto: {
    titulo: 'Texto',
    ayuda: 'Un título y un párrafo, con un botón si querés.',
    icono: 'lapiz',
    seccion: 'textos',
    maximo: 8,
    campos: [
      campoAntetitulo,
      campoTitulo('Título', 80, '', 'Hecho a mano, pensado para durar'),
      campoTexto(600, 'Texto', ''),
      opciones('alineacion', 'Alineación', 'izquierda'),
      opciones('tamano', 'Tamaño del título', 'normal', { normal: 'Normal', grande: 'Grande', enorme: 'Enorme' }),
      ...campoBoton(),
      ...todoElDiseno,
    ],
  },
  valores: {
    titulo: 'Puntos fuertes',
    ayuda: 'Hasta cuatro frases cortas con lo que te hace distinta: envíos, pagos, cambios, atención...',
    icono: 'check',
    seccion: 'textos',
    maximo: 4,
    campos: [
      campoTitulo('Título de la sección', 60, 'Opcional.'),
      opciones('estilo', 'Cómo se ven', 'iconos', { iconos: 'Con íconos', numeros: 'Pasos 1, 2, 3', tarjetas: 'En tarjetas' }),
      ...numerados(4, (n) => [
        opciones(`icono${n}`, `Punto ${n}: ícono`, 'check', ICONOS_DE_PUNTO, { vista: 'iconos', mostrarSi: { estilo: ['iconos', 'tarjetas'] } }),
        { clave: `titulo${n}`, tipo: 'texto', etiqueta: `Punto ${n}: título`, max: 40, ayuda: '', ejemplo: ['Envíos a todo el país', 'Pagá como quieras', 'Cambios sin vueltas', 'Te respondemos rápido'][n - 1], defecto: '' },
        { clave: `texto${n}`, tipo: 'texto', etiqueta: `Punto ${n}: texto`, max: 120, ayuda: '', defecto: '' },
      ]),
      ...todoElDiseno,
    ],
  },
  preguntas: {
    titulo: 'Preguntas frecuentes',
    ayuda: 'Hasta 6 preguntas con su respuesta, que se abren con un toque. También ayuda en Google.',
    icono: 'pregunta',
    seccion: 'textos',
    maximo: 2,
    campos: [
      campoTitulo('Título', 60, 'Opcional.', 'Preguntas frecuentes'),
      ...numerados(6, (n) => [
        { clave: `pregunta${n}`, tipo: 'texto', etiqueta: `Pregunta ${n}`, max: 140, ayuda: '', ejemplo: ['¿Hacen envíos a todo el país?', '¿Cómo puedo pagar?', '¿Puedo cambiar un producto?', '¿Cuánto tarda en llegar?', '¿Tienen local?', '¿Hacen factura?'][n - 1], defecto: '' },
        { clave: `respuesta${n}`, tipo: 'parrafo', etiqueta: `Respuesta ${n}`, max: 500, ayuda: '', defecto: '' },
      ]),
      ...todoElDiseno,
    ],
  },
  testimonios: {
    titulo: 'Opiniones de clientes',
    ayuda: 'Hasta tres opiniones reales de tus clientes, con su nombre.',
    icono: 'chat',
    seccion: 'confianza',
    maximo: 2,
    campos: [
      campoTitulo('Título', 60, 'Opcional.', 'Lo que dicen nuestros clientes'),
      { clave: 'estrellas', tipo: 'interruptor', etiqueta: 'Mostrar cinco estrellas', ayuda: 'Arriba de cada opinión.', defecto: true },
      ...numerados(3, (n) => [
        { clave: `texto${n}`, tipo: 'parrafo', etiqueta: `Opinión ${n}`, max: 280, ayuda: n === 1 ? 'Copiala tal cual te la mandaron.' : '', defecto: '' },
        { clave: `nombre${n}`, tipo: 'texto', etiqueta: `Opinión ${n}: nombre`, max: 40, ayuda: '', ejemplo: 'Carla, de Rosario', defecto: '' },
      ]),
      ...todoElDiseno,
    ],
  },
  numeros: {
    titulo: 'Números',
    ayuda: 'Hasta cuatro cifras que dan confianza: clientes, años, envíos... Se cuentan solas al aparecer.',
    icono: 'grafico',
    seccion: 'confianza',
    maximo: 2,
    campos: [
      campoTitulo('Título', 60, 'Opcional.'),
      ...numerados(4, (n) => [
        { clave: `numero${n}`, tipo: 'texto', etiqueta: `Cifra ${n}`, max: 12, ayuda: n === 1 ? 'Por ejemplo +5.000, 10 años o 98 %.' : '', ejemplo: ['+5.000', '10', '24 h', '98 %'][n - 1], defecto: '' },
        { clave: `etiqueta${n}`, tipo: 'texto', etiqueta: `Cifra ${n}: qué es`, max: 40, ayuda: '', ejemplo: ['clientes felices', 'años de experiencia', 'para despachar', 'nos recomiendan'][n - 1], defecto: '' },
      ]),
      ...todoElDiseno,
    ],
  },
  contacto: {
    titulo: 'Escribinos por WhatsApp',
    ayuda: 'Un llamado para que te escriban, con el botón de WhatsApp de tu tienda (el número se carga en el pie de página).',
    icono: 'whatsapp',
    seccion: 'confianza',
    maximo: 2,
    campos: [
      campoTitulo('Título', 80, '', '¿Tenés alguna duda?'),
      campoTexto(300, 'Texto', 'Escribinos y te ayudamos a elegir.'),
      { clave: 'botonTexto', tipo: 'texto', etiqueta: 'Texto del botón', max: 30, ayuda: 'Si lo dejás vacío dice "Escribinos por WhatsApp".', defecto: '' },
      { clave: 'mensaje', tipo: 'texto', etiqueta: 'Mensaje que se escribe solo', max: 150, ayuda: 'Opcional. Lo que aparece escrito en WhatsApp al tocar el botón.', ejemplo: '¡Hola! Quería hacer una consulta.', defecto: '' },
      ...todoElDiseno,
    ],
  },
  cuenta: {
    titulo: 'Cuenta regresiva',
    ayuda: 'Para una promo con fecha de cierre: los días, horas, minutos y segundos que faltan. Al terminar se oculta solo.',
    icono: 'reloj',
    seccion: 'promociones',
    maximo: 2,
    campos: [
      campoAntetitulo,
      campoTitulo('Título', 80, '', 'La promo termina en'),
      campoTexto(300, 'Texto', ''),
      { clave: 'fin', tipo: 'fecha', etiqueta: 'Termina el', ayuda: 'Hora de la Argentina. Sin fecha, el bloque no se ve.', defecto: '' },
      ...campoBoton(),
      ...todoElDiseno,
    ],
  },
  cinta: {
    titulo: 'Cinta en movimiento',
    ayuda: 'Frases cortas que pasan de punta a punta, como un cartel luminoso.',
    icono: 'campana',
    seccion: 'promociones',
    maximo: 3,
    campos: [
      ...numerados(5, (n) => ({ clave: `frase${n}`, tipo: 'texto', etiqueta: `Frase ${n}`, max: 60, ayuda: '', ejemplo: ['Envío gratis desde $50.000', '3 cuotas sin interés', 'Nueva colección', '10 % off con transferencia', 'Cambios sin cargo'][n - 1], defecto: '' })),
      opciones('velocidad', 'Velocidad', 'normal', { lenta: 'Lenta', normal: 'Normal', rapida: 'Rápida' }),
      opciones('separador', 'Entre frase y frase', 'estrella', { estrella: '✦', punto: '•', raya: '—' }),
      ...todoElDiseno,
    ],
  },
  espacio: {
    titulo: 'Espacio o línea',
    ayuda: 'Aire entre dos bloques, con una línea si querés.',
    icono: 'menos',
    seccion: 'estructura',
    maximo: 10,
    campos: [
      opciones('alto', 'Alto', 'mediano', { chico: 'Chico', mediano: 'Mediano', grande: 'Grande' }),
      opciones('linea', 'Qué se ve', 'nada', { nada: 'Solo espacio', linea: 'Una línea', puntos: 'Tres puntos' }),
      ...camposDeVisibilidad,
    ],
  },
  catalogo: {
    titulo: 'Catálogo de productos',
    ayuda: 'Todos tus productos, con buscador, filtros y categorías. Siempre está, una sola vez: lo podés poner antes o después de los demás.',
    icono: 'tienda',
    seccion: 'productos',
    maximo: 1,
    obligatorio: true,
    campos: [],
  },
};
export const TIPOS_DE_BLOQUE = Object.keys(BLOQUES);
export const esTipoDeBloque = (valor) => typeof valor === 'string' && Object.hasOwn(BLOQUES, valor);

// Los campos de imagen de un tipo de bloque (para saber qué archivos usa).
export const camposDeImagen = (tipo) => (BLOQUES[tipo]?.campos ?? []).filter((campo) => campo.tipo === 'imagen').map((campo) => campo.clave);

// ---------- Bloques listos ----------
// Los mismos bloques, ya armados con un diseño pensado para un uso (un llamado a la acción, los pasos para comprar...): se suman desde la lista con un toque y
// después se cambian como cualquier otro. Solo traen títulos que dicen lo que el bloque muestra solo ("Novedades" para los productos más nuevos); el resto
// queda vacío, con su ejemplo de guía, para que nunca se publique un texto que la tienda no escribió.
export const RECETAS = [
  { clave: 'novedades', titulo: 'Novedades', ayuda: 'Tus productos más nuevos, en una tira que se desliza.', icono: 'estrella', seccion: 'productos', tipo: 'coleccion', props: { titulo: 'Novedades', orden: 'nuevos', cantidad: '8', disposicion: 'carrusel', animacion: 'subir' } },
  { clave: 'llamado', titulo: 'Llamado a la acción', ayuda: 'Un título grande y un botón, sobre el color de tu marca.', icono: 'rayo', seccion: 'textos', tipo: 'texto', props: { alineacion: 'centro', tamano: 'grande', colorFondo: 'marca', ancho: 'completo', espaciado: 'amplio', animacion: 'subir' } },
  { clave: 'pasos', titulo: 'Cómo comprar', ayuda: 'Los pasos para comprar, numerados.', icono: 'lista', seccion: 'textos', tipo: 'valores', props: { titulo: 'Cómo comprar', estilo: 'numeros', animacion: 'subir' } },
  { clave: 'beneficios', titulo: 'Beneficios con íconos', ayuda: 'Envíos, pagos, cambios y atención, en tarjetas.', icono: 'camion', seccion: 'confianza', tipo: 'valores', props: { estilo: 'tarjetas', icono1: 'camion', icono2: 'tarjeta', icono3: 'refrescar', icono4: 'chat', animacion: 'aparecer' } },
  { clave: 'promo', titulo: 'Promo con cuenta regresiva', ayuda: 'La cuenta regresiva en grande, sobre un degradé de tu marca.', icono: 'reloj', seccion: 'promociones', tipo: 'cuenta', props: { colorFondo: 'marca', colorFondo2: '#111111', ancho: 'completo', espaciado: 'amplio', forma: 'diagonal' } },
  { clave: 'cinta-marca', titulo: 'Cinta de anuncios', ayuda: 'La cinta en movimiento sobre el color de tu marca.', icono: 'campana', seccion: 'promociones', tipo: 'cinta', props: { colorFondo: 'marca', ancho: 'completo', espaciado: 'compacto' } },
  { clave: 'portada-dividida', titulo: 'Portada dividida', ayuda: 'Texto a un lado y la foto al otro, sobre un fondo suave.', icono: 'columnas', seccion: 'portada', tipo: 'portada', props: { disposicion: 'dividido', alineacion: 'izquierda', alto: 'mediano', colorFondo: '#f5f5f6', ancho: 'completo', animacion: 'aparecer' } },
];

// ---------- Limpieza de cada campo ----------

const unaLinea = (valor) => String(valor ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
// Un párrafo conserva sus saltos de línea (hasta un renglón en blanco entre párrafos) y pierde los caracteres de control.
const parrafo = (valor) =>
  String(valor ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, '')
    .split('\n')
    .map((linea) => linea.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

// ¿Es una fecha y hora que existe? ("2026-02-30T10:00" no).
export function esFecha(valor) {
  const partes = typeof valor === 'string' ? FECHA.exec(valor) : null;
  if (!partes) return false;
  const [anio, mes, dia, hora, minuto] = partes.slice(1).map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia, hora, minuto));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia && hora < 24 && minuto < 60 && anio >= 2000 && anio <= 2100;
}
// El momento de una fecha de un bloque (milisegundos), en la hora de la Argentina. NaN si no es una fecha.
export const instanteDe = (fecha) => (esFecha(fecha) ? Date.parse(`${fecha}:00${ZONA_HORARIA}`) : Number.NaN);

// Un video de YouTube o de Vimeo, a partir de su link (el de la barra del navegador, el de "Compartir" o el de insertar). Devuelve
// { proveedor, id, url, embed, miniatura } o null si no es de ahí. `url` es la forma en que se guarda; `embed`, la del reproductor (sin cookies en YouTube).
export function datosDeVideo(entrada) {
  let url;
  try {
    url = new URL(String(entrada ?? '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  const partes = url.pathname.split('/').filter(Boolean);
  let youtube = null;
  if (host === 'youtu.be') youtube = partes[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    if (partes[0] === 'watch') youtube = url.searchParams.get('v');
    else if (['embed', 'shorts', 'live', 'v'].includes(partes[0])) youtube = partes[1];
  }
  if (youtube !== null) {
    if (!/^[A-Za-z0-9_-]{11}$/.test(youtube ?? '')) return null;
    return {
      proveedor: 'youtube',
      id: youtube,
      url: `https://www.youtube.com/watch?v=${youtube}`,
      embed: `https://www.youtube-nocookie.com/embed/${youtube}?autoplay=1&rel=0`,
      miniatura: `https://i.ytimg.com/vi/${youtube}/hqdefault.jpg`,
    };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const numero = partes.find((parte) => /^\d{5,12}$/.test(parte));
    if (!numero) return null;
    return { proveedor: 'vimeo', id: numero, url: `https://vimeo.com/${numero}`, embed: `https://player.vimeo.com/video/${numero}?autoplay=1&dnt=1`, miniatura: null };
  }
  return null;
}

// Devuelve { valor, error }: el valor ya limpio (recortado si se pasaba de largo) y, si no era válido, qué decirle al cliente.
function limpiarCampo(campo, entrada) {
  switch (campo.tipo) {
    case 'texto':
    case 'parrafo': {
      // Solo valen los textos: un número, una lista o un objeto en su lugar se ignoran.
      const texto = typeof entrada === 'string' ? entrada : '';
      const limpio = campo.tipo === 'texto' ? unaLinea(texto) : parrafo(texto);
      if (limpio.length > campo.max) return { valor: limpio.slice(0, campo.max).trimEnd(), error: `Máximo ${campo.max} caracteres (tiene ${limpio.length})` };
      return { valor: limpio };
    }
    case 'opciones': {
      const elegida = String(entrada ?? '');
      return Object.hasOwn(campo.opciones, elegida) ? { valor: elegida } : { valor: campo.defecto, error: entrada === undefined || entrada === '' ? undefined : 'Elegí una de las opciones' };
    }
    case 'enlace': {
      const resultado = validarEnlace(typeof entrada === 'string' ? entrada.trim() : '');
      if (resultado.error) return { valor: '', error: resultado.error };
      return resultado.valor.length > campo.max ? { valor: '', error: `El link puede tener hasta ${campo.max} caracteres` } : { valor: resultado.valor };
    }
    case 'color': {
      const elegido = typeof entrada === 'string' ? entrada.trim().toLowerCase() : '';
      if (elegido === '') return { valor: '' };
      if (elegido === 'marca' && campo.marca) return { valor: 'marca' };
      return /^#[0-9a-f]{6}$/.test(elegido) ? { valor: elegido } : { valor: '', error: 'Elegí un color' };
    }
    case 'imagen': {
      if (entrada === undefined || entrada === null || entrada === '') return { valor: '' };
      return typeof entrada === 'string' && ARCHIVO_DE_IMAGEN.test(entrada) ? { valor: entrada } : { valor: '', error: 'La imagen no es válida: subila de nuevo' };
    }
    case 'interruptor':
      return { valor: typeof entrada === 'boolean' ? entrada : Boolean(campo.defecto) };
    case 'fecha': {
      if (entrada === undefined || entrada === null || entrada === '') return { valor: '' };
      return esFecha(entrada) ? { valor: entrada } : { valor: '', error: 'Elegí una fecha y una hora' };
    }
    case 'categoria': {
      if (entrada === undefined || entrada === null || entrada === '') return { valor: '' };
      const texto = String(entrada);
      return /^[1-9]\d{0,9}$/.test(texto) ? { valor: texto } : { valor: '', error: 'Elegí una de tus categorías' };
    }
    case 'video': {
      const texto = typeof entrada === 'string' ? entrada.trim() : '';
      if (texto === '') return { valor: '' };
      const video = texto.length <= campo.max ? datosDeVideo(texto) : null;
      return video ? { valor: video.url } : { valor: '', error: 'Pegá el link de un video de YouTube o de Vimeo' };
    }
    default:
      return { valor: campo.defecto ?? '' };
  }
}

// Lo guardado con campos que ya no existen: el "Fondo" de un bloque de Texto (claro o del color de la marca) pasó a ser su color de fondo.
function migrar(tipo, crudo) {
  if (tipo === 'texto' && crudo.fondo === 'marca' && !crudo.colorFondo) return { ...crudo, colorFondo: 'marca' };
  return crudo;
}

// Las props de un bloque, completas y limpias. Devuelve { props, errores: [{ campo, mensaje }] }.
function limpiarProps(tipo, entrada) {
  const props = {};
  const errores = [];
  const crudo = migrar(tipo, entrada && typeof entrada === 'object' && !Array.isArray(entrada) ? entrada : {});
  for (const campo of BLOQUES[tipo].campos) {
    const { valor, error } = limpiarCampo(campo, crudo[campo.clave]);
    props[campo.clave] = valor;
    if (error) errores.push({ campo: campo.clave, mensaje: error });
  }
  // Un degradé necesita los dos colores: sin el primero, el segundo no cuenta.
  if (Object.hasOwn(props, 'colorFondo2') && !props.colorFondo) props.colorFondo2 = '';
  // Programado al revés: "hasta" tiene que ser después de "desde".
  if (props.desde && props.hasta && instanteDe(props.hasta) <= instanteDe(props.desde)) {
    errores.push({ campo: 'hasta', mensaje: 'Tiene que ser después de "Mostrar desde"' });
  }
  return { props, errores };
}

// Las props de un bloque recién agregado: todo vacío (un bloque sin contenido no se ve en la tienda: nunca se publica texto de relleno).
export const propsPorDefecto = (tipo) => limpiarProps(tipo, {}).props;

// ---------- La lista de bloques ----------

const CATALOGO = { id: 'catalogo', tipo: 'catalogo', props: {} };
export const PORTADA_POR_DEFECTO = [
  { id: 'banners', tipo: 'banners', props: {} },
  { id: 'destacados', tipo: 'destacados', props: {} },
  CATALOGO,
];
export const portadaPorDefecto = () => PORTADA_POR_DEFECTO.map((bloque) => ({ ...bloque, props: { ...bloque.props } }));

// Limpia una lista de bloques que llegó de afuera (la base o el editor): descarta lo que no es un bloque, repone lo que falta (el catálogo), respeta el
// máximo de cada tipo y los lugares fijos, y limpia las props de cada uno. Devuelve { bloques, errores: [{ id, tipo, campo, mensaje }] }: los errores son
// lo que se descartó o se recortó; quien guarda decide si con errores no guarda (el editor) o sigue con lo que quedó (la lectura de la base).
export function normalizarBloques(entrada) {
  const errores = [];
  const lista = Array.isArray(entrada) ? entrada : [];
  const bloques = [];
  const usados = new Set();
  const cuantos = {};
  let contador = 0;
  const idNuevo = (preferido) => {
    if (typeof preferido === 'string' && ID.test(preferido) && !usados.has(preferido)) return preferido;
    let id;
    do id = `b${(contador += 1)}`;
    while (usados.has(id));
    return id;
  };
  for (const crudo of lista) {
    if (!crudo || typeof crudo !== 'object') continue;
    if (!esTipoDeBloque(crudo.tipo)) {
      errores.push({ id: String(crudo.id ?? ''), tipo: String(crudo.tipo ?? ''), campo: null, mensaje: 'Ese tipo de bloque no existe' });
      continue;
    }
    const definicion = BLOQUES[crudo.tipo];
    cuantos[crudo.tipo] = (cuantos[crudo.tipo] ?? 0) + 1;
    if (cuantos[crudo.tipo] > definicion.maximo) {
      errores.push({ id: String(crudo.id ?? ''), tipo: crudo.tipo, campo: null, mensaje: `Solo puede haber ${definicion.maximo === 1 ? 'uno' : definicion.maximo} de "${definicion.titulo}"` });
      continue;
    }
    if (bloques.length >= MAX_BLOQUES) {
      errores.push({ id: String(crudo.id ?? ''), tipo: crudo.tipo, campo: null, mensaje: `Una portada puede tener hasta ${MAX_BLOQUES} bloques` });
      continue;
    }
    const id = idNuevo(crudo.id);
    usados.add(id);
    const { props, errores: delBloque } = limpiarProps(crudo.tipo, crudo.props);
    for (const e of delBloque) errores.push({ id, tipo: crudo.tipo, ...e });
    bloques.push({ id, tipo: crudo.tipo, props });
  }
  // Lo obligatorio (el catálogo) se repone solo, al final.
  for (const [tipo, definicion] of Object.entries(BLOQUES)) {
    if (definicion.obligatorio && !bloques.some((b) => b.tipo === tipo)) bloques.push({ id: idNuevo(tipo), tipo, props: limpiarProps(tipo, {}).props });
  }
  // Los de lugar fijo, primero o último (sin alterar el orden de los demás).
  const lugar = (bloque) => BLOQUES[bloque.tipo].posicion ?? 'libre';
  const ordenados = [...bloques.filter((b) => lugar(b) === 'arriba'), ...bloques.filter((b) => lugar(b) === 'libre'), ...bloques.filter((b) => lugar(b) === 'abajo')];
  return { bloques: ordenados, errores };
}

// Lo que se guarda en la base: la lista ya limpia, como texto. Vacío es "la de siempre".
export const textoDeBloques = (bloques) => JSON.stringify(normalizarBloques(bloques).bloques);

// Lo guardado como lista de bloques, o null si no hay nada (o no se entiende): ahí manda el orden viejo o el de siempre.
export function leerBloques(texto) {
  if (typeof texto !== 'string' || texto.trim() === '') return null;
  try {
    const lista = JSON.parse(texto);
    return Array.isArray(lista) ? normalizarBloques(lista).bloques : null;
  } catch {
    return null;
  }
}

// El orden que se elegía con el ajuste anterior (portada_secciones: "ofertas,banners"), como bloques. Solo existen los tres tipos de entonces.
const SECCIONES_DE_ANTES = ['banners', 'ofertas', 'destacados'];
function bloquesDeSecciones(texto) {
  const secciones = [...new Set(String(texto ?? '').split(',').map((s) => s.trim()))].filter((s) => SECCIONES_DE_ANTES.includes(s));
  return normalizarBloques([...secciones.map((tipo) => ({ id: tipo, tipo, props: {} })), CATALOGO]).bloques;
}

// La portada que ve la vidriera para estos ajustes (ya con lo que incluye el plan: ver aplicarFunciones): la guardada, y si no hay, el orden de antes.
export function bloquesDeAjustes(ajustes) {
  return leerBloques(ajustes?.portadaBloques) ?? bloquesDeSecciones(ajustes?.portadaSecciones ?? 'banners,destacados');
}

// ---------- Cuándo se ve un bloque ----------

// En qué está un bloque ahora: 'visible', 'oculto' (lo ocultó la tienda), 'programado' (todavía no llegó su "desde"), 'vencido' (pasó su "hasta") o
// 'terminado' (una cuenta regresiva que ya llegó a cero, o que no tiene fecha). El catálogo siempre se ve.
export function estadoDeBloque(bloque, ahora = Date.now()) {
  const p = bloque?.props ?? {};
  if (BLOQUES[bloque?.tipo]?.obligatorio) return 'visible';
  if (p.oculto === true) return 'oculto';
  if (p.desde && instanteDe(p.desde) > ahora) return 'programado';
  if (p.hasta && instanteDe(p.hasta) <= ahora) return 'vencido';
  if (bloque.tipo === 'cuenta' && !(instanteDe(p.fin) > ahora)) return 'terminado';
  return 'visible';
}
export const bloqueVisible = (bloque, ahora = Date.now()) => estadoDeBloque(bloque, ahora) === 'visible';

// ---------- Colores de cada bloque ----------

const esColor = (valor) => typeof valor === 'string' && /^#[0-9a-f]{6}$/.test(valor);
const canales = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
// Mezcla dos colores (el porcentaje es de `a`): el color del medio de un degradé.
export const mezclarColores = (a, b, porcentaje = 50) => {
  const [ca, cb] = [canales(a), canales(b)];
  return `#${ca.map((valor, i) => Math.round(valor * (porcentaje / 100) + cb[i] * (1 - porcentaje / 100)).toString(16).padStart(2, '0')).join('')}`;
};
// El texto que mejor se lee sobre los dos colores de un degradé: el casi negro, el blanco o el negro, el que más contraste tenga con el peor de los dos.
export function textoLegibleSobreAmbos(a, b) {
  if (a === b) return textoLegibleSobre(a);
  return ['#111111', '#ffffff', '#000000'].reduce((mejor, color) => (Math.min(contraste(color, a), contraste(color, b)) > Math.min(contraste(mejor, a), contraste(mejor, b)) ? color : mejor));
}

// El color elegido para un bloque, ya resuelto: "marca" es el color principal de la tienda. Vacío si no hay (o no es válido).
export const resolverColorDeBloque = (valor, colorPrincipal) => (valor === 'marca' ? (esColor(colorPrincipal) ? colorPrincipal : '') : esColor(valor) ? valor : '');

// Cómo se pinta un bloque en la vidriera: { clase, estilo }, para <section class="bloque ${clase}" style="${estilo}">. Sin nada elegido, nada.
// Con fondo se redefinen las variables de texto y de bordes de ese bloque (como en el pie), así todo lo que lleva adentro se lee: las tarjetas de producto
// de unos destacados, un botón... Sin texto elegido, el que mejor se lee sobre el fondo (sobre los dos colores, si es un degradé). Además, las clases de su
// diseño (aire, forma del borde, animación) y de dónde se ve. Todo sale de colores ya validados (#rrggbb) y de opciones cerradas, así que se imprime tal cual.
export function estiloDeBloque(props, ajustes = {}, { capa = 0 } = {}) {
  const p = props ?? {};
  const clases = [];
  let estilo = '';
  const fondo = resolverColorDeBloque(p.colorFondo, ajustes.colorPrincipal);
  const fondo2 = fondo ? resolverColorDeBloque(p.colorFondo2, ajustes.colorPrincipal) : '';
  const degrade = Boolean(fondo2) && fondo2 !== fondo;
  const letraElegida = esColor(p.colorTexto) ? p.colorTexto : '';
  if (fondo || letraElegida) {
    const base = fondo || (esColor(ajustes.colorFondo) ? ajustes.colorFondo : COLORES.colorFondo.defecto);
    const letra = letraElegida || (degrade ? textoLegibleSobreAmbos(fondo, fondo2) : textoLegibleSobre(base));
    clases.push(fondo ? 'bloque-con-fondo' : 'bloque-con-color');
    if (fondo && p.ancho === 'completo') clases.push('bloque-completo');
    if (fondo && Object.hasOwn(OPCIONES.forma, p.forma) && p.forma !== 'recta') clases.push(`bloque-forma-${p.forma}`);
    const pintura = degrade ? `linear-gradient(135deg, ${fondo}, ${fondo2})` : fondo;
    estilo = `${fondo ? `background: ${pintura}; ` : ''}color: ${letra}; ${variablesDerivadas(degrade ? mezclarColores(fondo, fondo2) : base, letra)}`;
  }
  if (p.espaciado === 'compacto' || p.espaciado === 'amplio') clases.push(`bloque-aire-${p.espaciado}`);
  if (Object.hasOwn(OPCIONES.animacion, p.animacion) && p.animacion !== 'ninguna') clases.push('anima', `anima-${p.animacion}`);
  if (p.mostrarEn === 'computadora') clases.push('solo-computadora');
  if (p.mostrarEn === 'celular') clases.push('solo-celular');
  // Las franjas con forma de borde se apilan de arriba hacia abajo (cada una sobre las que le siguen: ver tienda.css); `capa` es su lugar en la pila, un entero.
  if (clases.some((c) => c.startsWith('bloque-forma-')) && Number.isInteger(capa) && capa > 0) estilo = `${estilo.trim().replace(/;?$/, ';')} --capa: ${capa};`.trim();
  return { clase: clases.join(' '), estilo: estilo.trim() };
}

// Los colores de los bloques tienen que leerse: el texto elegido sobre su fondo (o sobre el de la página, si el bloque no tiene), y en un degradé sobre sus
// dos colores. Devuelve errores como los de normalizarBloques. Se revisa de más a más: un texto sin fondo elegido usa el fondo de la página que se vaya a guardar.
export function validarColoresDeBloques(bloques, { colorPrincipal, colorFondoPagina } = {}) {
  const errores = [];
  const MENSAJE = 'El texto no se lee bien sobre ese fondo. Elegí colores más distintos entre sí (contraste mínimo 4,5 a 1).';
  for (const bloque of bloques) {
    const p = bloque.props ?? {};
    const fondo = resolverColorDeBloque(p.colorFondo, colorPrincipal);
    const fondo2 = fondo ? resolverColorDeBloque(p.colorFondo2, colorPrincipal) : '';
    const fondos = [fondo || (esColor(colorFondoPagina) ? colorFondoPagina : COLORES.colorFondo.defecto), ...(fondo2 && fondo2 !== fondo ? [fondo2] : [])];
    if (esColor(p.colorTexto)) {
      if (fondos.some((color) => contraste(p.colorTexto, color) < CONTRASTE_MINIMO)) errores.push({ id: bloque.id, tipo: bloque.tipo, campo: 'colorTexto', mensaje: MENSAJE });
    } else if (fondos.length === 2) {
      // Sin texto elegido, el automático tiene que poder leerse sobre las dos puntas del degradé.
      const letra = textoLegibleSobreAmbos(fondos[0], fondos[1]);
      if (Math.min(contraste(letra, fondos[0]), contraste(letra, fondos[1])) < CONTRASTE_MINIMO) {
        errores.push({ id: bloque.id, tipo: bloque.tipo, campo: 'colorFondo2', mensaje: 'Con estos dos colores ningún texto se lee en todo el fondo. Elegí dos colores parecidos en claridad (los dos claros o los dos oscuros).' });
      }
    }
  }
  return errores;
}

// ---------- Lo que usan los bloques ----------

// Los archivos de imagen que usan estos bloques (para saber cuáles se pueden borrar).
export const imagenesDeBloques = (bloques) => new Set(bloques.flatMap((b) => camposDeImagen(b.tipo).map((clave) => b.props?.[clave])).filter(Boolean));
// Las imágenes de un bloque, como [clave, archivo] (para revisarlas una por una).
export const imagenesDeBloque = (bloque) => camposDeImagen(bloque.tipo).map((clave) => [clave, bloque.props?.[clave]]).filter(([, archivo]) => archivo);
// Las categorías que eligieron los bloques (los ids, como números).
export const categoriasDeBloques = (bloques) => new Set(bloques.map((b) => (b.tipo === 'coleccion' && b.props?.categoria ? Number(b.props.categoria) : null)).filter(Boolean));

// ¿Dos listas son la misma portada? (para no guardar una versión anterior idéntica a la actual)
export const mismaPortada = (a, b) => JSON.stringify(a) === JSON.stringify(b);
