---
version: 1
slug: "src-publico-tienda-css"
primary_target: "src/publico/tienda.css"
related_targets: ["src/vistas/tienda/cabecera.ejs","src/vistas/tienda/tarjeta-producto.ejs","src/vistas/tienda/fila-productos.ejs","src/vistas/tienda/portada-categorias.ejs","src/vistas/tienda/catalogo-listado.ejs"]
---

# Vidriera: la tienda pública de cada dueño

**Modo:** Operate. La marca de cada tienda vive en sus variables (colores, fuentes, esquinas, ancho, columnas, proporción de la foto), no en esta hoja. **Alcance:** la portada y las listas de productos (categoría y búsqueda), la cabecera y la barra de avisos, el mosaico y la franja de producto, las categorías de la portada. La ficha de producto, el carrito, el checkout y el pedido heredan los mismos tokens y píldoras, sin rediseñar cada pantalla.

**Visitante y tarea:** comprador de un negocio chico de Argentina, casi siempre desde el celular y venido de Instagram o WhatsApp. Mira qué hay, compara precios sin entrar a cada producto, abre uno, lo agrega y pasa por «Iniciar compra».

**Restricciones:** lo que eligió cada tienda manda (`--acento`, `--fondo`, `--superficie`, `--texto*`, `--borde*`, `--radio-*`, `--ancho`, `--columnas`, `--foto-alto`, `--fuente-*`, `--logo-alto`); los textos, las rutas y el comportamiento quedan como están (agregar desde la grilla es función nueva y queda afuera); el carrito sigue siendo el panel lateral liso de hoy, sin forma de ticket; los bocetos de Diseño y Diseñar (`--pv-*`) tienen que poder seguir el mismo lenguaje; contraste AA y blancos táctiles de 44 px.

**Elegido por el usuario:** el boceto «Destacados a sangre, mosaicos de chat»; descartó el ticket (en la ronda dijo: «no me gusta el ticket») y pidió mezclar el catálogo de chat con el feed. Le gustaron los mosaicos del chat, el feed y la barra prolija del estándar.

**Sin decidir:** si el «+» para agregar desde el mosaico llega alguna vez (hay productos con variantes); si los bocetos de Diseñar se actualizan en esta tanda o en la siguiente.

## Direction contract

THESIS: la vidriera se mira como el catálogo donde el comprador ya compra: lo que el dueño destaca ocupa franjas altas con la foto a sangre y el resto son mosaicos cuadrados casi pegados con el precio sobre la foto. Rechaza la grilla de tarjetas con la foto arriba, el borde alrededor y el precio perdido debajo del nombre.

OWN-WORLD: el fondo y el texto de cada tienda (por defecto blanco y casi negro); la foto pone el color y el acento de la tienda solo marca lo que sigue (la acción principal, el anillo de las categorías, la cuenta de la bolsa). Mosaicos con 4 px entre sí; el precio en una píldora del color del fondo sobre la foto; las etiquetas en píldora; franjas con degradé negro al pie y letra blanca; categorías en círculos con anillo; barra de avisos oscura; cabecera plana con filete; la bolsa en un círculo oscuro. Letra del sistema (SF o Inter) con cifras tabulares.

STORY: el comprador reconoce en un vistazo qué vende la tienda (las franjas), ve cuánto cuesta cada cosa sin entrar (el precio sobre la foto), sabe cómo recibir y pagar (la barra de avisos) y llega a «Iniciar compra» sin un paso nuevo.

FIRST VIEWPORT: la barra de avisos oscura arriba (la franja que escribe el dueño); la cabecera plana con el logo, las categorías, el buscador y la bolsa; el banner; los destacados como cuatro franjas altas, a sangre y a 4 px entre sí, con nombre y precio en blanco al pie; debajo, las categorías en círculos y el arranque de la grilla de mosaicos cuadrados con el precio en píldora. Toda la franja y todo el mosaico son un solo toque que abre el producto; la bolsa queda arriba a la derecha.

FORM: mezcla pedida por el usuario del catálogo de chat (mi lista propia, posición 1) y del feed de video vertical (challenger pop-culture-shelf-vertical-video-feed-surface), con la barra de avisos del estándar; carta grounded tras dos pedidos de otra mano, sin mano nueva; seed:1bbd0cc281fbb014.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
