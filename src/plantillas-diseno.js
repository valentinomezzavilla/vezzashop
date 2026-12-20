// Lo que Diseñar ofrece "listo para usar", armado con criterio de diseño de tiendas: combinaciones de colores (PALETAS) y portadas enteras por rubro
// (PLANTILLAS). Son puntos de partida: el editor las aplica en el navegador con un toque, nada se guarda hasta tocar "Guardar" (y se puede deshacer), y al
// guardar pasan por las mismas validaciones que cualquier cambio (los colores tienen que leerse, los bloques se limpian, lo que el plan no incluye se ignora).
//
//  - Una paleta son los colores de toda la página: el principal (botones y detalles), el fondo, el texto, las tarjetas, la cabecera, la franja y el pie.
//    test/plantillas-diseno.test.js revisa que en todas el texto se lea sobre el fondo, las tarjetas, la cabecera y el pie.
//  - Una plantilla es una portada completa: su paleta, su letra, sus esquinas, sus tarjetas y sus bloques en orden, ya con colores, aire, formas y
//    animaciones. Los textos quedan vacíos (con su ejemplo de guía en el editor): nunca se publica algo que la tienda no escribió. Lo que la tienda ya
//    había escrito en un bloque del mismo tipo pasa a la plantilla (ver publico/disenar/plantillas.js).

// Los colores de cada paleta. pieEstilo 'propio' usa colorPie; los demás estilos del pie lo ignoran.
export const PALETAS = {
  clasica: { titulo: 'Clásica', ayuda: 'Blanco y negro, para que manden tus fotos.', colorPrincipal: '#111111', colorFondo: '#ffffff', colorTexto: '#18181b', colorTarjetas: '', colorCabecera: '#ffffff', colorFranja: '#111111', pieEstilo: 'oscuro', colorPie: '' },
  grafito: { titulo: 'Grafito', ayuda: 'Gris urbano con un detalle eléctrico.', colorPrincipal: '#18181b', colorFondo: '#f4f4f5', colorTexto: '#18181b', colorTarjetas: '#ffffff', colorCabecera: '#18181b', colorFranja: '#d9f99d', pieEstilo: 'oscuro', colorPie: '' },
  arena: { titulo: 'Arena', ayuda: 'Cremas y terracota: cálida, de hogar y deco.', colorPrincipal: '#8a4b2f', colorFondo: '#faf6f1', colorTexto: '#2b211c', colorTarjetas: '#ffffff', colorCabecera: '#faf6f1', colorFranja: '#2b211c', pieEstilo: 'propio', colorPie: '#efe5d9' },
  bosque: { titulo: 'Bosque', ayuda: 'Verdes profundos: natural, orgánica, sustentable.', colorPrincipal: '#2f5d46', colorFondo: '#f6f7f2', colorTexto: '#1d2a22', colorTarjetas: '#ffffff', colorCabecera: '#f6f7f2', colorFranja: '#2f5d46', pieEstilo: 'propio', colorPie: '#e3e9df' },
  oceano: { titulo: 'Océano', ayuda: 'Azul confiable y blanco: tecnología y servicios.', colorPrincipal: '#1d4ed8', colorFondo: '#ffffff', colorTexto: '#0f172a', colorTarjetas: '#f8fafc', colorCabecera: '#ffffff', colorFranja: '#0f172a', pieEstilo: 'oscuro', colorPie: '' },
  rosa: { titulo: 'Rosa empolvado', ayuda: 'Suave y luminosa: belleza, cosmética y bienestar.', colorPrincipal: '#a3385e', colorFondo: '#fff7f8', colorTexto: '#3a1f29', colorTarjetas: '#ffffff', colorCabecera: '#fff7f8', colorFranja: '#a3385e', pieEstilo: 'propio', colorPie: '#fbe6ec' },
  noche: { titulo: 'Noche dorada', ayuda: 'Fondo oscuro y dorado: lujo, perfumes, joyas.', colorPrincipal: '#d4af37', colorFondo: '#0f0f10', colorTexto: '#f4f1ea', colorTarjetas: '#19191b', colorCabecera: '#0f0f10', colorFranja: '#d4af37', pieEstilo: 'propio', colorPie: '#19191b' },
  citrico: { titulo: 'Cítrico', ayuda: 'Naranja con energía: comida, bebidas, deportes.', colorPrincipal: '#c2410c', colorFondo: '#fffaf3', colorTexto: '#1c1917', colorTarjetas: '#ffffff', colorCabecera: '#fffaf3', colorFranja: '#1c1917', pieEstilo: 'propio', colorPie: '#fde8d3' },
  lavanda: { titulo: 'Lavanda', ayuda: 'Violeta alegre: regalos, juguetes, papelería.', colorPrincipal: '#6d28d9', colorFondo: '#faf8ff', colorTexto: '#1e1537', colorTarjetas: '#ffffff', colorCabecera: '#faf8ff', colorFranja: '#6d28d9', pieEstilo: 'propio', colorPie: '#ece7fd' },
  menta: { titulo: 'Menta', ayuda: 'Verde agua y limpio: salud, farmacia, cuidado.', colorPrincipal: '#0f766e', colorFondo: '#f4fbf9', colorTexto: '#0b2a27', colorTarjetas: '#ffffff', colorCabecera: '#ffffff', colorFranja: '#0f766e', pieEstilo: 'propio', colorPie: '#dcf1ec' },
  vino: { titulo: 'Vino', ayuda: 'Bordó y crema: vinos, gourmet, almacén.', colorPrincipal: '#7f1d1d', colorFondo: '#fbf7f4', colorTexto: '#2a1414', colorTarjetas: '#ffffff', colorCabecera: '#fbf7f4', colorFranja: '#7f1d1d', pieEstilo: 'oscuro', colorPie: '' },
  pop: { titulo: 'Pop', ayuda: 'Amarillo y fucsia que no pasan desapercibidos: outlet y ofertas.', colorPrincipal: '#be123c', colorFondo: '#fffbea', colorTexto: '#111111', colorTarjetas: '#ffffff', colorCabecera: '#ffe14d', colorFranja: '#111111', pieEstilo: 'marca', colorPie: '' },
};
export const CLAVES_DE_PALETA = ['colorPrincipal', 'colorFondo', 'colorTexto', 'colorTarjetas', 'colorCabecera', 'colorFranja', 'pieEstilo', 'colorPie'];

// El estilo de una paleta, como lo guarda Diseñar (solo los colores; el resto de lo que tiene el objeto es para mostrarla).
export const estiloDePaleta = (clave) => Object.fromEntries(CLAVES_DE_PALETA.map((campo) => [campo, PALETAS[clave][campo]]));

// Las esquinas, los productos por fila y la proporción de la foto son números de las barras de Diseño (ver publico/rangos.js): esquinas 0 rectas / 60 suaves / 100 redondeadas;
// tarjetas 5 chicas / 4 normales / 3 grandes por fila; tarjetaFoto 125 vertical / 100 cuadrada / 75 apaisada.

// Un bloque de una plantilla (los ids los pone el editor al aplicarla, para que no choquen con los que ya hay).
const b = (tipo, props = {}) => ({ tipo, props });
// Lo que repiten muchas: el fondo de la marca de punta a punta, y un fondo suave (el de las tarjetas de la paleta, o un gris).
const deMarca = (extra = {}) => ({ colorFondo: 'marca', ancho: 'completo', ...extra });

export const PLANTILLAS = {
  moda: {
    titulo: 'Moda y accesorios',
    ayuda: 'Editorial y con mucho aire: fotos grandes, novedades que se deslizan y opiniones.',
    paleta: 'grafito',
    estilo: { fuente: 'editorial', esquinas: 0, tarjetas: 4, tarjetaEstilo: 'plana', tarjetaFoto: 125, tarjetaTexto: 'izquierda', menuEstilo: 'barra', categoriasPortada: 'ninguna' },
    bloques: [
      b('cinta', { colorFondo: '#111111', ancho: 'completo', espaciado: 'compacto', velocidad: 'lenta', separador: 'estrella' }),
      b('portada', { disposicion: 'sobre', alto: 'pantalla', alineacion: 'izquierda', velo: 'oscuro', animacion: 'aparecer' }),
      b('categorias', { estilo: 'fotos', cantidad: '3', animacion: 'subir' }),
      b('coleccion', { titulo: 'Novedades', orden: 'nuevos', cantidad: '8', disposicion: 'carrusel', animacion: 'subir' }),
      b('imagen_texto', { lado: 'derecha', proporcion: 'vertical', espaciado: 'amplio', animacion: 'aparecer' }),
      b('destacados', { disposicion: 'grilla', animacion: 'subir' }),
      b('testimonios', { colorFondo: '#ffffff', ancho: 'completo', espaciado: 'amplio', estrellas: true }),
      b('catalogo'),
      b('valores', { estilo: 'iconos', icono1: 'camion', icono2: 'tarjeta', icono3: 'refrescar', icono4: 'chat', espaciado: 'compacto' }),
    ],
  },
  hogar: {
    titulo: 'Hogar y deco',
    ayuda: 'Cálida y cercana: portada dividida, beneficios en tarjetas, galería en mosaico.',
    paleta: 'arena',
    estilo: { fuente: 'artesanal', esquinas: 60, tarjetas: 4, tarjetaEstilo: 'borde', tarjetaFoto: 100, tarjetaTexto: 'izquierda', menuEstilo: 'barra', categoriasPortada: 'ninguna' },
    bloques: [
      b('portada', { disposicion: 'dividido', alto: 'alto', alineacion: 'izquierda', colorFondo: '#efe5d9', ancho: 'completo', forma: 'curva', animacion: 'aparecer' }),
      b('valores', { estilo: 'tarjetas', icono1: 'camion', icono2: 'tarjeta', icono3: 'refrescar', icono4: 'corazon', animacion: 'subir' }),
      b('categorias', { estilo: 'fotos', cantidad: '4', animacion: 'subir' }),
      b('coleccion', { titulo: 'Novedades', orden: 'nuevos', cantidad: '4', disposicion: 'grilla', animacion: 'subir' }),
      b('imagen_texto', { lado: 'izquierda', proporcion: 'cuadrada', espaciado: 'amplio', animacion: 'aparecer' }),
      b('galeria', { disposicion: 'mosaico', animacion: 'aparecer' }),
      b('catalogo'),
      b('preguntas', { espaciado: 'amplio' }),
      b('contacto', deMarca({ espaciado: 'amplio', forma: 'ola', animacion: 'subir' })),
    ],
  },
  tecnologia: {
    titulo: 'Tecnología',
    ayuda: 'Clara y precisa: ofertas que se deslizan, números que dan confianza y un video.',
    paleta: 'oceano',
    estilo: { fuente: 'tecnica', esquinas: 60, tarjetas: 4, tarjetaEstilo: 'sombra', tarjetaFoto: 100, tarjetaTexto: 'izquierda', menuEstilo: 'desplegable', categoriasPortada: 'pocas' },
    bloques: [
      b('banners'),
      b('valores', { estilo: 'iconos', icono1: 'camion', icono2: 'tarjeta', icono3: 'escudo', icono4: 'chat', espaciado: 'compacto' }),
      b('ofertas', { disposicion: 'carrusel', animacion: 'subir' }),
      b('categorias', { estilo: 'botones', cantidad: '8' }),
      b('numeros', { colorFondo: '#0f172a', ancho: 'completo', espaciado: 'amplio', forma: 'diagonal', animacion: 'aparecer' }),
      b('destacados', { disposicion: 'grilla', animacion: 'subir' }),
      b('video', { espaciado: 'amplio', animacion: 'aparecer' }),
      b('catalogo'),
      b('preguntas', {}),
    ],
  },
  alimentos: {
    titulo: 'Comida y bebidas',
    ayuda: 'Apetitosa y directa: cinta de anuncios, cómo comprar paso a paso y WhatsApp a mano.',
    paleta: 'citrico',
    estilo: { fuente: 'suave', esquinas: 100, tarjetas: 4, tarjetaEstilo: 'sombra', tarjetaFoto: 100, tarjetaTexto: 'centro', menuEstilo: 'barra', categoriasPortada: 'ninguna' },
    bloques: [
      b('cinta', deMarca({ espaciado: 'compacto', velocidad: 'normal', separador: 'punto' })),
      b('portada', { disposicion: 'sobre', alto: 'alto', alineacion: 'centro', velo: 'oscuro', animacion: 'aparecer' }),
      b('categorias', { estilo: 'fotos', cantidad: '4', animacion: 'subir' }),
      b('coleccion', { titulo: 'Novedades', orden: 'nuevos', cantidad: '8', disposicion: 'carrusel' }),
      b('valores', { titulo: 'Cómo comprar', estilo: 'numeros', colorFondo: '#ffffff', ancho: 'completo', espaciado: 'amplio', animacion: 'subir' }),
      b('imagen_texto', { lado: 'derecha', proporcion: 'horizontal', animacion: 'aparecer' }),
      b('testimonios', { estrellas: true, animacion: 'subir' }),
      b('catalogo'),
      b('contacto', deMarca({ forma: 'ola', espaciado: 'amplio' })),
    ],
  },
  belleza: {
    titulo: 'Belleza y bienestar',
    ayuda: 'Luminosa y suave: portada dividida, beneficios con íconos, opiniones y galería.',
    paleta: 'rosa',
    estilo: { fuente: 'elegante', esquinas: 100, tarjetas: 4, tarjetaEstilo: 'plana', tarjetaFoto: 125, tarjetaTexto: 'centro', menuEstilo: 'barra', categoriasPortada: 'ninguna' },
    bloques: [
      b('portada', { disposicion: 'dividido', alto: 'alto', alineacion: 'izquierda', colorFondo: '#fbe6ec', ancho: 'completo', forma: 'ola', animacion: 'aparecer' }),
      b('valores', { estilo: 'iconos', icono1: 'hoja', icono2: 'corazon', icono3: 'escudo', icono4: 'camion', animacion: 'subir' }),
      b('destacados', { disposicion: 'carrusel', animacion: 'subir' }),
      b('imagen_texto', { lado: 'izquierda', proporcion: 'vertical', espaciado: 'amplio', animacion: 'aparecer' }),
      b('testimonios', { colorFondo: '#ffffff', ancho: 'completo', espaciado: 'amplio', estrellas: true, animacion: 'subir' }),
      b('galeria', { disposicion: 'grilla', animacion: 'aparecer' }),
      b('catalogo'),
      b('preguntas', {}),
    ],
  },
  outlet: {
    titulo: 'Ofertas y outlet',
    ayuda: 'Llamativa y urgente: cuenta regresiva, cinta, ofertas primero y títulos que se leen de lejos.',
    paleta: 'pop',
    estilo: { fuente: 'impacto', esquinas: 0, tarjetas: 5, tarjetaEstilo: 'borde', tarjetaFoto: 100, tarjetaTexto: 'izquierda', menuEstilo: 'barra', categoriasPortada: 'ninguna' },
    bloques: [
      b('cinta', { colorFondo: '#111111', ancho: 'completo', espaciado: 'compacto', velocidad: 'rapida', separador: 'estrella' }),
      b('cuenta', { colorFondo: 'marca', colorFondo2: '#111111', ancho: 'completo', espaciado: 'amplio', forma: 'diagonal', animacion: 'acercar' }),
      b('ofertas', { disposicion: 'grilla', animacion: 'subir' }),
      b('categorias', { estilo: 'botones', cantidad: '8' }),
      b('coleccion', { titulo: 'Novedades', orden: 'nuevos', cantidad: '8', disposicion: 'carrusel' }),
      b('valores', { estilo: 'tarjetas', icono1: 'camion', icono2: 'tarjeta', icono3: 'refrescar', icono4: 'reloj' }),
      b('catalogo'),
      b('contacto', deMarca({ espaciado: 'amplio' })),
    ],
  },
  minimal: {
    titulo: 'Minimalista',
    ayuda: 'Pocas cosas y mucho blanco: una frase grande, tus destacados y el catálogo.',
    paleta: 'clasica',
    estilo: { fuente: 'sistema', esquinas: 60, tarjetas: 3, tarjetaEstilo: 'plana', tarjetaFoto: 125, tarjetaTexto: 'izquierda', menuEstilo: 'desplegable', categoriasPortada: 'pocas' },
    bloques: [
      b('texto', { alineacion: 'centro', tamano: 'enorme', espaciado: 'amplio', animacion: 'aparecer' }),
      b('portada', { disposicion: 'sobre', alto: 'mediano', alineacion: 'centro', velo: 'claro' }),
      b('destacados', { disposicion: 'grilla', animacion: 'subir' }),
      b('espacio', { alto: 'mediano', linea: 'linea' }),
      b('catalogo'),
      b('valores', { estilo: 'iconos', icono1: 'camion', icono2: 'tarjeta', icono3: 'refrescar', espaciado: 'compacto' }),
    ],
  },
  lujo: {
    titulo: 'Lujo',
    ayuda: 'Oscura y elegante: portada a pantalla entera, letra de revista y detalles dorados.',
    paleta: 'noche',
    estilo: { fuente: 'editorial', esquinas: 0, tarjetas: 3, tarjetaEstilo: 'plana', tarjetaFoto: 125, tarjetaTexto: 'centro', menuEstilo: 'desplegable', categoriasPortada: 'ninguna' },
    bloques: [
      b('portada', { disposicion: 'sobre', alto: 'pantalla', alineacion: 'centro', velo: 'fuerte', animacion: 'aparecer' }),
      b('texto', { alineacion: 'centro', tamano: 'grande', espaciado: 'amplio', animacion: 'subir' }),
      b('coleccion', { titulo: 'Novedades', orden: 'nuevos', cantidad: '8', disposicion: 'carrusel', animacion: 'subir' }),
      b('imagen_texto', { lado: 'derecha', proporcion: 'vertical', espaciado: 'amplio', animacion: 'aparecer' }),
      b('numeros', { espaciado: 'amplio', animacion: 'aparecer' }),
      b('testimonios', { colorFondo: '#19191b', ancho: 'completo', espaciado: 'amplio', estrellas: true }),
      b('catalogo'),
    ],
  },
};

// Lo que el editor necesita (todo es JSON: sin funciones).
export const paletasParaElEditor = () => Object.fromEntries(Object.entries(PALETAS).map(([clave, paleta]) => [clave, { ...paleta }]));
export const plantillasParaElEditor = () =>
  Object.fromEntries(Object.entries(PLANTILLAS).map(([clave, p]) => [clave, { titulo: p.titulo, ayuda: p.ayuda, paleta: p.paleta, estilo: { ...estiloDePaleta(p.paleta), ...p.estilo, fuenteTitulos: '', fuenteTexto: '' }, bloques: p.bloques }]));
