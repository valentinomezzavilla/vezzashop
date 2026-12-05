---
version: 1
slug: "src-vistas-admin-inicio-ejs"
primary_target: "src/vistas/admin/inicio.ejs"
related_targets: ["src/publico/admin.css","src/vistas/admin/pedidos.ejs","src/vistas/admin/productos.ejs"]
---

# Panel del dueño: Inicio, Pedidos y Productos

**Modo:** Operate. **Alcance:** el panel de cada tienda (`/admin`), empezando por Inicio, Pedidos y Productos. Comparte `admin.css` con `/plataforma`, que hereda los tokens y los componentes sin que se rediseñe cada una de sus pantallas.

**Visitante y tarea:** dueño de un negocio chico de Argentina, sin equipo técnico. Entra desde el celular entre clientes y desde la computadora para cargar el catálogo. Ve qué espera su atención (pedidos, stock) y lo resuelve; carga y ordena productos; mira cómo viene el negocio.

**Restricciones:** el logo y el índigo de Vezza; textos, rutas y comportamiento tal cual; tema claro y oscuro con los mismos tokens; blancos táctiles de 44 px; contraste AA. Lo que eligió cada tienda (vidriera) no pasa por acá.

**Vara de calidad (elegida por el usuario):** Shopify Admin, Tiendanube, Stripe Dashboard y Mercado Pago.

**Sin decidir:** si el rediseño llega, pantalla por pantalla, a `/plataforma`.

## Direction contract

THESIS: el panel es el estándar de la categoría ejecutado sin ironía: cada pantalla responde "¿qué necesita mi atención ahora?" en su primer viewport y cada lista se lee de un vistazo en el celular igual que en la computadora. Rechaza la tarjeta alta con etiquetas apiladas como fila de lista en el celular, las filas de controles que empujan los datos fuera de pantalla y la tarjeta de utilidad (el link) por encima del pedido que espera.

OWN-WORLD: el índigo de Vezza (`--primario`) como único color de marca (acción principal, selección, foco, links); neutros con matiz del logo en dos capas (fondo y superficie, con el menú lateral hundido); Inter en escala rem fija, con cifras tabulares para plata y cantidades; controles de 8 px, tarjetas de 12 px, filetes de 1 px, sombra solo en lo que flota; pares de estado con fondo y borde; un solo juego de íconos de línea; transiciones de 150 a 250 ms.

STORY: el dueño abre el panel entre clientes, ve los pedidos que esperan y el stock a revisar, entra a uno con un toque y lo resuelve; en la computadora carga y ordena el catálogo con el mismo vocabulario. No tiene nada que reaprender.

FIRST VIEWPORT: Inicio en la computadora: menú lateral (marca, nueve secciones con el contador de pedidos nuevos, apariencia, "Ver mi tienda"); encabezado con el saludo y las acciones "Nuevo producto" y "Ver mi tienda"; el aviso de pedidos nuevos como llamada principal; el link de la tienda en una sola línea; los cuatro números; la card del Dashboard; debajo, la lista de pasos o de pedidos junto al stock. En el celular: barra superior, el mismo orden en una columna y la barra de accesos abajo. Las listas (Pedidos, Productos) son filas compactas de dos o tres líneas, con toda la fila como blanco táctil.

FORM: el estándar de la categoría (salida fija, fuera de la lista ordenada), elegido por el usuario; seed:b48072db07a4301a.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
