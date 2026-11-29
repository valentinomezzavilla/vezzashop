# Sistema de diseño

Guía corta para que las pantallas nuevas se vean como las que ya existen. Todo sale de variables CSS: los componentes
no usan colores ni medidas sueltas.

## Panel y plataforma (`src/publico/admin.css`)

Estilo de producto profesional: superficies neutras, un solo color de marca, bordes finos y movimientos cortos.

- **Tipografía:** Inter (con la del sistema de respaldo). Cuerpo de 15 px; títulos de página de 26 px (24 px en el celular).
- **Colores del logo de Vezza:** la marca es el índigo `--primario` (`#3b2ee4`, `#4b40ec` en oscuro) y el texto es la
  tinta del logo (`--texto: #13121a`; en oscuro, el blanco `#f5f5f7`). Los grises llevan un matiz índigo (248°) para que
  las superficies combinen con el logo, con la misma luminosidad de antes. `--primario` se usa en botones principales,
  la sección activa del menú, foco, interruptores y links; `--primario-texto` es la versión para texto (en oscuro,
  `#8f89ff`). Todos los pares de texto cumplen contraste AA; si cambiás un valor, revisalo. Nada más es índigo.
- **Estados:** `--ok` (verde), `--error` (rojo), `--ambar`, `--violeta` (enviado, en fucsia para que no se confunda con
  el índigo de la marca), cada uno con su `-fondo` y `-borde`.
  Las pastillas (`.pastilla-*`) y los avisos (`.aviso-*`) ya los combinan.
- **Claro y oscuro:** los dos temas tienen los mismos tokens. Los valores oscuros están dos veces (media query y
  `data-tema="oscuro"`) y tienen que ser iguales: lo controla `test/apariencia.test.js`.
- **Campos:** borde `--borde-campo`, con contraste 3:1 (es lo único que muestra dónde se escribe). En el celular miden
  44 px y 16 px de letra (con menos, Safari agranda la página).
- **Tamaños táctiles:** con `pointer: coarse` los botones miden al menos 40-44 px.
- **Radios:** 6 px pastillas, 8 px botones y campos, 12 px tarjetas, 16 px paneles grandes.
- **Estructura:** menú lateral fijo en la computadora. Hasta 860 px: barra arriba, accesos rápidos abajo
  (Inicio, Pedidos, Productos, Diseño y "Más") y el menú completo como panel lateral (`#menu-panel`; sin JavaScript
  funciona con `:target`, con JavaScript lo maneja `admin.js`).
- **Tablas:** cada `.tabla-contenedor` es un *container*: cuando la tabla no entra, las filas pasan a tarjetas según el
  ancho real (no el de la pantalla), así también se ve bien en una notebook chica con el menú abierto.

- **Gráficos y números del Dashboard** (`.dash-*`, `.grafico`, `.ranking`, `.apilada`): son HTML y CSS, sin librerías ni imágenes, así el
  texto se lee igual en el celular y sigue al tema claro y al oscuro. Las columnas y barras van en `--primario-texto` (en oscuro
  tiene contraste suficiente sobre la superficie; `--primario` no). Para varias series se usan en este orden `--primario-texto`,
  `--ok-solido`, `--ambar-solido`, `--violeta`, `--texto-tenue` y `--error-solido` (`.dc-1` a `.dc-6`), y los estados de un pedido
  usan los mismos colores que sus pastillas (`.dc-nuevo`, `.dc-pagado`...). **El color nunca va solo**: cada serie tiene su leyenda con
  texto y cada columna su detalle (al pasar el mouse o tocarla, y en una tabla aparte). El contenido de la pestaña es un *container*
  (`.dashboard-contenido`): los números se acomodan según su ancho real, y nada puede ensanchar la página (`overflow-x: clip`, y las
  grillas con `minmax(0, 1fr)`). Los números y los bloques son tarjetas sobre el fondo de la página (`--superficie`, `--borde-tarjeta`).
  Los gráficos se arman en `src/util/grafico.js`; los parciales están en `src/vistas/parciales/dashboard/` y la página, en `admin/dashboard.ejs`.
- **Card que lleva a otra pantalla** (`.dashboard-acceso`, la del Dashboard en el Inicio): el título es el único link y se estira con `::after`
  para que toda la card sea clickeable (sin links anidados); el foco se ve en la card entera (`:has(a:focus-visible)`).
  Las cards de Diseño que llevan al kit de marca (`.marca-acceso`, `parciales/marca-acceso.ejs`) y al editor de la portada (`parciales/disenar-acceso.ejs`) reusan el mismo patrón y solo cambian la grilla.
- **Kit de marca y maqueta** (`.marca-*`, `.maqueta-*`; `admin/marca.ejs` y `admin/maqueta.ejs`): los archivos del kit son una grilla de tarjetas (`.marca-archivos`) con la imagen sobre un
  fondo ajedrezado, para que se vean los logos transparentes, y su nombre con elipsis; los colores usan `.selector-color` y las opciones de estilo, `.opcion-tipo`. Lo bloqueado por el plan usa
  `.nivel-bloqueado` (el aviso, `parciales/plan-bloqueo.ejs`) como en Diseño. La maqueta se ve en un `<iframe sandbox="">` (`.maqueta-iframe`, siempre sobre fondo blanco: es otra página con sus propios colores) con un selector
  de tamaño (computadora o celular) hecho solo con CSS (`:has(input:checked)`), y mientras se genera hay un bloque de espera con `role="status"`; `admin.js` lo consulta y recarga la página
  cuando termina (sin JavaScript queda el botón "Actualizar"). El estado nunca va solo en color: lleva su texto (*Generando*, *Lista*, *Con problemas*).

- **Planes y funciones de diseño** (`admin/diseno-plan.ejs`, `admin/diseno-plan-resumen.ejs`, `plataforma/plan.ejs`): cada función de diseño que un plan puede incluir es un **bloque propio**
  (`.funcion-bloque`, con su título `.funcion-titulo` y separado del anterior por una línea). Si el plan no la incluye, el bloque lleva `.funcion-bloqueada` (sus campos, dentro de un
  `fieldset.bloqueable[disabled]`, se atenúan al 50 %) y arriba el aviso `.nivel-bloqueado` con el candado, qué función falta y qué planes la incluyen (`parciales/plan-bloqueo.ejs`, el mismo que
  usan el kit de marca y el dominio propio). La tabla de "¿Qué incluye cada plan?" es `.tabla-comparacion` (tilde donde está, raya donde no; el plan del cliente resaltado con `.nivel-actual`; nunca
  solo color: lleva el texto "Incluido" / "No incluido" para lectores de pantalla). En el formulario de un plan de `/plataforma`, las funciones son una grilla de casillas (`.funciones-plan`,
  `.funcion-plan`: la tarjeta entera es la casilla y se resalta al tildarla) y los puntos de partida son botones comunes (`type="button"`, `data-funciones-preset`) que `admin.js` usa para tildarlas.

- **Usar la maqueta en la tienda** (`admin/maqueta-usar.ejs`, `parciales/usar-valor.ejs`, la tarjeta `.maqueta-usada` de `admin/maqueta.ejs`): la pantalla de confirmación es una lista de tarjetas (`.usar-lista` > `.usar-item`),
  una por cambio, con la casilla y el título arriba y, abajo, el cambio como **Ahora → Con la maqueta** (`.usar-cambio`: tres columnas, y en celular una sola con la flecha girada hacia abajo). La tarjeta se resalta cuando su casilla está
  tildada (`:has(input:checked)`); la que no se puede va con borde punteado (`.usar-item-no`), sin casilla activa y con su motivo en `.usar-motivo` (con el ícono de alerta, nunca solo color). Los valores se muestran según su tipo:
  color (muestra `.muestra-color` + el código), imagen (`.usar-imagen`, de alto máximo 56 px), texto entre comillas (`.usar-texto`) y la cantidad de banners. Lo último que se llevó se ve arriba de la maqueta como una tarjeta
  con su botón **Deshacer** (`.maqueta-usada`), y el botón **Usar en mi tienda** va junto a "Abrir en pantalla completa" (`.maqueta-cabecera-acciones`).

- **Diseñar, el editor de la portada** (`admin/disenar.ejs`, `src/publico/disenar.js`, estilos `.disenar-*`, `.paleta-*`, `.lienzo-*`, `.bloque-lienzo`, `.boceto-*` al final de `admin.css`): tres columnas en la computadora (bloques para sumar,
  portada y propiedades; las dos de los costados quedan fijas al bajar y se desplazan solas si no entran) y una sola columna desde 1100 px hacia abajo (la lista de bloques para sumar empieza cerrada: `data-cerrada`). Una barra pegada arriba
  (`.disenar-barra`) dice si hay cambios sin guardar —con un punto de color **y** con texto— y tiene *Volver a la versión anterior* y *Guardar*; en el celular queda en una fila (el texto largo de los botones se oculta con `.disenar-largo`).
  **La cabecera y el pie son marcos fijos** (`.lienzo-fijo`: borde punteado y rayado suave, con el candado) y no se arrastran. Cada bloque es una tarjeta (`.bloque-lienzo`) con su **asa** (arrastrar), un **boceto** de cómo se ve (`.boceto-*`:
  siempre `aria-hidden`, lo que lee un lector de pantalla es el resumen), y los botones subir, bajar y quitar (`.boton-icono-chico`). El elegido lleva borde `--primario` con halo, el que tiene un campo con error, borde `--error-solido` y el texto
  "Hay campos para revisar". **Arrastrar** se hace con pointer events (mouse, dedo y lápiz): las asas tienen `touch-action: none` (sin eso el dedo desplazaría la página), el bloque se ve atenuado donde estaba, una copia (`.arrastre-fantasma`) sigue
  al puntero, una línea `--primario` (`.lienzo-indicador`) marca dónde va a caer, la página se desplaza sola cerca de los bordes y `Escape` cancela. **Todo se puede hacer sin arrastrar**: el botón **+** de cada bloque, subir y bajar, y las flechas del teclado sobre el asa
  (el foco se queda en el bloque movido y los cambios se anuncian en una región `aria-live`). Los campos de las propiedades salen de la definición de cada bloque (`BLOQUES` en `src/portada.js`), así un bloque nuevo no necesita código de pantalla; los errores
  van junto al campo (`.error-campo`, `role="alert"`) y el campo con `aria-invalid`.

## Vidriera (`src/publico/tienda.css`)

Editorial y limpia: mucho blanco, las fotos mandan, siempre en modo claro.

- **Identidad de cada tienda:** `--acento` (su color principal) y `--acento-texto` (blanco o negro, el que se lea).
  Todo lo que va sobre el acento usa `--acento-texto`.
- **Tipografía:** la del sistema en Apple (San Francisco) e Inter en el resto.
- **Botones:** píldora; el principal usa el acento, el secundario es `.boton-contorno`.
- **Fotos de producto:** 4:5, radio de 12 px, fondo suave mientras cargan; al pasar el mouse, la segunda foto o un zoom leve.
- **Celular:** carrusel y galería de borde a borde, carrito como hoja que sube desde abajo, barra de compra fija en la ficha.
- **Bloques de la portada** (`.bloque`, `vistas/tienda/portada-*.ejs`): cada bloque es una `<section>` con `margin-bottom: 3.5rem` (el catálogo, `.bloque-catalogo`, solo si hay algo después, para que una portada sin bloques no cambie). Los textos con fondo de marca
  (`.bloque-fondo-marca`) usan `--acento` y `--acento-texto`, así que se leen igual con cualquier color. Un bloque sin contenido no se dibuja: nunca se publica texto de relleno.

## Movimiento

Transiciones de 140-320 ms con una sola curva (`--suave`). Nada se mueve solo en bucle. Todo respeta
"reducir movimiento" del sistema.
