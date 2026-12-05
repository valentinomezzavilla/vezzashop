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
- **Tablas:** cada `.tabla-contenedor` es un *container*: cuando la tabla no entra (hasta 820 px), las filas pasan a
  renglones compactos según el ancho real (no el de la pantalla), así también se ve bien en una notebook chica con el
  menú abierto. Pedidos y Productos: de dos a tres líneas por fila (en Productos, de 560 px para arriba, una sola) y **toda
  la fila es el blanco táctil**: el link de siempre (el número del pedido, el nombre del producto) se estira con `::after`
  y la casilla (`.celda-seleccion-area`, de 44 px) y los botones de la fila quedan por encima con `z-index: 1`. El foco de
  teclado se dibuja en la fila entera (`:has(:focus-visible)`), no en el link. Los `<th>` siguen en el HTML y se ocultan
  visualmente; el precio y el stock son números alineados a la derecha en la tabla ancha y con su etiqueta (`data-etiqueta`)
  en la fila compacta. Nombres largos: dos renglones y puntos suspensivos, nunca scroll horizontal.
- **Listas de Productos:** bajo las pestañas van el buscador, *Ordenar por* y *Categoría* en una fila (`.filtros-lista`) y,
  sobre la tabla, *Seleccionar todos* junto a la acción masiva de stock (`.barra-tabla`) para no empujar la lista hacia abajo
  en el celular. Con filas marcadas, la barra flotante (`.barra-seleccion`) ocupa todo el ancho en el celular y va al final
  del HTML para que el foco de teclado llegue después de las filas.
- **Inicio:** lo que espera atención va primero (el aviso de pedidos nuevos, `a.aviso-pedidos`, con flecha final) y el link de la tienda es
  una barra de una línea (en el celular, rótulo arriba y link con el botón *Copiar link* abajo), no un dato destacado.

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
  solo color: lleva el texto "Incluido" / "No incluido" para lectores de pantalla). En el formulario de un plan de `/plataforma`, el formulario se divide en tarjetas por tema (`.formulario-plan`, con la barra de guardar fija abajo) y las funciones son grillas de casillas por grupo (`.funciones-plan`,
  `.funciones-grupo` con su contador y "Todas / Ninguna"; `.funcion-plan`: la tarjeta entera es la casilla, se resalta al tildarla y recorta su ayuda a dos líneas) y los puntos de partida son botones comunes (`type="button"`, `data-funciones-preset`) que `admin.js` usa para tildarlas.

- **Usar la maqueta en la tienda** (`admin/maqueta-usar.ejs`, `parciales/usar-valor.ejs`, la tarjeta `.maqueta-usada` de `admin/maqueta.ejs`): la pantalla de confirmación es una lista de tarjetas (`.usar-lista` > `.usar-item`),
  una por cambio, con la casilla y el título arriba y, abajo, el cambio como **Ahora → Con la maqueta** (`.usar-cambio`: tres columnas, y en celular una sola con la flecha girada hacia abajo). La tarjeta se resalta cuando su casilla está
  tildada (`:has(input:checked)`); la que no se puede va con borde punteado (`.usar-item-no`), sin casilla activa y con su motivo en `.usar-motivo` (con el ícono de alerta, nunca solo color). Los valores se muestran según su tipo:
  color (muestra `.muestra-color` + el código), imagen (`.usar-imagen`, de alto máximo 56 px), texto entre comillas (`.usar-texto`) y la cantidad de banners. Lo último que se llevó se ve arriba de la maqueta como una tarjeta
  con su botón **Deshacer** (`.maqueta-usada`), y el botón **Usar en mi tienda** va junto a "Abrir en pantalla completa" (`.maqueta-cabecera-acciones`).

- **Barras de forma** (`parciales/rango.ejs`, `.rango` y `.forma-*` en `admin.css`; la lógica en `src/publico/rangos.js`, `muestras.js` y `diseno-barras.js`): lo que es una cantidad y no una lista de opciones (tamaño del logo, esquinas, productos por fila,
  ancho de la página, proporción de la foto) es un `<input type="range">` con sus dos extremos escritos a los lados (`.rango`; hasta 420 px la barra ocupa su renglón y los extremos van debajo) y, abajo, **lo elegido escrito** en un `<output>` seguido de la ayuda ("45 % de redondeo. Se aplica a…").
  El lector de pantalla oye lo mismo que se ve (`aria-valuetext`, no el número pelado) y con `pointer: coarse` la barra mide al menos 44 px. Las que tienen **miniatura** la dibujan con las mismas cuentas que la tienda (`.forma-*`, con los tokens del panel y sus medidas en variables `--m-*`; son
  `aria-hidden`: solo para mirar) y la mueven con el evento `input`, no con `change`, mientras se arrastra. Todas tienen alto fijo, para que nada salte al mover la barra. Sin JavaScript queda la barra con lo guardado escrito debajo. En Diseñar es el campo `rango` (`campoDeRango` en `campos.js`).
- **Diseñar, el editor de la página** (`admin/disenar.ejs`, módulos en `src/publico/disenar/`, estilos `.disenar-*`, `.paleta-*`, `.lienzo-*`, `.bloque-lienzo`, `.boceto-*`, `.mock-*`, `.muestra`, `.vista-*` al final de `admin.css`): tres columnas en la computadora (bloques
  para sumar y partes de la página; la portada; las propiedades, con las dos de los costados fijas al bajar y con su propio desplazamiento si no entran) y una sola columna desde 1100 px hacia abajo (la lista de bloques para sumar empieza cerrada: `data-cerrada`).
  Una barra pegada arriba (`.disenar-barra`) dice si hay cambios sin guardar —con un punto de color **y** con texto— y tiene *Volver a la versión anterior*, *Vista previa* y *Guardar*; en el celular queda en una fila (los textos largos se ocultan con `.disenar-largo`).
  **Los bocetos se pintan con el tema de la tienda**: el editor pone en `.disenar-lienzo` las variables `--pv-*` (fondo, texto, color principal, tarjetas, cabecera, franja, pie, tipografías, esquinas, columnas y proporción de la foto, ver `tema.js`) y los bocetos y los marcos las usan, así lo que se elige se ve
  al instante; lo que rodea a los bocetos (asas, botones, textos del panel) sigue con los colores del panel. **La cabecera (con la franja) y el pie** son marcos fijos (`.lienzo-fijo`: borde punteado y el candado) con un boceto adentro (`.mock-*`) que se elige con un toque
  (`aria-pressed`); no se arrastran. Cada bloque es una tarjeta (`.bloque-lienzo`) con su **asa**, su **boceto** (`aria-hidden`: lo que lee un lector de pantalla es el resumen), y los botones subir, bajar y quitar (`.boton-icono-chico`); el elegido lleva borde `--primario`
  con halo y el que tiene un campo con error, borde `--error-solido` y "Hay campos para revisar". **Arrastrar** usa pointer events (mouse, dedo y lápiz): las asas tienen `touch-action: none`, el bloque se ve atenuado donde estaba, una copia (`.arrastre-fantasma`) sigue
  al puntero, una línea `--primario` (`.lienzo-indicador`) marca dónde va a caer, la página se desplaza sola cerca de los bordes y `Escape` cancela. **Todo se puede hacer sin arrastrar** (el **+**, subir y bajar, las flechas del teclado sobre el asa; los cambios se anuncian en
  una región `aria-live`).
  **Las propiedades salen de los campos** (`campos.js`, `paneles.js`): cada campo dice su tipo y se arma el control. Los **grupos** son `<details class="panel-grupo">` que se pueden cerrar. Las **opciones** cortas (hasta 4 y 40 caracteres entre todas) van en una fila
  como botones (`.opciones-campo.segmentada`; la elegida con `:has(input:checked)`), las largas en lista, y las tipografías se muestran con su propia letra. El **color** es una fila de muestras (`.muestra`: círculos de 28 px, la elegida con `aria-pressed` y un anillo `--primario`;
  *Automático* tachado, *color de tu marca*, la paleta, un selector del navegador y el código `#rrggbb`) más, en los textos, un aviso de contraste (`.contraste-aviso`, en rojo si no llega a 4,5 a 1: nunca solo color, dice el número y qué hacer). Lo que el plan no incluye se ve
  **bloqueado**: los campos con `disabled` y el aviso `.plan-bloqueo-mini` (candado, qué función falta y qué planes la tienen). Los errores van junto al campo (`.error-campo`, `role="alert"`, `aria-invalid`). Los banners son una lista (`.banners-lista`) con su miniatura y sus botones.
  **La vista previa** es un `<dialog>` modal (`.vista-dialogo`: Escape y el fondo oscuro lo cierran) con un `<iframe sandbox="allow-scripts">`; el tamaño del celular es de 390 px (`.vista-celular`).

## Vidriera (`src/publico/tienda.css`)

Editorial y limpia: mucho blanco, las fotos mandan, siempre en modo claro.

- **Identidad de cada tienda:** `--acento` (su color principal) y `--acento-texto` (blanco o negro, el que se lea).
  Todo lo que va sobre el acento usa `--acento-texto`.
- **Tipografía:** la del sistema en Apple (San Francisco) e Inter en el resto.
- **Botones:** píldora de siempre; el principal usa el acento, el secundario es `.boton-contorno`. La barra *Esquinas* de Diseño los cambia con `--radio-boton` (lo siguen también los chips de categorías, el selector de orden y la barra de compra del celular) y cambia el resto de las esquinas con `--radio-chico`, `--radio`, `--radio-grande` y `--radio-foto`.
- **Fotos de producto:** cuadradas en las tiendas nuevas (`--foto-alto` es el alto en % del ancho y vale 100 si no se cambia; lo cambia la barra *Proporción de la foto*; las tiendas que ya existían conservan lo que tenían guardado, 125 = 4:5), radio de 12 px, fondo suave mientras cargan; al pasar el mouse, la segunda foto o un zoom leve.
- **Mosaico y franja de producto** (`.tarjeta-producto`): el mosaico es la foto casi pegada a las demás (`--hueco-fotos`, 4 px), con el precio en una píldora del color del fondo sobre su esquina de abajo y el nombre y «con transferencia» debajo (`.datos` es `display: contents` para poder superponer el precio sin cambiar el orden de lectura). Los bloques de destacados, ofertas y colecciones (`.seccion-destacados`) dibujan **franjas**: más altas que el mosaico (la proporción de la foto + 20, tope 150), con la foto a sangre y el nombre y el precio en blanco sobre un degradé negro atado al bloque de texto (se lee aunque la foto sea blanca); sin foto la franja es un mosaico claro de la tienda con su texto, y agotada (con foto) es oscura con la foto apagada. Sus colores son variables locales (`--f-fondo`, `--f-texto`, `--f-suave`). El marco de tarjeta que eligió la tienda (borde o sombra) las rodea sin sumarles relleno.
- **Cabecera y categorías:** la cabecera es plana, con filete (`--vidrio` apoyado sobre `--fondo`, sin desenfoque); en la computadora el buscador es una píldora con su nombre y la bolsa un círculo del color del texto (con el del fondo para el ícono: se lee en cualquier paleta, también con la cabecera de otro color). Las categorías con foto son círculos con un anillo del color de la tienda, en una fila que en el celular se desliza.
- **Celular:** carrusel y galería de borde a borde, carrito como hoja que sube desde abajo, barra de compra fija en la ficha.
- **Bloques de la portada** (`.bloque`, `vistas/tienda/portada-*.ejs`): cada bloque es una `<section>` con `margin-bottom: 3.5rem` y su contenido en un `.bloque-interior` (el catálogo, `.bloque-catalogo`, solo deja ese aire si hay algo después, para que una portada sin bloques no
  cambie). **Colores de un bloque** (los pone el cliente en Diseñar, ver `estiloDeBloque` en `src/portada.js`): con fondo (`.bloque-con-fondo`) es un recuadro con aire y su `style` redefine las variables de texto, bordes y superficies (`--fondo`, `--texto`, `--texto-suave`, `--borde`...,
  las mismas cuentas que el pie), así todo lo de adentro —tarjetas de producto, botones (que se invierten), links— se lee sobre ese fondo; solo con color de texto es `.bloque-con-color`; y **de punta a punta** (`.bloque-completo`) sale de los márgenes de la página con `100vw` y deja el
  contenido alineado dentro de `.bloque-interior` (`body:has(.bloque-completo)` corta el desborde horizontal). Un bloque sin contenido no se dibuja: nunca se publica texto de relleno.

## Movimiento

Transiciones de 140-320 ms con una sola curva (`--suave`). Nada se mueve solo en bucle. Todo respeta
"reducir movimiento" del sistema.
