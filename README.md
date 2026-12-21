# Plataforma de tiendas

Plataforma propia de tiendas online. Varias tiendas (una por cliente) conviven en la misma
instalación, y cada cliente entra a su panel en `/admin` con su email y clave.

**Estado:** ya funcionan el panel (inicio, pedidos, productos con fotos, categorías, carga masiva desde Excel,
diseño, envíos y pagos, y cuenta), la **vidriera pública de cada tienda en su subdominio** y el **checkout**:
el cliente elige cómo recibir el pedido y cómo pagar, y el pedido llega al panel. Cada tienda puede **conectar su cuenta
de Mercado Pago** para que el cliente pague en el momento (y el pedido pase a Pagado solo); sin conectarla, el cobro con
tarjeta sigue siendo manual (link de pago que manda la tienda; ver [Mercado Pago en cada tienda](#mercado-pago-en-cada-tienda)).

## El panel

| Sección | Qué hace el cliente |
|---|---|
| **Inicio** | Ve el link de su tienda, el aviso de pedidos nuevos, números (visibles, ocultos, sin stock, unidades), una card que lleva al **Dashboard** con un vistazo de los últimos 30 días (ventas con su variación, pedidos y ticket promedio), una lista de pasos para completar la tienda y alertas de productos sin stock o con pocas unidades. Cuando ya está hecho el último paso, la lista desaparece y en su lugar se ven los últimos pedidos. |
| **Dashboard** | Las estadísticas del negocio, en su propia pestaña del menú (ver más abajo). |
| **Pedidos** | Ve los pedidos que llegan desde la tienda (por atender, nuevos, pagados, enviados, entregados, cancelados), busca por número, nombre, teléfono o email, y en cada uno: productos, datos del cliente, entrega, pago, el próximo paso con un botón ("Marcar como pagado", "Enviado" / "Listo para retirar", "Entregado"), WhatsApp al cliente y cancelar (devuelve el stock). Cada fila de la lista tiene un menú **Acciones** (ver el pedido, el paso siguiente, escribirle por WhatsApp, cancelar); en el celular, donde la fila es una tarjeta, hay un botón **Ver**. |
| **Productos** | Busca por nombre, marca o ID; filtra (visibles, ocultos, destacados, con stock, pocas unidades, sin stock, en oferta, sin foto) y por categoría (con sus subcategorías, o sin categoría); ordena por nombre, precio, stock o antigüedad; oculta o destaca con un clic; crea, edita y borra productos. Con varios marcados en la lista: mostrar, ocultar, destacar, quitar de destacados o borrar (se confirma viendo cuáles). **"Ocultar los sin stock"** saca de la tienda, de una vez, todo lo visible que no tiene stock. |
| **Editor de producto** | Nombre, descripción, marca, visible, destacado, categorías y variantes (hasta 3 tipos, por ejemplo Talle y Color) con ID, precio, oferta y stock. Crea todas las combinaciones de una vez y aplica un precio o stock a todas las variantes. Hasta 10 fotos por producto, ordenables; la primera es la principal. |
| **Categorías** | Crea, renombra, mueve dentro de otra y borra (con sus subcategorías; los productos no se borran). |
| **Carga masiva** | Ver más abajo. |
| **Diseño** | Ver más abajo. |
| **Envíos y pagos** | Ver más abajo. |
| **Cuenta** | Cambia el nombre de la tienda (el link no cambia; lo cambia quien administra la plataforma) y su clave (mínimo 6 caracteres). |

Todos los campos de clave (ingreso y cambio de clave, en el panel y en la plataforma) tienen un **ojo** al costado para ver lo
que se escribe; `admin.js` lo agrega solo y la clave vuelve a ocultarse al enviar el formulario.

Los productos **destacados** aparecen en una sección propia de la portada (hasta 8; con la función *Diseño dinámico* se pone donde se quiera, ver [Diseñar](#diseñar-el-editor-de-la-portada)).

### Dashboard

Una pestaña del menú (`/admin/dashboard`, justo después de Inicio) con las estadísticas del negocio, con un período a elegir (hoy, 7, 30 o 90 días,
este mes, mes pasado, este año, todo, o fechas a elección) y seis paneles. Los links son comunes (`/admin/dashboard?panel=ventas&periodo=7d`), sin
JavaScript, y cada panel calcula solo lo suyo. Casi todos los números se comparan con el período anterior (los mismos días de antes, el mismo tramo
del mes o del año anterior). En el Inicio queda una card con el título como link (toda la card lleva a la pestaña) y tres números de los últimos 30 días;
los links de cuando el Dashboard estaba adentro del Inicio (`/admin/inicio?panel=...`) redirigen a la pestaña.

| Panel | Qué muestra |
|---|---|
| **Resumen** | Ventas, pedidos, ticket promedio, unidades, clientes y lo que falta confirmar; ventas por día (o por semana o mes), productos más vendidos, estado de los pedidos y formas de pago. Avisa de los pedidos que esperan hace días. |
| **Ventas** | De dónde sale la plata (productos − descuentos + envíos y lo que se queda Mercado Pago), ventas por día con su tabla, pedidos por día de la semana y por hora, formas de pago y de entrega, ventas por provincia, ciudad y categoría. |
| **Pedidos** | Recibidos, concretados, por confirmar y cancelados (con su tasa), tiempo promedio hasta entregar, pedidos según su estado, qué está demorado y cuándo llegan. |
| **Clientes** | Clientes que compraron, nuevos y recurrentes, tasa de recompra, gasto y pedidos por cliente, clientes por provincia y los que más compran (con WhatsApp). |
| **Productos** | Más vendidos por facturación y por unidades, variantes más vendidas, ventas por categoría, productos sin ventas y cómo está armado el catálogo. |
| **Stock** | Unidades y valor del stock a precio de venta, qué se agota pronto (según las ventas del último mes), qué no se mueve hace 90 días y dónde está la plata en stock. |

Cómo se cuenta (todo está en `src/dashboard.js`):

- **Ventas** son los pedidos *pagados, enviados y entregados*. Los *nuevos* (todavía sin pago) van aparte como "por confirmar" y los *cancelados* no suman nunca.
  El total de cada venta es el del pedido: productos − descuento de la forma de pago + envío.
- Los días y las horas son **de Argentina** (UTC−3 todo el año): la base guarda la hora en UTC, así que un día va de las 03:00 UTC a las 03:00 UTC del siguiente.
- Un **cliente** es un teléfono (los últimos 10 dígitos, así "351 15 123 4567" y "+54 9 351 123 4567" son la misma persona), porque el email es opcional.
  *Nuevo* es el que hizo su primera compra concretada dentro del período; *recurrente*, el que ya había comprado antes.
- Las **categorías** suman en la de primer nivel (lo de Buzos va en Abrigos). Lo que no tiene categoría, o ya no está en el catálogo, va a "Sin categoría".
- Las cuentas salen de lo guardado en cada pedido (nombres, precios, forma de entrega), así que no cambian si después se edita o se borra un producto.
- Con muchos pedidos sigue rápido: usa el índice `pedidos_por_fecha` (migración `018_estadisticas.sql`). Con 100.000 pedidos, cada panel de 30 días
  responde en menos de 250 ms, y el de todo el historial en alrededor de 1 segundo.

## Página de presentación (landing)

El dominio principal (`/`) muestra la página que presenta la plataforma: para qué sirve, capturas, objetivos, planes, lo que
viene y preguntas frecuentes. El panel sigue en `/admin` (la landing tiene el link "Ingresar a mi panel"). Es una vista EJS sin
sesión ni cookies: `src/vistas/landing.ejs` (HTML, CSS y JS juntos, con los colores y tipografías de la marca VEZZA), sus datos en
`src/landing.js` y sus imágenes en `src/publico/landing/img/` (capturas en WebP y `og.png`, la imagen que se ve al compartir el link).

- **Movimiento.** Las animaciones viven aparte del HTML, en `src/publico/landing/movimiento.css` y `movimiento.js` (landing) y en `src/publico/alta.css` y `alta.js`
  (alta de cuentas y pantalla de suscripción), sin librerías: titulares que suben palabra por palabra, escena 3D que sigue al mouse, cifras que
  cuentan, animaciones atadas al scroll, píldora deslizante en las pestañas, borde de colores en el plan recomendado, transición de vista entre
  la landing y el alta (la tarjeta del plan viaja de una página a otra), medidor de fuerza de la clave y confeti al confirmarse el pago. Todo está
  dentro de `prefers-reduced-motion: no-preference` (con "reducir movimiento" la página queda quieta y completa), anima solo `transform` y
  `opacity`, y lo más nuevo (`animation-timeline`, `@view-transition`, `::details-content`) está detrás de `@supports`: los navegadores que no lo
  tienen ven la versión de siempre. Un test (`test/landing.test.js`) verifica que ninguna animación quede fuera de ese bloque.
- **Planes: salen de la base.** Las tarjetas de la sección Planes y los precios de los datos estructurados para Google se arman
  con los planes de `/plataforma/planes`: lo que editás ahí (nombre, precio, topes, días de prueba, funciones de diseño y los textos de la tarjeta) se ve en la landing en el acto.
  Salen los planes **activos** con precio o con período de prueba, del más barato al más caro; un plan **pausado**, o uno gratis y
  sin prueba (como "Sin límites", el interno de las tiendas que ya existían), no se muestra. Cada tarjeta lista los topes de
  productos, fotos y banners (un tope vacío se muestra como "sin tope" o con el máximo de la plataforma: 10 fotos y 6 banners). El
  texto de arriba de cada tarjeta y su lista de lo que incluye se escriben en el formulario de cada plan (*Cómo se ve en la web*); lo que
  queda vacío se arma solo (la frase, según la prueba y el tope de productos; la lista, con los topes, la prueba y el diseño que incluye).
  El **Recomendado** es el plan que se marcó así (uno solo: al marcar uno se le saca al que lo tenía; sin ninguno marcado, nadie lo lleva).
  Si no hay planes para mostrar, la sección queda con un botón para consultar. Se ordenan y redactan en `armarPlanes`.
- **Contacto.** Los botones "Probar gratis" y "Elegir plan" abren WhatsApp con un mensaje armado (el número está en `WHATSAPP`,
  al final del `<script>` de `landing.ejs`). Si lo dejás vacío, llevan a la sección de contacto, que apunta a `vezzadev.com` e Instagram.
- **Capturas.** Son de una tienda de ejemplo ("Nube Studio") con datos inventados. Para renovarlas, levantá la app con datos de
  prueba, sacá las pantallas a 1440 px de ancho y convertilas a WebP de unos 1500 px (`sharp`).
- **Dominio.** La imagen para compartir (`og:image`) usa `https://vezzashop.com`; cambiala en el `<head>` si el dominio es otro.
- Lo cubre `test/landing.test.js` (la portada responde, no crea sesión, sus imágenes existen y los planes siguen a la base).

## Requisitos

- Node.js 22 o más nuevo.
- PostgreSQL en producción (en Coolify se crea con un clic). Para desarrollar y correr los tests no hace falta instalar nada:
  sin `DATABASE_URL` se usa PGlite, un Postgres que corre dentro de Node y guarda sus datos en `data/pglite`.

## Instalación

```bash
npm install
```

## Configuración

Las credenciales van en un archivo `.env` **fuera del repo**. Se busca en este orden:

1. La ruta que indique la variable `ARCHIVO_ENV`.
2. `~/.config/plataforma-tiendas/.env` (en Windows: `C:\Users\<usuario>\.config\plataforma-tiendas\.env`).
3. `.env` en la raíz del proyecto (está en `.gitignore`, pero si el proyecto está en OneDrive se sincroniza).

Copiá `.env.example` a alguna de esas ubicaciones y completá `SECRETO_SESION`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

En el servidor, poné también `DOMINIO` con tu dominio (por ejemplo `vezzashop.com`). En tu compu
dejalo vacío y se usa `localhost`.

`DATABASE_URL` es la conexión a PostgreSQL (`postgres://usuario:clave@host:5432/base`) y en producción es
obligatoria. En tu compu dejala vacía y se usa PGlite. Las migraciones (`src/migraciones/*.sql`) se aplican solas al arrancar.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run crear-tienda -- --nombre "Mi Tienda" --email duenio@ejemplo.com` | Da de alta un cliente: crea la tienda y su usuario, y muestra la clave **una sola vez**. |
| `npm run migrar-imagenes -- --dry-run` | Muestra qué haría para pasar las imágenes subidas antes del formato WebP al formato nuevo (ver [Imágenes](#imágenes)). Sin `--dry-run` las convierte. |
| `npm run crear-superadmin -- --email vos@ejemplo.com` | Crea **tu** cuenta de administrador de la plataforma (ver [Administración de la plataforma](#administración-de-la-plataforma)). Con `--resetear` genera una clave nueva si la olvidás. |
| `npm run cargar-planes` | Crea los planes sugeridos si no existen (ver [Administración de la plataforma](#administración-de-la-plataforma)). |
| `npm run dev` | Levanta el servidor y lo reinicia cuando cambia el código. Panel en http://localhost:3000/admin y cada tienda en http://&lt;slug&gt;.localhost:3000 |
| `npm start` | Levanta el servidor (para producción). |
| `npm test` | Corre todos los tests (con PGlite, sin instalar nada). Para probar contra un PostgreSQL de verdad: `PRUEBAS_DATABASE_URL=postgres://usuario:clave@host:5432/base npm test` (cada prueba usa su propio esquema y lo borra al terminar). |

## Carga masiva desde Excel

En el panel, **Carga masiva**: el cliente descarga la plantilla, la completa y la sube. Antes de
guardar ve un resumen (o la lista de errores, con el número de fila) y confirma.

Reglas:

- Cada fila es una variante. Las filas con el mismo **Nombre** forman un solo producto.
- Obligatorios: **ID** y **Nombre** en todas las filas, y **Precio** en las variantes nuevas. El **ID** es el código único de cada variante (por ejemplo `REM-NEG-M`); las planillas viejas con columna `SKU` se siguen entendiendo.
- Si la planilla no trae la columna ID, o hay filas con el ID vacío, la vista previa **ofrece generarlos** (nombre + valores, por ejemplo `REMERA-LISA-S-NEGRO`; si la variante ya existe en la tienda se usa su ID de siempre) y no deja confirmar sin que se acepte.
- Hasta 3 atributos por producto (`Atributo 1` / `Valor 1`, por ejemplo Talle / M).
- Categorías con `>` para subcategorías y coma para varias: `Ropa > Remeras, Ofertas`.
- Precios en pesos: `12500`, `12.500` y `12.500,50` son válidos. Se guardan en centavos.
- Volver a subir la planilla **no duplica productos**: si el ID ya existe se actualiza esa variante y su **stock se suma** al actual (no lo reemplaza; subir dos veces el mismo archivo suma dos veces). Las celdas vacías no borran nada,
  y los productos que no están en la planilla no se tocan.
- Dos filas con el mismo ID, del mismo producto y con los mismos valores, se juntan en una variante (se suma el stock). Un ID repetido en otro producto, o con otros valores, es un error.
- Si hay un solo error, no se guarda nada (tampoco las fotos).
- Archivo `.xlsx` de hasta 30 MB.

Fotos, con las columnas **img** y **link-img**:

- **img**: la foto pegada en la celda (Excel 365: Insertar > Imágenes > Colocar en celda) o flotando encima,
  con su esquina de arriba a la izquierda en esa celda. Varias fotos flotantes en la misma celda entran todas,
  de izquierda a derecha.
- **link-img**: el link de la foto. Se descarga en la vista previa; los links compartidos de Google Drive y
  Dropbox se convierten al link de descarga. Hasta 200 links por planilla, 15 s y 5 MB por foto.
- Si están las dos, gana **img**. Una foto pegada fuera de la columna img, texto en img o una foto pegada que no
  se puede leer (por ejemplo, agrupada con otras) es un error: ninguna fila se queda sin foto en silencio.
- Por planilla: hasta 90 s de descargas y 200 MB de fotos en total. Si se pasa, es un error y hay que subirla en
  partes. Del Excel se descomprimen solo las partes necesarias, y cada foto solo si pesa hasta 5 MB.
- Las fotos son del producto: se suman las de todas sus filas, en orden (si no tenía fotos, la primera queda
  como principal). Se reconocen por su contenido (huella SHA-256), así que volver a subir la planilla no las
  duplica. Hasta 10 fotos por producto, JPG, PNG o WEBP.
- Las descargas solo van a direcciones públicas: se rechazan localhost, las redes privadas y las que aparecen
  después de una redirección.
- Entre la vista previa y la confirmación, el Excel y las fotos esperan en `DIR_IMPORTACIONES`, en una carpeta
  por importación que se borra al confirmar o a las 24 horas.

## Vidriera de cada tienda

Cada tienda se ve en un subdominio del `DOMINIO`, armado con su slug (el nombre sin tildes ni
espacios): la tienda "Ropa Linda" queda en `ropa-linda.vezzashop.com`. El dominio a secas (y `www`)
es el del panel; si un cliente entra a `/admin` desde su subdominio, lo manda al panel.

- Catálogo, categorías (incluye los productos de las subcategorías) y ficha de producto con selector
  de variantes.
- **Buscador** (lupa o tecla `/`) con sugerencias mientras se escribe y página `/buscar`. Busca en el
  nombre, la marca y los ID, sin importar tildes ni mayúsculas.
- **Filtros** (con stock, en oferta, rango de precio) y **orden**, en la URL para poder compartirlos.
  El catálogo se pagina de a 24 con "Ver más productos".
- **Carrito**: se agrega con cantidad, vive en el navegador (`localStorage`) y al abrirlo se piden precios y
  stock actuales a `/api/carrito`. Muestra el subtotal y avisa los descuentos por forma de pago, sin dar por
  hecho cómo se va a pagar. Si la tienda configuró envíos y pagos, sigue en el **checkout**; si no, el pedido
  se manda armado por WhatsApp (solo si la tienda cargó su WhatsApp).
- **Checkout** (`/checkout`): datos del cliente, forma de entrega (con la dirección si es envío), forma de pago y
  notas, con el total recalculado en vivo (descuento de la forma de pago sobre los productos + envío, gratis
  desde un monto o "a coordinar"). Todo se vuelve a calcular en el servidor con los precios y el stock de la
  base. Al confirmar se crea el pedido y **se descuenta el stock**; si alguien compró lo mismo mientras tanto,
  avisa y no crea nada. Tiene campo trampa para robots, chequeo de origen y hasta 10 pedidos por hora por IP.
- **Página del pedido** (`/pedido/<código>`, el link no se puede adivinar): estado, cómo pagar (alias/CBU con
  botón para copiar y "Enviar el comprobante por WhatsApp"; link de pago de Mercado Pago; efectivo), entrega y
  detalle. Al llegar desde el checkout, vacía el carrito.
- Ficha: galería con visor a pantalla completa, compartir, "Avisame cuando haya stock",
  "También te puede gustar" y barra fija para agregar en el celular.
- Vista previa al compartir el link (Open Graph), datos de producto para Google (JSON-LD),
  `canonical` e ícono de la pestaña con el logo (o la inicial en el color de la tienda).
- Transiciones entre páginas con View Transitions; todo respeta "reducir movimiento".
- Solo se muestran los productos visibles y con al menos una variante. Las categorías sin productos
  visibles no aparecen en el menú.
- **Productos sin stock:** cada tienda elige en Diseño qué hacer con ellos: mostrarlos como a los demás (lo de siempre), mostrarlos al final de cada lista u ocultarlos
  del catálogo, las categorías y el buscador (su link directo sigue abierto, con la etiqueta "Sin stock").
- **Muchas categorías:** la portada muestra las primeras 8 como botones y un "Ver todas (N)" con el resto (el pie, las primeras 12); en Diseño se puede elegir mostrar todas
  o ninguna.
- No pueden usarse como nombre de tienda: `www`, `admin`, `panel`, `api`, `app`, `mail`.

## Diseño de la tienda

En el panel, **Diseño**: cada cliente configura cómo se ve su vidriera. Todo lo nuevo viene con el valor de siempre
(la migración `009` no cambia ninguna tienda existente) y se guarda en `ajustes_tienda`. La vidriera lo aplica con
variables CSS que pone `estiloDeTienda` en el `<head>`, así que no hay estilos sueltos por tienda.

- **Identidad:** logo y color principal (botones y, si no se elige otro, la franja; el color del texto se elige solo
  para que se lea bien).
- **Franja de anuncios:** el texto de arriba de todo (envío gratis, descuentos, etc.), con un **link** opcional
  (una página de la tienda o un `https://`) y un **color propio** opcional.
- **Estilo:** la **tipografía** (la del sistema, Moderna/Poppins, Elegante/Playfair Display, Geométrica/Montserrat o
  Suave/Nunito; las que no son la del sistema se piden a Google Fonts solo si la tienda las elige) y las **esquinas**
  de botones, tarjetas, fotos y campos, con una barra de rectas (0 %) a redondeadas (100 %, con los botones en píldora: es lo de siempre). Ver `FUENTES` en `src/diseno.js` y `REDONDEO` en `src/publico/rangos.js`.
- **Cabecera y menú:** con vista previa en vivo. El **estilo del menú** puede ser una *barra de categorías* (las
  que no entran en la pantalla pasan solas a un botón "Más", con sus subcategorías) o un *menú desplegable* (un botón
  abre la lista, también en la computadora). Se elige el **tamaño del logo** con una barra, de chico (32 px de alto) a grande (112 px; arranca en 40 y en
  el celular no pasa de 44), y **qué categorías de primer nivel aparecen en el menú de arriba** (el pie de página las muestra todas). El alto se guarda en px
  (`LOGO_ALTO` en `src/publico/rangos.js`); la migración `029` pasó los tamaños de antes (chico, mediano y grande) a 32, 40 y 56 px, así que cada tienda conserva el logo que tenía.
  Una categoría sin productos visibles no se muestra, la elijan o no.
- **Catálogo:** orden por defecto (nombre, más nuevos o precio; el visitante lo puede cambiar), **productos por
  fila** (con una barra, de 2 a 6 en la computadora y 4 de siempre; en la tableta entra uno menos y en el celular siempre 2), qué hacer con los **productos sin stock**
  (mostrar, al final u ocultar), cuántas **categorías** se ven en la portada (las primeras 8, todas o ninguna) y los
  **títulos** de la portada ("Todos los productos" y "Destacados" se pueden cambiar).
- **Las barras.** Lo que es una cantidad y no una lista de opciones se elige con una **barra** (en Diseño y en Diseñar), con una miniatura que se mueve mientras se la arrastra y, al lado, lo elegido escrito
  ("45 % de redondeo", "4 por fila en la computadora"). Son cinco: el **tamaño del logo** (32 a 112 px), las **esquinas** (0 a 100 %), los **productos por fila** (2 a 6), el **ancho de la página** (800 px a *todo el
  ancho*, que es el último paso: sin tope) y la **proporción de la foto** de las tarjetas (de apaisada, 65 %, a vertical, 150 % del ancho; 100 % es cuadrada). Cada una tiene su tope, su paso y su valor de siempre
  en `src/publico/rangos.js`, que comparten el servidor (la hoja de estilos de la tienda) y el navegador (las miniaturas y los bocetos de Diseñar), así que lo que se ve al arrastrar es lo que queda. Con el valor de siempre la tienda
  no agrega nada a su hoja de estilos. El ancho y la foto siguen las funciones *Ancho de la página* y *Tarjetas de producto* del plan. La migración `030` pasó los nombres de antes (esquinas redondeadas, suaves y rectas; tarjetas
  chicas, normales y grandes; ancho angosto, normal, ancho y completo; foto vertical, cuadrada y apaisada) a números, también en los diseños guardados y en la versión anterior de Diseñar: "suaves" quedó en 60 %, "chicas" y "grandes" en 5 y 3
  por fila, y cada tienda sigue viéndose como se veía (salvo la foto de las "suaves", que pasó de 8 a 7 px de radio).
- **Sobre la tienda:** una **descripción** corta (sale en el pie y como descripción para buscadores y para el link
  que se comparte) y una **nota al pie** (condiciones de compra, aclaraciones).
- **Contacto y redes:** WhatsApp (botón flotante), Instagram, Facebook, TikTok, email, dirección (con un link al
  mapa que agrega "Cómo llegar") y horario de atención.
- **Banners de bienvenida:** hasta 6 imágenes para el carrusel de la portada, con imagen opcional
  para celular, link y orden. Al elegir la imagen aparece el **recortador**: un marco con la proporción
  exacta del banner en la tienda (3:1 en la computadora, cuadrado en el celular, ver `PROPORCION_BANNER`
  en `src/imagenes.js`) donde se arrastra y se acerca la imagen, con los puntitos y las flechas del carrusel
  dibujados encima y un aviso si la parte elegida es chica y se va a ver borrosa. El celular usa la misma
  imagen con su propio recorte, o una aparte si se sube. Lo que se ve en el marco es lo que muestra la tienda:
  el navegador manda qué parte quedó a la vista (`recorteComputadora` y `recorteCelular`, como
  `x,y,ancho,alto` entre 0 y 1) y el servidor recorta con sharp antes de achicar. Sin JavaScript la imagen se
  guarda entera, como siempre.

Las imágenes (JPG, PNG o WEBP, hasta 5 MB) se guardan en `data/subidas/<id de tienda>/`. El tipo se
reconoce por el contenido del archivo; los SVG no se aceptan porque pueden traer scripts. En
producción, `data/` tiene que estar en un volumen persistente (la base de datos no: está en PostgreSQL).

Para producción hace falta un solo dominio, con dos registros DNS apuntando al servidor:
`vezzashop.com` y `*.vezzashop.com`. El certificado HTTPS de `*.vezzashop.com` necesita un comodín
(DNS challenge en el proxy). Ver [Publicar en Coolify](#publicar-en-coolify).
Detrás del proxy, `NODE_ENV=production` hace que se respete el host original (`trust proxy`).

### Diseño por plan

Cada plan tiene su propia **lista de funciones de diseño**: en `/plataforma/planes`, al crear o editar un plan, tildás las que suma (una casilla por función) y el plan
queda a tu gusto. Lo básico lo tienen todos los planes: logo, color principal y franja, tipografía y esquinas, cabecera y menú, catálogo (orden, productos por fila, sin stock,
categorías), sobre la tienda, contacto y banners (hasta el tope del plan). Las funciones que se suman, cada una por separado:

| Función | Qué desbloquea |
| --- | --- |
| **Colores de la tienda** | Colores de fondo, texto, tarjetas y cabecera (el texto tiene que leerse: se exige un contraste mínimo de 4,5 a 1 y, si solo se cambia el fondo, el texto se ajusta solo). |
| **Logo y cabecera** | El logo a la izquierda, al centro o a la derecha; cabecera fija o que se va con el scroll. |
| **Diseño dinámico** | El editor **Diseñar** (ver [Diseñar](#diseñar-el-editor-de-la-portada)): la portada se arma con 19 tipos de bloque (portada con foto, banners, galería, video, destacados, ofertas, productos de una categoría, categorías, textos, puntos fuertes, preguntas frecuentes, opiniones, números, WhatsApp, cuenta regresiva, cinta en movimiento, espacios y el catálogo), plantillas por rubro, bloques ya diseñados y combinaciones de colores; cada bloque con sus colores y degradés, forma, animación, y cuándo y dónde se ve; con deshacer, vista de celular y vista previa. Desde ahí se cambia también todo lo demás de la página según las otras funciones del plan. |
| **Tarjetas de producto** | Sin marco, con borde o con sombra; la proporción de la foto, de apaisada a vertical, con una barra; texto a la izquierda o centrado. |
| **Pie de página** | Claro, oscuro, del color de la marca o de otro color. |
| **Tipografías a elección** | Cualquier tipografía de Google Fonts para los títulos y para el texto. |
| **Ancho de la página** | Con una barra, de 800 px a todo el ancho de la pantalla (1240 px de siempre). |
| **CSS propio** | Hasta 20.000 caracteres; sin `<`, `@import`, `expression()`, `javascript:` ni `url()` que no sean https o rutas de la tienda. |
| **Dominio propio** | Ver [Dominio propio](#dominio-propio). |
| **Códigos de seguimiento** | Píxeles y analítica en la cabecera y el pie de la tienda, que carga quien administra la plataforma desde la ficha del cliente. |
| **Kit de marca y maqueta web** | Ver [Kit de marca y maquetas web](#kit-de-marca-y-maquetas-web). |
| **Casilla de mail propia** | Ver [Casilla de mail propia](#casilla-de-mail-propia). Es la única función que **no** trae el punto de partida *A medida*: cada casilla puede sumar un costo en Hostinger Email, así que se tilda a propósito en cada plan. |

Para no armar cada plan desde cero, el formulario tiene tres botones de **punto de partida** que tildan las funciones de los tres niveles de siempre (después se ajustan a gusto):
**Esencial** (ninguna: solo lo básico), **Acompañado** (colores, logo y cabecera, portada, tarjetas, pie y kit de marca) y **A medida** (todas). En la lista de planes, un plan con justo esas funciones
se muestra con ese nombre; si se armó a gusto, figura como "Personalizado" con lo que incluye.

En el panel del cliente, **Diseño** muestra arriba qué incluye su plan y, en un desplegable, una tabla de qué incluye cada plan que se ofrece. Cada función que su plan no tiene aparece **bloqueada** (con un aviso
que dice qué planes sí la incluyen) y sus campos deshabilitados. Lo mismo pasa con el kit de marca (`/admin/marca`) y con el dominio propio (*Cuenta*).

Esa misma tabla (`src/vistas/parciales/tabla-planes.ejs`) se ve también en *Cuenta* (en "Tu plan"), en *Suscripción* y en la landing (`#planes`, debajo de las tarjetas), siempre con los planes que se ofrecen en ese momento; en el panel, el plan del cliente sale resaltado.

Las funciones se aplican **al leer**: si un cliente baja de plan, lo que había elegido de más queda guardado pero la vidriera deja de aplicarlo, y vuelve si sube. Una tienda sin plan, o con el plan interno
"Sin límites", tiene todas (nada cambia para las que ya existían). La migración `020` copió el nivel de cada plan que ya existía a sus funciones (Acompañado y A medida, los puntos de partida de arriba; el resto, ninguna),
así que ninguna tienda vio cambios. Todo lo nuevo tiene como valor por defecto la vidriera de siempre: mientras la tienda no elija nada, no cambia nada.
Los colores no se aplican al checkout ni a la página del pedido (tienen sus propios fondos fijos); el CSS propio, sí.

**Descargar plantilla** (`src/plantilla-css.js`, `GET /admin/diseno/plantilla.zip`, al lado de "Cargar un archivo .css"; solo planes con la función **CSS propio**). Un `.zip` con el HTML de la tienda tal como se ve hoy, para escribir un CSS que coincida con él: `portada.html`, `catalogo.html` y `producto.html` (una ficha de verdad; no va si no hay productos), `tienda.css` (y `tema-maqueta.css` si usa una maqueta), `mi-estilo.css` (su CSS propio, ya enlazado en las tres páginas, o vacío) un `LEEME.txt` para personas (pasos y un pedido de ejemplo para una IA) e `INSTRUCCIONES-IA.md` (`src/instrucciones-ia.js`) para que cualquier IA o persona que programa haga el trabajo. Ese documento se genera en cada descarga con lo de ESTA tienda: el tope vigente de caracteres y las reglas que valida el servidor (sin `<`, `@import`, `expression()`, `url()` solo `https://` o `/`), el método (**poco CSS, bien puesto**: primero variables en `:root`, después 10 a 40 reglas; el CSS propio va incrustado en el `<style>` de todas las páginas, así que cada línea la descarga cada visitante; y `tienda.css` no se lee entero, se busca con `grep`), lo que no hay que romper (no ocultar carrito ni compra, contraste, celular, puntos de corte de la hoja, animaciones, bordes de los bloques), el mapa de clases, las clases que realmente aparecen en sus páginas, las variables con los valores de la tienda, los archivos que subió (con su link y código), una lista de verificación y cómo entregar. Las páginas se le piden a la vidriera de verdad (el mismo camino que la vista previa de Diseñar, sin mandar nada al navegador) y se limpian: sin `<script>` (los códigos de seguimiento no cuentan visitas), sin el CSS propio incrustado (va en `mi-estilo.css`), con los links y las imágenes que empiezan con `/` completos con la dirección de la tienda y las tres páginas enlazadas entre sí. Es una foto de ese momento: si cambia el diseño, se descarga de nuevo.

**Archivos para el CSS propio** (`src/recursos-css.js`, en Diseño → A medida → CSS propio; los controles aparecen con JavaScript). Dos formas de subir archivos:
- **Cargar un archivo `.css`**: el navegador lo lee y lo pone en el campo (reemplaza lo que haya, pidiendo confirmación). No se sube nada aparte: se guarda con el formulario y pasa por la misma validación que si se hubiera escrito.
- **Imágenes y tipografías**: JPG, PNG o WEBP (se convierten a WebP, sin metadatos, hasta 1600 px) y WOFF2, WOFF, TTF u OTF (tal cual, hasta 2 MB), hasta 20 por tienda. Se guardan en `<dirSubidas>/<tiendaId>/recursos/<nombre>-<6 letras>.<ext>` y se sirven en `/subidas/<tiendaId>/recursos/…`, una ruta que el CSS propio ya puede usar. Cada archivo muestra su link y un código listo para copiar (`background-image: url(...)` o un `@font-face`). El tipo se decide por el contenido; no se aceptan SVG ni CSS. Rutas `POST /admin/diseno/recursos` y `POST /admin/diseno/recursos/:archivo/borrar` (JSON, con el token de seguridad), solo en planes con la función **CSS propio**; no hay tabla: la lista es la carpeta.

**Lo que se escribe en la tarjeta del plan.** Además de las funciones, cada plan tiene una **frase** (debajo del nombre), una **lista de lo que incluye** (una línea por punto, hasta 12 de 90 caracteres) y la casilla
**Recomendado**. La frase y el Recomendado se ven en la landing; la lista, también en `/suscribirse` y `/admin/suscripcion`. Lo que queda vacío se arma solo, como siempre. Cambiar las funciones de un plan que ya tienen clientes pasa por la pantalla de
confirmación como el precio y los topes, y figura entre los cambios que se avisan por mail a sus clientes (evento `plan_modificado`); cambiar solo la frase, la lista o el Recomendado se guarda sin más, porque a los
clientes no les cambia nada. Todo está en `src/diseno-por-plan.js` (el catálogo de funciones, los puntos de partida, la validación y el estilo que se genera) y `src/plataforma.js` (la lectura y el guardado de los planes).

### Un solo diseño a la vez

La tienda se ve con **uno** de tres diseños, y solo con ese (`src/diseno-activo.js`):

| Diseño | Dónde se arma | Función del plan |
| --- | --- | --- |
| **Diseño manual** | **Diseño** (`/admin/diseno`): cada opción elegida a mano, con la portada de siempre. | Todos |
| **Diseño dinámico** | **Diseñar tu portada** (`/admin/disenar`): la portada con bloques y el resto de la página desde ahí. | Diseño dinámico |
| **Diseño de maqueta** | **Maqueta web** (`/admin/marca/maqueta`): la tienda se ve como la maqueta que armó n8n. | Kit de marca y maqueta web |

Apenas se entra a cualquiera de las tres pantallas, un aviso dice **"Utilizando diseño …"**. Mientras uno está en uso, los otros dos quedan **desactivados**: en Diseño, lo que es del diseño se ve gris y no se envía; Diseñar no abre el
editor; la maqueta muestra sus maquetas pero ninguna en uso. Cada pantalla desactivada tiene un botón para **usar ese diseño** (`POST /admin/diseno/activar`, o *Usar este diseño* en una maqueta lista). El servidor hace cumplir lo mismo
aunque se arme el pedido a mano: Diseño ignora los campos de diseño, y Diseñar rechaza guardar, deshacer, subir imágenes y la vista previa.

**Cada diseño queda guardado.** Los ajustes de diseño de `ajustes_tienda` (`CLAVES_DE_DISENO`: colores, letra, esquinas, cabecera, franja, pie, tarjetas, portada con bloques, CSS propio…) son los del manual o el dinámico, el que esté en
uso; el otro queda en `disenos_guardados` y, al volver a él, vuelve tal cual. La primera vez que se usa uno arranca como copia de lo que hay (el manual, con la portada de siempre). La maqueta no toca esos ajustes: la vidriera los
reemplaza al dibujar, así que al dejarla vuelve el diseño de antes. **Lo que no es diseño es de la tienda y vale para los tres**: el logo, los banners, *Sobre la tienda*, el contacto y las redes, el orden del catálogo, los productos sin
stock y las categorías del menú. Si el plan deja de incluir el diseño en uso, la tienda se ve con el que tenía antes (sin borrar nada).

**La tienda con una maqueta** (`src/tema-maqueta.js`, `vistas/tienda/portada-maqueta.ejs`, `publico/tema-maqueta.css`). Al usar una maqueta se guarda (`diseno_maqueta`, una fila por tienda) lo que hace falta para dibujarla: los colores y
el estilo del kit de cuando se pidió, los textos de la IA y **copias propias** del logo y las fotos (borrar la maqueta o cambiar el kit no la rompe; usar otra borra las copias de la anterior). La portada se dibuja con la misma plantilla de la
maqueta (presentación con degradé, franja que corre, categorías, destacados, catálogo, tres puntos fuertes, sobre la tienda y galería), pero con los **productos, precios, categorías y links reales** y el carrito andando; el catálogo, el
producto y el checkout toman sus colores, su letra y sus esquinas. Los colores y los estilos son la misma cuenta que hace `n8n/maqueta-armar.js` (un test lo revisa). El movimiento solo corre sin *reducir movimiento*.

**Al actualizar** (migración `027_diseno_activo.sql`, se aplica sola al arrancar): las tiendas que ya tenían una portada armada en Diseñar pasan a usar el **diseño dinámico**, y todas las demás el **manual**. Las tiendas nuevas arrancan en el
manual: para usar Diseñar tienen que tocar una vez *Usar diseño dinámico*. La migración borra la tabla del *Usar en mi tienda* de antes (`maqueta_usada`), así que lo que estaba anotado para su *Deshacer* se pierde; lo que esas tiendas
ya tenían puesto queda como diseño manual o dinámico. Lo cubre `test/diseno-activo.test.js`.

### Diseñar: el editor de la portada

Con la función **Diseño dinámico** del plan, en **Diseño → Diseñar tu portada** (`/admin/disenar`) el cliente arma la página de inicio de su tienda con **bloques** y cambia, desde la misma pantalla, **todo cómo se ve**: los colores,
la letra, la cabecera, la franja de anuncios, el pie, el catálogo y las tarjetas. Es como un editor visual: a la izquierda están los bloques para sumar y las partes de la página, en el medio la portada y a la derecha las propiedades de lo elegido.
La **cabecera** (con la franja de anuncios) va **siempre arriba** y el **pie siempre abajo**: están dibujados fijos y no son bloques (se eligen con un toque para cambiar su aspecto, pero no se mueven; si se suelta un bloque encima, queda primero o
último y la pantalla lo avisa).

Los bloques están agrupados por sección en la lista de la izquierda, que tiene un **buscador** ("video", "opiniones", "promo"...). En toda la portada entran hasta **30 bloques**.

| Sección | Bloque | Qué es | Cuántos |
| --- | --- | --- | --- |
| Portada e imágenes | **Portada con foto** | Foto grande con antetítulo, título, texto y hasta **dos botones**. Texto **sobre la foto** (con un velo oscuro, fuerte, claro o del color de la marca) o **foto al costado**; alto mediano, alto o de pantalla completa. | hasta 3 |
| | **Banners de bienvenida** | El carrusel. Sus imágenes se suben, se ordenan y se borran desde las propiedades del bloque (al instante), y cada banner puede tener **otra imagen para los celulares**; el ancho se guarda con el diseño. | 1 |
| | **Imagen y texto** | Una imagen (horizontal, cuadrada o vertical) al lado de un antetítulo, un título y un párrafo, a la izquierda o a la derecha, con botón opcional. | hasta 8 |
| | **Galería de fotos** | Hasta 6 fotos en **grilla**, en **mosaico** o en una **tira que se desliza**. | hasta 4 |
| | **Video** | Un video de YouTube o de Vimeo. La tienda muestra la foto del video y lo carga recién al tocarla (la página sigue rápida). | hasta 3 |
| Productos | **Productos destacados** · **Ofertas** | Los destacados y los que tienen precio promocional, en grilla o en una **tira que se desliza** con flechas. | 1 cada uno |
| | **Productos de una categoría** | La categoría que se elija (o toda la tienda), ordenada por los más nuevos, el nombre o el precio, 4, 8 o 12 productos, con "Ver todo". | hasta 8 |
| | **Categorías** | Las categorías principales con la **foto** de uno de sus productos, o como **botones**. | hasta 2 |
| Textos | **Texto** | Antetítulo, título (normal, **grande** o **enorme**), párrafo y botón, a la izquierda o centrado. | hasta 8 |
| | **Puntos fuertes** | Hasta cuatro frases con **íconos a elección** (12), **numeradas** (pasos para comprar) o en **tarjetas**. | hasta 4 |
| | **Preguntas frecuentes** | Hasta 6 preguntas que se abren con un toque; además, van como datos estructurados (`FAQPage`) para Google. | hasta 2 |
| Confianza y contacto | **Opiniones de clientes** | Hasta tres opiniones con su nombre y, si se quiere, cinco estrellas. | hasta 2 |
| | **Números** | Hasta cuatro cifras ("+1.500 clientes", "4,9 de puntaje") que **se cuentan solas** al aparecer. | hasta 2 |
| | **Escribinos por WhatsApp** | Un llamado con el botón de WhatsApp de la tienda y un mensaje ya escrito. Sin el número de la tienda (se carga en el pie) no se muestra, y el editor lo avisa con un atajo para cargarlo. | hasta 2 |
| Promociones | **Cuenta regresiva** | Días, horas, minutos y segundos hasta la fecha de cierre de una promo; al llegar a cero **se oculta sola**. | hasta 2 |
| | **Cinta en movimiento** | Hasta cinco frases que pasan de punta a punta (lenta, normal o rápida; con estrellas, puntos o rayas entre ellas). Se frena al pasar el mouse. | hasta 3 |
| Estructura | **Espacio o línea** | Aire chico, mediano o grande entre dos bloques, con una línea o tres puntos. | hasta 10 |
| | **Catálogo de productos** | Todos los productos, con buscador, filtros y categorías. **Siempre está, una sola vez**: se puede poner antes o después de los demás y no se puede quitar. Sus propiedades traen el título, el orden, qué hacer con los productos sin stock y las tarjetas. | 1 |

Ningún bloque nuevo trae **texto de relleno**: lo que se ve en los campos vacíos son ejemplos (*Por ejemplo: …*) y un bloque que no tiene lo suyo (un video sin link, una galería sin fotos) no se muestra en la tienda.

**El diseño de cada bloque.** Además de su contenido, los bloques tienen, en grupos que se pliegan:

- **Colores y fondo**: **estilos rápidos** de un toque (sin fondo, suave, recuadro, tu marca, oscuro o claro y degradé, calculados con los colores de la tienda), **color de fondo** (uno de la paleta, el que se quiera o *el color de tu marca*, que sigue al color
  principal), un **segundo color para un degradé**, **color del texto** (si no se elige, el que mejor se lee sobre el fondo, o sobre los dos colores del degradé) y que el fondo llegue **de punta a punta** de la pantalla. Cada color se elige con un toque, con el
  selector del navegador o escribiendo su código (`#rrggbb`), y **si el texto no se lee bien se avisa en el momento** (contraste mínimo de 4,5 a 1, el mismo control que en Diseño); el servidor lo vuelve a revisar y no deja guardar una combinación que no se lee.
- **Espacio y movimiento**: el **aire** arriba y abajo (compacto, normal o amplio), la **forma del borde de abajo** (recta, en **ola**, en **curva** o en **diagonal**; dos bandas de color seguidas se encastran y, si hay varias con forma una tras otra, cada curva queda a la vista; se nota cuando el color de fondo del bloque se distingue del de la página) y una **animación al aparecer** (aparecer, subir o
  acercarse). Las animaciones respetan *reducir movimiento* del sistema y, si el script no llega a cargar, todo se ve igual.
- **Cuándo y dónde se ve**: **solo en el celular**, **solo en la computadora** o en los dos; **desde** y **hasta** qué día y hora (hora de la Argentina) para programar una promo; y **ocultarlo** sin borrarlo. La tienda lo resuelve al dibujar la página: lo
  programado aparece solo en su momento y lo vencido deja de verse.

**Qué se cambia desde ahí** (los mismos ajustes de siempre, ver `src/diseno-editor.js`; solo con el diseño dinámico en uso, ver *Un solo diseño a la vez*):

| Parte | Propiedades |
| --- | --- |
| **Toda la página** | Color principal, fondo, texto y tarjetas · tipografía (y otras de Google Fonts) · esquinas · ancho de la página · CSS propio. |
| **Franja de anuncios** | Texto, link y color. |
| **Cabecera** | Logo (se sube ahí mismo), su tamaño y su posición, cabecera fija o que se va con el scroll, color y estilo del menú de categorías. |
| **Pie de página** | Estilo (claro, oscuro, del color de la marca u otro color), descripción, nota, WhatsApp, email, dirección, mapa, horario y redes. |
| **Catálogo y tarjetas** (con el bloque del catálogo) | Título, orden, productos sin stock, categorías en la portada, productos por fila, marco, proporción de la foto y alineación de las tarjetas. |

Cada ajuste sigue la **función de su plan** (colores, logo y cabecera, tarjetas, pie, tipografías, ancho, CSS propio): lo que el plan no incluye se ve **bloqueado**, con un aviso que dice qué planes sí lo incluyen, y el servidor lo ignora aunque se arme el
pedido a mano. Lo que sigue solo en Diseño es el recorte fino de los banners, qué categorías van en el menú y los pagos.

- **Cómo se arma.** Los bloques se **arrastran** (con el mouse o con el dedo, desde su ícono) desde la lista de la izquierda hasta el lugar que se quiera, o se suman con el **+** (quedan debajo del bloque elegido, o al final). Los que ya están se reordenan
  arrastrando el asa, con las flechas de subir y bajar de cada bloque o con las flechas del teclado sobre el asa; se quitan con la cruz. Cada bloque, la cabecera y el pie se dibujan como un **boceto** con los colores, la letra, las esquinas, el degradé y la
  forma que se van eligiendo (cambian al instante), y cada tarjeta muestra sus avisos: *Oculto*, *Aparece el 20/06 09:00*, *Ya no se ve: venció*, *Solo en celular*... En el celular todo se apila (bloques, portada, propiedades) y la lista de bloques para
  sumar empieza cerrada.
- **Bloques ya diseñados.** En cada sección de la lista, arriba, hay bloques con el diseño ya pensado (marcados *Diseñado*): *Portada dividida*, *Novedades* (una tira que se desliza), *Llamado a la acción*, *Cómo comprar*, *Beneficios con íconos*, *Promo con
  cuenta regresiva* y *Cinta de anuncios* (`RECETAS` en `src/portada.js`). Traen colores, fondo y movimiento, nunca texto; si su degradé no se lee con el color de la tienda, entran de un solo color.
- **Gama de colores a partir de un color.** Elegís el color principal y el sistema arma el resto (fondo, texto, tarjetas, cabecera, franja y pie) con su mismo tono y buen contraste (`gamaDesdeColor` en `src/publico/gama.js`, tres modos: claro, vivo y oscuro). Está en Diseñar (*Toda la página > Armá la tuya con un color*) y en Diseño (*Armar la gama con este color*). Al elegir una plantilla se puede marcar *Vestirla con mi color principal*: la plantilla usa la gama de ese color en su mismo modo y sus bloques que traían un color de su combinación pasan al de la gama nueva. Los tests (`test/gama.test.js`) revisan que el texto se lea y que el servidor acepte la gama con cualquier color.
- **Plantillas en el diseño manual.** La pantalla *Diseño* (diseño manual) ofrece las mismas plantillas: al elegir una se cargan en el formulario sus colores, su letra, sus esquinas, sus tarjetas, el pie y el menú (`src/publico/diseno-plantillas.js`). No hay bloques de portada ahí (son de Diseñar), nada se guarda hasta *Guardar cambios*, se puede deshacer, y lo que el plan no incluye no se toca.
- **Plantillas.** *Empezá con una plantilla* arma **la portada entera** pensada para un rubro (moda, hogar y deco, tecnología, comida y bebidas, belleza, ofertas y outlet, minimalista y lujo; `PLANTILLAS` en `src/plantillas-diseno.js`), cada una con su
  miniatura dibujada con sus colores y su letra. Lo que la tienda ya escribió o subió (textos, fotos, links, video, categoría, fechas) **pasa a los bloques del mismo tipo** de la plantilla; el aviso dice qué bloques con contenido quedaron afuera. Con *Cambiar
  también los colores, la letra y las tarjetas* (marcado por defecto) cambia además el estilo, respetando lo que el plan incluye.
- **Combinaciones de colores.** En *Toda la página*, 12 combinaciones pensadas para tiendas (Clásica, Grafito, Arena, Bosque, Océano, Rosa empolvado, Noche dorada, Cítrico, Lavanda, Menta, Vino y Pop) cambian de un toque el color principal, el fondo, el texto,
  las tarjetas, la cabecera, la franja y el pie. Las dos cosas acomodan solas los bloques que dejarían de leerse (un degradé pasa a un solo color; un texto elegido vuelve al automático), así lo que se aplica siempre se puede guardar.
- **Acciones de cada bloque.** Desde su tarjeta o arriba de sus propiedades: **duplicar** (la copia queda justo debajo, con todo), **ocultar o mostrar** sin borrar, y **copiar el diseño** para **pegarlo** en otro bloque (colores, fondo, aire, forma y
  movimiento; el contenido y cuándo se ve no cambian).
- **Deshacer y rehacer.** Todo lo que se cambia en la pantalla se deshace y se rehace (los botones de la barra, *Ctrl+Z* y *Ctrl+Y*), hasta 100 pasos; lo que se escribe seguido en un mismo campo cuenta como un paso. Lo grande (quitar, duplicar, una
  plantilla, una combinación) muestra además un aviso con su propio botón *Deshacer*. Es distinto de *Volver a la versión anterior*, que deja la tienda como antes del último guardado.
- **Computadora o celular.** Arriba de la portada se elige cómo mirarla: en *Celular* se angosta como un teléfono, los bocetos se acomodan como en la tienda y lo que es solo para la computadora queda apagado (y al revés).
- **Los colores de la marca, a mano.** Arriba de cada selector de color aparecen los colores de la marca (el principal de la tienda y los del kit de marca: secundario y acento) y, debajo, los que ya se usan en la página y en los bloques, cada uno a un toque y sin repetirse: no hace falta volver a buscar un código para pintar otro bloque con el mismo color.
- **El color principal, siempre a la vista.** En Diseñar está arriba de «Estilo de la tienda» (el mismo campo que en «Toda la página»: se mantienen al día entre sí) y, en la pantalla de la **maqueta**, hay un selector del color principal del kit (`POST /admin/marca/color`, solo guarda ese color) para no tener que entrar al kit: se usa en la próxima maqueta que se arme.
- **Lo elegido se tiene que ver.** El borde con forma y el fondo de punta a punta solo existen con color de fondo: al elegirlos sin fondo, el editor le pone el color de la marca (con «Deshacer» en el aviso) y, si el fondo es casi igual al de la página, avisa que el borde no se va a notar. El boceto de cada bloque se dibuja sobre el fondo de la página, como la tienda.
- **Atajos de teclado.** *Ctrl+S* guarda, *Ctrl+D* duplica el bloque elegido, *Alt+↑/↓* lo sube o lo baja, *Supr* lo quita, *Esc* deja de elegir y *?* muestra la lista. Dentro de un texto, *Ctrl+Z* deshace lo escrito, como siempre.
- **Vista previa.** El botón *Vista previa* muestra la **tienda de verdad** con lo que se armó, sin guardar, en una ventana (con el tamaño de la computadora o del celular). La arma el servidor con el mismo código de la vidriera (`POST /admin/disenar/vista`
  le pide la portada a `rutasTienda` con un estilo de prueba), así que es igual a lo que va a ver el visitante; no se indexa, no guarda nada y adentro no hay links vivos.
- **Guardar.** Nada cambia en la tienda hasta tocar **Guardar cambios**; mientras tanto la pantalla dice "Hay cambios sin guardar" y el navegador avisa si se quiere salir. Al guardar, los bloques y el estilo viajan como JSON y el servidor los **vuelve a
  validar enteros** (`normalizarBloques` y `validarEstilo`, que reusa `validarAjustes` y `validarAvanzados` de Diseño): si algo no es válido (un link peligroso, un color que no se lee, una imagen que no es de la tienda, más bloques de los permitidos) no se
  guarda nada y la pantalla vuelve con lo armado y los campos marcados.
- **Volver a la versión anterior.** Cada guardado deja lo que había —los bloques **y** esos ajustes— como versión anterior (una por tienda). El botón la recupera y lo que había pasa a ser la anterior: tocarlo de nuevo deshace el deshacer. El logo de la versión
  anterior solo vuelve si su archivo todavía existe.
- **Imágenes.** La imagen de un bloque y el logo se suben apenas se eligen (JPG, PNG o WEBP de hasta 5 MB, procesadas como cualquier foto), antes de guardar. Quedan anotadas por tienda (hasta 30 a la vez, entre las que se usan y las que están por usarse) y un
  bloque o el logo solo aceptan imágenes que la propia tienda subió desde acá (o el logo que ya tenía). Las que ya no usa ni lo actual ni la versión anterior se borran, pero recién pasada una hora (una imagen recién subida todavía puede estar esperando el
  guardado). Los **banners** son de la tienda y no de la portada que se está armando: se suben (la imagen entera; para recortarla con precisión se usa Diseño), se ordenan y se borran al instante, con el tope de su plan.
- **Sin cambios para nadie.** Una tienda que no guardó nada sigue viendo su portada de siempre, y las que ordenaban sus secciones con el ajuste de antes (`portada_secciones`) las ven en ese mismo orden hasta que guarden por primera vez. Como todas las funciones
  de diseño, se aplica **al leer**: si el plan deja de incluirla, la tienda vuelve a mostrar la portada de siempre (lo armado queda guardado y vuelve si el plan la recupera), y con un plan que no la incluye la pantalla explica qué falta y nada se puede guardar.
- **Seguridad.** Lo que manda el navegador nunca se imprime tal cual: los textos se limpian y se recortan a su máximo, las vistas los escapan, los links se validan (`/ruta` de la tienda o `https://`; nunca `javascript:`), los colores son `#rrggbb` (se imprimen
  solo así), los tipos de bloque son un catálogo cerrado y las imágenes se chequean contra las subidas de la tienda. Guardar, subir imágenes, los banners y la vista previa exigen el token CSRF (los que usa `fetch`, con `verificarCsrfJson`, que responde JSON) y una
  tienda suspendida solo puede mirar. La vista previa va en un `<iframe>` con `sandbox` y la vidriera solo la dibuja con un estilo de prueba cuando se lo pide el panel (`req.vistaPrevia`), nunca desde la dirección pública.

Para sumar un tipo de bloque nuevo alcanza con definirlo en `BLOQUES` (`src/portada.js`: título, ayuda, máximo y sus campos; los colores se suman con `camposDeEstilo`) y hacer su vista `vistas/tienda/portada-<tipo>.ejs`: el editor arma el formulario de propiedades
solo a partir de sus campos (`texto`, `parrafo`, `opciones` —con `vista: 'iconos'` para elegir un ícono—, `enlace`, `imagen`, `color`, `interruptor`, `fecha`, `categoria` o `video`; cada campo dice su `grupo` y, con `mostrarSi`, cuándo se muestra);
si se quiere, se le dibuja un boceto propio en `bocetoDeBloque()` de `publico/disenar/lienzo.js`. Para sumar un ajuste de la tienda, se agrega su campo al esquema (`ELEMENTOS` en `src/diseno-editor.js`). Una receta o una plantilla nueva se suma en
`RECETAS` o en `PLANTILLAS` (sus tests revisan que se puedan guardar tal cual).
El código del navegador son módulos ES en `src/publico/disenar/` (`editor.js` los junta; `paleta.js` dibuja la lista de bloques y su buscador y `plantillas.js` las miniaturas de las plantillas; `colores.js`, `tema.js` y `acciones.js` —duplicar, copiar el diseño,
estilos rápidos, recetas, plantillas, combinaciones, deshacer— no tocan el DOM y los prueban `test/disenar-cliente.test.js` y `test/disenar-acciones.test.js` contra las cuentas del servidor). Guardar, la versión anterior y las imágenes están
en `src/portada-editor.js`, la pantalla y sus rutas en `src/rutas/admin-disenar.js`. Las migraciones `022` y `023` agregan `ajustes_tienda.portada_bloques`, `portada_anterior` (con los ajustes de la versión anterior) y `portada_imagenes`. Lo cubren
`test/portada.test.js` (el modelo, los colores de los bloques y cómo se dibuja la vidriera), `test/disenar.test.js` (los bloques: rutas, guardar, versión anterior e imágenes), `test/disenar-estilo.test.js` (el estilo, el logo y los banners),
`test/disenar-vista.test.js` (la vista previa), `test/portada-bloques.test.js` (los bloques nuevos: cómo se validan, cuándo se ven y cómo los dibuja la tienda), `test/plantillas-diseno.test.js` (las plantillas y las combinaciones),
`test/disenar-cliente.test.js`, `test/disenar-acciones.test.js` y `test/forma-borde.test.js` (el borde de abajo: lo que avisa el editor, lo que dibuja la tienda y que cada vista de bloque lo permita) y `test/ajustar-maqueta.test.js` (la maqueta pasa a Diseñar con su imagen, su franja, sus categorías y su galería).

### Dominio propio

Los clientes cuyo plan incluye la función **Dominio propio** pueden usar su propio dominio (`www.mitienda.com`). El recorrido tiene tres pasos:

1. **Solicitado.** El cliente lo escribe en *Cuenta → Dominio propio* (o lo carga la plataforma desde su ficha). El panel le muestra el registro DNS que tiene que crear en el proveedor
   del dominio: un **CNAME** al dominio del panel (para `www.` o cualquier subdominio) o un registro **A** (para el dominio sin `www`, que no puede ser un CNAME; para mostrarlo hace falta
   `IP_SERVIDOR`, la IP pública del servidor).
2. **DNS verificado.** *Verificar ahora* comprueba el DNS (CNAME al panel, o direcciones A iguales a las del panel o a `IP_SERVIDOR`). Si más tarde deja de apuntar, vuelve al primer paso.
3. **Activo.** Lo activás vos desde la ficha del cliente en `/plataforma` (en la lista de clientes aparece "Dominio por activar" mientras falte). **Antes**, agregalo en Coolify:
   aplicación → *Configuration* → *Domains* → sumá `https://www.mitienda.com` a los que ya hay (separados por coma) y *Redeploy*; Coolify pide solo el certificado. Abrí
   `https://www.mitienda.com`, comprobá que carga con el candado y recién ahí tocá **Activar**.

Con el dominio activo, la tienda se resuelve por ese host (`buscarTiendaPorDominio`), el subdominio de siempre **redirige con un 301** (con el mismo camino y las mismas búsquedas), y los mails,
los links de pedidos, "Ver mi tienda" y las vueltas de Mercado Pago usan el dominio propio. Una vez activo, el cliente ya no lo puede cambiar ni quitar desde su panel (lo hacés vos: *Desactivar* o *Quitar*).
Si usan Cloudflare, el registro tiene que estar en "solo DNS" (nube gris): con el proxy, el DNS no apunta al servidor y no se puede verificar (igual podés activarlo a mano si ya anda).
Un dominio no puede ser de la plataforma ni de otra tienda. Dominios sin `www` (`mitienda.com`) y subdominios del cliente sirven por igual.

## Envíos y pagos

En el panel, **Envíos y pagos**: lo que el cliente elige al finalizar la compra. La tienda vende online cuando
tiene al menos una forma de entrega y una de pago activas (si no, el carrito sigue por WhatsApp).

- **Formas de entrega** (hasta 10, ordenables, se pueden pausar): *retiro en el local* (no pide dirección) o
  *envío a domicilio* (pide calle, ciudad, provincia y código postal). Cada una con nombre, detalle (zona,
  demora, horarios), costo, "gratis desde $X" o costo "a coordinar", y si acepta efectivo. Hay modelos para
  empezar: retiro en el local (con la dirección de la tienda), envío en moto en Córdoba Capital y envío a
  todo el país; se abren completos para revisar el costo antes de guardar.
  Un *envío a domicilio* puede además tener un **precio por provincia** cargado a mano (tarjeta "Precio por provincia" del formulario, una casilla por
  provincia): una provincia vacía cobra el costo base de la forma de entrega (si ese costo es "a coordinar", queda "a coordinar"), un `0` es envío gratis
  a esa provincia, y "gratis desde $X" vale por encima del precio de cualquier provincia. En el checkout, mientras no se elige la provincia el envío dice
  "Según provincia" / "Elegí la provincia"; al elegirla aparece su costo y el total se actualiza. Un retiro no lleva tabla, y borrar la forma de entrega
  borra sus precios. Las que no cargan nada funcionan igual que antes.
- **Formas de pago:** *transferencia* (alias, CBU/CVU, titular, banco y % de descuento; el descuento también
  se muestra en cada producto), *efectivo* (% de descuento; solo con entregas que lo aceptan) y *Mercado Pago*
  (con la cuenta de la tienda conectada, el cliente paga en el momento; si no, la tienda manda un link de pago por
  el total; texto para el cliente y cuotas sin interés, que se muestran en cada producto). El descuento se aplica
  solo sobre los productos, no sobre el envío.

### Mercado Pago en cada tienda

Cada tienda cobra con **su propia cuenta** de Mercado Pago (la plata va directo a ella; la plataforma no la toca). Desde *Envíos y pagos →
Mercado Pago* se conecta de dos maneras: el botón **Conectar con Mercado Pago** (la tienda autoriza desde Mercado Pago, sin ver ni copiar
claves; requiere que cargues `MP_CLIENT_ID` y `MP_CLIENT_SECRET`, ver abajo) o **pegando su Access Token** (siempre disponible: el panel explica
dónde se saca). Los tokens se guardan **cifrados** (AES-256-GCM, con una clave derivada de `SECRETO_SESION`: igual que las sesiones, esa variable
no puede cambiar, o cada tienda tiene que volver a conectar) y nunca se vuelven a mostrar. El token del botón vence a los 180 días y se **renueva
solo** (se guarda el refresh token que devuelve cada renovación).

Con la cuenta conectada:

1. **Cobro en el momento.** Si el comprador elige Mercado Pago, al confirmar el pedido se lo lleva **directo a Mercado Pago** (se arma el pago con los
   productos y el envío, con el pedido como referencia; vale 3 días). Si algo falla, el pedido igual queda hecho y en su página tiene un botón
   **Pagar con Mercado Pago** para intentar de nuevo (reutiliza el mismo pago mientras no venza). Con una entrega de costo "a coordinar" (o con una provincia que queda "a coordinar") Mercado Pago
   no se puede elegir (todavía no hay un monto final).
2. **El pedido pasa a Pagado solo.** Cuando Mercado Pago avisa (`POST /webhooks/mercadopago/tienda/<id>`) o el comprador vuelve a la tienda, la
   plataforma **consulta el pago a Mercado Pago con el token de la tienda** y recién ahí, si está aprobado, es de ese pedido y por su monto
   exacto, lo pasa a *Pagado* (queda en el historial y, si la tienda activó los avisos por mail, le llega el mail al comprador). Lo que trae el
   aviso o la URL nunca decide nada: un aviso armado a mano no logra nada. Es idempotente (Mercado Pago repite los avisos). Un pago que llega a
   un pedido cancelado, un segundo pago a un pedido ya pago o una devolución dejan una **nota interna** (no la ve el comprador) y no cambian el
   estado: reembolsar o no lo decide la tienda desde Mercado Pago. Si el aviso no llegó, **Verificar pago** en el pedido lo consulta a mano.
3. **Cuánto cobró Mercado Pago.** En el pedido pago, la tienda ve el estado del pago, lo que se quedó Mercado Pago (comisión e impuestos), lo que le
   llega y cuándo se acredita: son los valores **reales** que informa Mercado Pago.
4. **Calculadora de comisiones** (misma sección, también sin conectar): la tienda elige cuándo quiere recibir la plata y otros costos (cuotas sin interés,
   retenciones) y ve **cuánto le queda** de una venta (por ejemplo $50.000) y, al revés, **a cuánto tiene que vender** para que le queden $50.000,
   más una tabla con los cuatro plazos. Las tasas son las que publica Mercado Pago para link de pago y Checkout Pro en Argentina, **sin IVA**: 6,29 % al
   instante, 4,39 % a los 10 días, 3,39 % a los 18 y 1,49 % a los 35, más 21 % de IVA sobre la comisión, sin cargo fijo; pueden variar por provincia
   (consultadas en noviembre de 2026; si cambian, se editan en `src/publico/comisiones-mp.js`, el único lugar). La cuenta la hace el mismo código
   en el servidor y en el navegador.

Sin la cuenta conectada nada cambia: el cliente recibe el link de pago por WhatsApp y la tienda marca el pedido como pagado a mano.

**Para activar el botón "Conectar con Mercado Pago"** (una sola vez, en tu aplicación de [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app)):
habilitá OAuth/"Redirect URLs" y cargá `https://<tu dominio del panel>/admin/pagos/mercadopago/volver` (exactamente así), y poné en el `.env`
(en Coolify, como variables de entorno) `MP_CLIENT_ID` y `MP_CLIENT_SECRET` (los de la aplicación; las dos juntas o ninguna). Sin ellas el botón no aparece
y queda el token pegado. Probalo con una cuenta de prueba de vendedor y otra de comprador antes de usarlo con clientes: los tests automáticos usan
un Mercado Pago de mentira, así que lo que **no** está probado contra el de verdad es el canje del código OAuth, la renovación del token (si el
refresh token es de un solo uso) y el formato exacto de las fechas del pago; todo eso está en `src/mercadopago-tiendas.js`.

Los pedidos guardan una copia de lo comprado (productos, precios, entrega, dirección), así no cambian si después
cambia el catálogo. Cancelar un pedido devuelve el stock de lo que todavía existe.

**Envío de los pedidos a domicilio.** El estado general del pedido (nuevo, pagado, enviado, entregado, cancelado) sigue siendo el de los filtros, el stock y cancelar;
en un pedido a domicilio, su **paso del envío** lo afina: *En preparación → Despachado → En camino → Entregado* (preparar no cambia el estado general; despachado y en camino
son "enviado"; entregado es "entregado"). En el detalle del pedido, la tarjeta **Envío** deja elegir el paso, la **empresa** (Correo Argentino, Andreani, OCA, moto o cadete propio u otra),
el **n.º de seguimiento**, un link de seguimiento exacto (opcional) y una aclaración para el comprador ("Llega entre el 12 y el 14"). Los botones de un clic del listado y del "¿Qué sigue?"
pasan al paso siguiente; despachar lleva a la tarjeta para cargar los datos. Cada movimiento queda en el **historial** del pedido (una vuelta atrás por un error se anota, pero el
comprador no la ve), el pedido tiene una **nota interna** que solo ve la tienda y una hoja para **imprimir el remito** (dirección grande, productos y control de bultos).
Sin un link exacto, "Seguir mi envío" lleva al sitio de la empresa (correoargentino.com.ar, andreani.com, oca.com.ar), donde el comprador escribe el número: no se inventan links
directos porque cada empresa cambia los suyos.

**Lo que ve quien compró.** La página de su pedido (`/pedido/<código>`) trae una **línea de tiempo** con lo que ya pasó (con su fecha), el paso de ahora y lo que falta: *Recibimos tu pedido →
Pago confirmado → En preparación → Despachado → En camino → Entregado* (sin el pago si se paga al recibir; en un retiro, *Listo para retirar → Retirado*), y, cuando ya salió, la empresa, el número
con un botón para copiarlo, la aclaración y "Seguir mi envío".

**Avisarle a quien compró.** Cada movimiento se puede comunicar de tres maneras: la propia página del pedido; **WhatsApp**, con un mensaje armado según el estado (con el seguimiento cuando ya salió);
y **mail** (lo manda n8n, ver [Mails con n8n](#mails-con-n8n)), desde el nombre de la tienda y respondiendo a su email de contacto. El mail se tilda en cada actualización del envío; y en
*Envíos y pagos → Avisos al cliente* la tienda puede activar que **cada cambio de estado** le llegue solo al comprador (por defecto está apagado: nada cambia hasta que la tienda lo active).
Una corrección hacia atrás nunca se avisa. Aparte, "Volver a avisar por mail" reenvía el estado de ahora.

## Administración de la plataforma

Quien opera la plataforma tiene su propio panel en **`/plataforma`** (en el dominio principal, no en un subdominio), con una
cuenta aparte de las de los clientes: un superadministrador no pertenece a ninguna tienda, y ningún dueño de tienda puede
entrar ahí. Se crea con un comando, desde la Terminal del servidor:

```bash
npm run crear-superadmin -- --email vos@ejemplo.com
```

Muestra una clave generada **una sola vez**. Entrá a `https://<tu dominio>/plataforma` y cambiala en **Mi cuenta**
(mínimo 12 caracteres). Ahí mismo podés **cambiar tu email** (el que usás para ingresar): te pide tu clave actual, la clave
no cambia y la sesión sigue abierta. Si la olvidás: el mismo comando con `--resetear`. El ingreso frena a quien prueba claves
(8 intentos fallidos en 15 minutos, por IP y por email).

- **Clientes.** Listado con filtros (activos, suspendidos, por vencer, vencidos, archivados), búsqueda y el ingreso mensual esperado.
  **Nuevo cliente** crea la tienda y su acceso, y te muestra la clave **una sola vez** junto con un mensaje listo para
  mandarle (con el link de la tienda y del panel). Desde la ficha de cada cliente: cambiarle el plan, registrar pagos,
  fijar el vencimiento, fijarle un precio (que no cambie con los aumentos del plan), suspender o reactivar, generarle una clave nueva,
  cambiarle el email y tomar notas internas.
- **Link de la tienda.** El link (subdominio) sale del nombre al dar de alta, o se elige a mano en el campo *Link*. Se cambia desde
  la ficha del cliente, en **Link de la tienda**: el link se normaliza (sin tildes ni espacios), tiene que ser un subdominio
  válido, no estar reservado (`www`, `admin`, `plataforma`…) ni usarlo otra tienda. **El link anterior sigue funcionando y redirige
  al nuevo** (301 en las visitas, 308 en los envíos, con el mismo camino y las mismas búsquedas, sin caché), así que no se rompen
  los links compartidos ni lo que Google guardó. Los anteriores quedan registrados en `tienda_enlaces_anteriores` (migración
  `010`) y ninguna otra tienda los puede usar hasta que los sueltes con *Dejar de redirigir*. Cambiar el nombre de la tienda no
  cambia el link, y el cliente no puede cambiarlo solo. Al cambiarlo, los carritos que los compradores tengan abiertos se vacían:
  el navegador los guarda por dirección. Un dominio propio (`www.sutienda.com`) es otra cosa y no está soportado.
- **Planes.** Nombre, precio por mes y topes: **productos**, **fotos por producto** (hasta 10) y **banners** (hasta 6).
  Un tope vacío es "sin límite". Al llegar a un tope, el cliente no puede cargar más y se le avisa que amplíe su plan;
  editar lo que ya tiene sigue andando, y vale también para la carga masiva por Excel. Las tiendas que ya existían quedaron
  en el plan **Sin límites**, para que nada cambie para ellas. Un plan con clientes no se puede borrar: se **pausa** (botón *Pausar* en la lista): deja de ofrecerse al dar de alta o cambiar de
  plan, y los clientes que ya lo tienen no notan nada. *Reanudar* lo vuelve a ofrecer. Si editás el precio o los topes de un plan que ya tiene clientes, antes de guardar
  ves a quiénes les toca (ver *Aumentos de precio* más abajo).
- **Período de prueba.** Un plan puede tener **días de prueba** (el plan *Prueba* trae 7): a cada cliente que entra al plan, ya sea al darlo
  de alta o al cambiarle el plan, le vence a los N días de ese momento. Si al dar de alta elegís una fecha, vale esa (para darle más o menos
  días a un cliente puntual); cambiar a un plan sin prueba no toca el vencimiento.
- **Cerrar la tienda sola al vencer.** Una opción de cada plan (activa en *Prueba*): cuando pasa la fecha de vencimiento, los compradores ven
  que la tienda no está disponible y el panel del cliente queda en solo lectura. No se guarda como una suspensión ni hace falta ninguna
  tarea programada: se calcula al atender cada pedido, así que registrar un pago (o extender la fecha) la reabre en el acto. El día del
  vencimiento todavía está abierta. Sin la opción, el vencimiento solo avisa.
- **Planes sugeridos.** `npm run cargar-planes` crea cuatro planes de arranque (Prueba, Esencial, Acompañado y A medida, cada uno con las funciones de diseño de su punto de partida y Esencial como Recomendado) si todavía no
  existen; no toca los que ya hay, así que se puede correr de nuevo. Los precios y todo lo demás son un punto de partida: ajustalos en **Planes**.
- **Cobro manual.** Cobrás por fuera (transferencia, Mercado Pago…). Cada pago que registrás extiende el vencimiento
  desde la fecha en que vence (si todavía no venció) o desde hoy, y queda en un historial. Un cliente figura *al día*,
  *por vencer* (faltan 7 días o menos) o *vencido*, y él lo ve en su Inicio y en Cuenta. **Un vencimiento solo avisa**, salvo que el plan tenga
  activado *Cerrar la tienda sola cuando venza* (ver arriba).
- **Suspender.** La tienda deja de estar disponible para los compradores (página de aviso, HTTP 503) y el panel del cliente
  queda **en solo lectura**: puede mirar sus datos y pedidos, pero cualquier cambio vuelve con un aviso. Ve el motivo que
  anotaste. Reactivar la vuelve a abrir.
- **Archivar y eliminar.** Para sacar de la vista a los clientes de prueba: **Archivar** (desde la ficha, o tildando varios en la lista y
  *Archivar los elegidos*) los saca de la lista, de los filtros y de los números, **sin tocar su tienda**; viven en la pestaña
  **Archivados**, desde donde se **restauran**. **Eliminar para siempre** (al final de la ficha) borra al cliente y todo lo suyo (usuarios,
  productos, pedidos, diseño, pagos, suscripciones guardadas e imágenes) y libera su link; no se puede deshacer y pide escribir el link
  de la tienda. Se frena si tiene una suscripción activa en Mercado Pago (cancelala antes). **No** toca lo que vive afuera: la suscripción
  en Mercado Pago, su casilla de Hostinger ni su dominio en Coolify (la ficha lo recuerda). Lógica en `src/plataforma.js`
  (`archivarClientes`, `eliminarCliente`); `TABLAS_DE_UNA_TIENDA` tiene que incluir toda tabla nueva con `tienda_id` (un test lo revisa).

Para que los avisos a los clientes digan cómo contactarte, definí `CONTACTO_PLATAFORMA` (por ejemplo `WhatsApp 351 123 4567`).
Los datos viven en las tablas `planes`, `superadmins`, `pagos_plataforma` y en columnas nuevas de `tiendas`; la migración
`007` se aplica sola al arrancar.

**Sesiones.** La plataforma y el panel de cada tienda tienen cada uno su propia cookie (`sesion-plataforma` y `sesion`),
así que ingresar o salir de una tienda, aunque sea en el mismo navegador, no cierra la sesión del superadmin ni al revés.
La de la plataforma dura 15 días y se renueva cada vez que se usa; la de una tienda, 8 horas desde que ingresa. Para que no
se cierre al reiniciar o redesplegar, `SECRETO_SESION` tiene que ser siempre el mismo.

## Suscripciones a los planes (Mercado Pago)

Cualquiera puede contratar un plan desde la landing y pagar con **débito automático mensual de Mercado Pago**; la cuenta se crea
**después de pagar** y un flujo de **n8n** le manda el mail de bienvenida. Es la cuenta de Mercado Pago **de la plataforma** (la tuya),
aparte de la que usa cada tienda para cobrarle a sus compradores. **Sin `MP_ACCESS_TOKEN` todo esto queda apagado**: la landing sigue
mandando por WhatsApp, `/suscribirse` vuelve a la portada y nada más cambia.

**El recorrido de un visitante nuevo**

1. En la landing elige un plan y llega a `/suscribirse?plan=<id>`: ve el plan y escribe su email (Mercado Pago lo pide para crear la suscripción).
2. Lo mandamos a Mercado Pago, donde carga su tarjeta y autoriza el débito.
3. Al volver (`/suscribirse/volver`) confirmamos el pago en el momento, sin esperar al webhook, y se abre el **formulario de la cuenta**:
   nombre, apellido, email, clave y nombre de la tienda (el link es opcional: sale del nombre). Ese formulario **solo se abre con el pago
   autorizado**: el link lleva un token firmado con `SECRETO_SESION`, de un solo uso y que vale 14 días.
4. Al enviarlo se crea la tienda y su usuario, queda con la sesión iniciada en `/admin` y **n8n le manda el mail** con el link a su panel.
   Si paga y cierra la pestaña antes de completar el formulario, otro mail de n8n le manda el link para crear la cuenta.
5. El plan **Prueba** (gratis) hace el mismo recorrido sin Mercado Pago: va directo al formulario y la tienda queda abierta los días de prueba.

**Cobros.** Cada cobro mensual aprobado por Mercado Pago **suma un mes pagado** (`vence_en`, igual que registrar un pago a mano) y queda en
el historial con la nota *Mercado Pago · cobro N*. Si el cobro llega antes de que el cliente cree su cuenta, queda guardado y se aplica al
crearla. Al crear la cuenta antes del primer cobro, la tienda queda abierta 2 días hasta que llegue. Cancelar el débito **no cierra la
tienda**: sigue abierta hasta el vencimiento ya pago, y después rige lo que diga el plan (*Cerrar la tienda sola al vencer*).

**Aumentos de precio.** Al editar un plan que ya tienen clientes (`/plataforma/planes`), si cambia el precio, los topes, las funciones de diseño o lo que pasa al vencer,
**no se guarda de entrada**: primero se ve a qué clientes les toca, con lo que pagan hoy, lo que pasarían a pagar y su próximo cobro. En un aumento
se puede **sacar de él** a quien no tenga que pagar más (casilla *Aplicar* sin marcar): conserva lo que paga hoy como **precio fijo**, y los aumentos
que vengan tampoco lo alcanzan hasta que se cambie en su ficha (sección *Precio*) o lo pasen de plan. Al confirmar, el precio nuevo se aplica al
cobro de Mercado Pago de cada cliente alcanzado (`PUT /preapproval/{id}`, vale desde su próximo cobro); si Mercado Pago rechaza el cambio de alguno, el plan igual
se guarda y ese cliente queda listado para reintentar desde su ficha (*Actualizar el cobro a $X*). Una baja se aplica a todos los que no tienen precio fijo.
Y por cada cliente al que algo le cambia (el precio solo si no tiene precio fijo; los topes y el diseño a todos) se le manda un mail por n8n (evento `plan_modificado`).

**Bajas.** Cuando una suscripción se cancela, por el cliente en su panel, por vos desde la ficha o por el propio cliente desde su cuenta de Mercado
Pago, se le manda **una sola vez** un mail (`suscripcion_cancelada`) que dice hasta cuándo sigue activa su tienda (el vencimiento ya pago: si pagó por última vez
el 25 de octubre y cancela el 10 de noviembre, sigue activa hasta el 25 de noviembre) y que puede reactivarla cuando quiera. En su panel el aviso también dice la fecha, y la
pantalla *Suscripción* ofrece **Reactivar mi suscripción**: si todavía le quedan días pagos, el primer cobro se programa para el día en que vencen (`start_date`),
así no se cobra de más ni se interrumpe la tienda; si ya venció, cobra apenas autoriza. El cambio de plan (que da de baja la suscripción anterior a propósito) no manda ese aviso.

**Los clientes que ya existen** contratan, cambian de plan o cancelan en **Cuenta → Pagar o cambiar de plan** (`/admin/suscripcion`).
Al cambiar de plan se crea una suscripción nueva al precio nuevo y, cuando se autoriza, se da de baja la anterior (sin prorrateo). Una
tienda suspendida puede pagar aunque el resto del panel esté en solo lectura. Los planes sin tope de productos (*A medida*) y los que no
se ofrecen no se contratan solos: se consultan por WhatsApp.

**En `/plataforma`.** **Altas** lista a quienes pagaron y todavía no crearon su cuenta (con *Sincronizar* con Mercado Pago y *Reenviar
link por mail*). En la ficha de cada cliente aparece **Suscripción** (estado, próximo cobro, *Sincronizar*, *Cancelar el cobro automático*
y *Reenviar mail de bienvenida*) y el titular de la cuenta.

### Configurar Mercado Pago

1. En [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app) creá una aplicación con tu cuenta (la que va a cobrar).
2. En **Webhooks → Configurar notificaciones** cargá `https://<tu dominio>/webhooks/mercadopago` (una URL para pruebas y otra para producción),
   con los eventos **Planes y suscripciones** (`subscription_preapproval` y `subscription_authorized_payment`). Al guardar te da una
   **clave secreta**.
3. Cargá en el `.env` (en Coolify, como variables de entorno):

```
MP_ACCESS_TOKEN=APP_USR-...      # Credenciales → Access Token (de prueba primero, de producción después)
MP_WEBHOOK_SECRET=...            # la clave secreta del paso 2
URL_TERMINOS=https://...         # opcional: si la ponés, el alta pide aceptar los términos y condiciones
```

4. **Probalo con credenciales de prueba antes de salir a producción**: creá usuarios de prueba (vendedor y comprador) en *Cuentas de prueba*,
   y recorré: elegir plan → pagar → formulario de la cuenta → panel → cancelar. Los tests automáticos usan un Mercado Pago de mentira, así que
   lo que **no** está probado contra el de verdad es: la fórmula exacta de la firma `x-signature` de los webhooks de suscripciones, si
   `payer_email` tiene que coincidir con el email de la cuenta de Mercado Pago de quien paga, y cómo reintenta Mercado Pago ante una tarjeta
   rechazada (la baja llega por webhook y la suscripción queda *cancelada*). Todo eso está en `src/mercadopago.js`, un solo archivo.

### Mails con n8n

La plataforma **no manda mails**: le avisa a un flujo de n8n por webhook y n8n arma y envía el mail. Configurá:

```
N8N_WEBHOOK_URL=https://tu-n8n/webhook/vezza-cuentas   # la URL de producción del nodo Webhook
N8N_WEBHOOK_SECRET=...                                 # un secreto compartido (opcional pero recomendado)
```

Cada aviso es un `POST` con JSON y el secreto en el header `X-Webhook-Secret` (el nodo Webhook de n8n lo valida con *Header Auth*). Si n8n
no está configurado, se cae o responde con error, queda en el log y **no se rompe nada**: el alta y los cobros siguen. El campo `evento` dice
cuál es:

| `evento` | Cuándo | Cuerpo |
| --- | --- | --- |
| `cuenta_creada` | Al crear la cuenta (y desde *Reenviar mail de bienvenida*) | `email`, `nombre`, `apellido`, `tienda: { nombre, url }`, `plan: { nombre, precio }`, `urlPanel` |
| `pago_recibido` | Al confirmarse el pago, mientras no haya creado la cuenta (y desde *Reenviar link por mail*) | `email`, `plan: { nombre, precio }`, `urlCuenta` |
| `plan_modificado` | Al confirmar un cambio de precio, de topes o de funciones de diseño de un plan que tiene clientes (y desde *Actualizar el cobro* en la ficha) | `email`, `nombre`, `tienda: { nombre }`, `plan: { nombre }`, `cambios: [{ etiqueta, antes, despues, cuando }]`, `urlPanel` |
| `suscripcion_cancelada` | Al cancelarse una suscripción (una sola vez por suscripción) | `email`, `nombre`, `apellido`, `tienda: { nombre }`, `plan: { nombre }`, `accesoHasta`, `accesoHastaTexto`, `vencida`, `urlReactivar` |
| `suscripcion_nueva` | Cuando alguien se suscribe a un plan, **para el equipo** (el nodo lo manda a `info@vezzadev.com`, con *Reply-To* al cliente): al confirmarse el pago de una cuenta nueva (aunque todavía no haya completado el formulario), cuando un cliente que ya existe contrata, cambia de plan o reactiva, y al crear la cuenta de una prueba gratis. Una sola vez por suscripción (`suscripciones.aviso_alta_enviado_en`) | `email` (el del cliente), `nombre`, `apellido`, `tienda: { nombre }` (vacío si todavía no creó la cuenta), `plan: { nombre, precio }`, `urlPlataforma` (la ficha del cliente, o la lista si aún no hay tienda) |
| `casilla_clave_provisoria` | Al ponerle una contraseña provisoria a la casilla de mail de una tienda ("olvidé mi contraseña" y al reactivar la tienda; ver [Casilla de mail propia](#casilla-de-mail-propia)) | `email`, `tienda: { nombre }`, `casilla: { direccion }`, `clave`, `urlWebmail`, `urlPanel`, `reactivada` |
| `aviso_tienda` | Pedido nuevo, pago confirmado por Mercado Pago o cambio de un pedido, **para la tienda** (a su casilla, o al email con el que se suscribió). Solo si su plan incluye la casilla | `email`, `tienda: { nombre }`, `tipo` (`pedido_nuevo`, `pedido_pagado` o `pedido_estado`), `titulo`, `mensaje`, `filas: [[etiqueta, valor]]`, `items: [texto]`, `boton`, `url`, `responderA` |
| `clave_restablecer` | Al pedir "olvidé mi clave" del panel con un email que tiene cuenta | `email` (el de la cuenta), `nombre`, `tienda: { nombre }`, `urlRestablecer`, `vigenciaMinutos` |
| `pedido_actualizado` | Al cambiar el estado o el envío de un pedido (y desde *Volver a avisar por mail*), si hay email del comprador | `email`, `cliente: { nombre }`, `tienda: { nombre, url, email, whatsapp }`, `pedido: { numero, url, total, estado }`, `titulo`, `mensaje`, `seguimiento: { empresa, codigo, url, detalle }` o `null` |

**El código del nodo está en el repo:** `n8n/validar-y-armar-mail.js` es el contenido del nodo *Code* "Validar y armar mail" del flujo (valida cada aviso, arma el HTML y el texto del mail y decide el
remitente: `VEZZA Shop` para los mails de la plataforma (incluidos los que van a la tienda, `aviso_tienda` y `clave_restablecer`) y el nombre de la tienda para `pedido_actualizado`, con `Reply-To` al email de contacto de la tienda). Para actualizar el flujo, pegá ese
archivo en el nodo y, en el nodo *Send Email*, poné como remitente `{{ $json.desde }}` y, en las opciones, *Reply To* = `{{ $json.responderA }}`. Lo prueba `test/n8n-mails.test.js` (con los avisos
reales que arma la app), así que si se cambia un aviso, el test avisa si el nodo quedó desactualizado.

`cuenta_creada` es el mail de "tu cuenta está lista" con el link `urlPanel` para entrar a gestionarla; **nunca lleva la clave**.
`pago_recibido` lleva `urlCuenta`, el link para completar el formulario. Un flujo mínimo: *Webhook* (POST, Header Auth) → *Switch* por
`evento` → un nodo *Send Email* (Gmail o SMTP) para cada uno → *Respond to Webhook* con 200.

### Kit de marca y maquetas web

Los clientes cuyo plan incluye la función **Kit de marca y maqueta web** (la traen los puntos de partida Acompañado y A medida) tienen en **Diseño** una card que lleva a `/admin/marca`, con dos pestañas. Con un plan que no la incluye la pantalla se ve
bloqueada (explica qué es y qué planes la incluyen) y nada se guarda ni se pide, aunque se arme el pedido a mano.

- **Kit de marca.** Suben sus **logos y fotos** (JPG, PNG o WEBP de hasta 5 MB; hasta 12 archivos en total y 6 por vez; cada uno se convierte a WebP con miniaturas, como las demás imágenes,
  y los SVG no se aceptan), eligen los **colores** de su marca (el principal, y si quieren un secundario y uno de acento) y cuentan en pocas palabras cómo es: **rubro**, **estilo**
  (moderno, elegante, cálido o audaz), **sobre la marca** y **marcas o páginas que les gusten**. Nada de esto cambia la vidriera: es el material de la maqueta.
- **Maqueta web.** Piden "Armar mi maqueta", esperan unos segundos (la página se actualiza sola) y la ven en una vista previa, en tamaño de computadora o de celular, o en pantalla completa.
  Estados: *generando*, *lista* y *con problemas* (con el motivo, para pedir otra). Se guardan las últimas 5 y se pueden ver o borrar. Es una **maqueta**: no cambia la tienda real hasta que el cliente toca *Usar este diseño*.
- **Usar este diseño.** Con una maqueta lista, el botón pasa la tienda a verse **entera** como la maqueta (con sus productos reales) y desactiva el diseño manual y el dinámico, que quedan guardados para volver
  (ver *Un solo diseño a la vez*). La maqueta en uso se marca **En uso**; si después se vuelve a otro diseño, la pantalla ofrece **Volver a usar tu maqueta**.
- **Ajustar diseño de maqueta.** Con una maqueta lista y el *Diseño dinámico* en el plan, el botón (`POST /admin/marca/maqueta/:id/ajustar`, ver `src/ajustar-maqueta.js`)
  traduce la maqueta al editor **Diseñar** y lo abre: la portada (foto, eslogan y botón al catálogo), la franja que corre, las categorías, los destacados, el catálogo, los tres puntos fuertes, el "sobre", la galería y el cierre
  como bloques; sus colores, la franja, el pie, y la tipografía y las esquinas más parecidas (las tipografías exactas si el plan incluye *Tipografías a elección*). La tienda pasa a
  usar el **diseño dinámico** y desde ahí se cambia todo como cualquier portada. Lo que había en Diseñar queda como **versión anterior** (*Volver a la versión anterior*). Las fotos
  (y el logo, solo si la tienda no tiene) se copian como imágenes de Diseñar; las que sobran después de la portada y el "sobre" forman la galería. Una maqueta sin foto de portada tiene del lado de la imagen una decoración (óvalos y aro): pasa como una imagen con los colores de la marca (`src/decoracion-maqueta.js`), que se cambia por una foto cuando se quiera. Si la maqueta es la que está en uso, parte de lo guardado al usarla.

Límites: una maqueta en camino por tienda (la base rechaza el segundo pedido aunque lleguen a la vez), **3 cada 24 horas** (cuentan las que llegaron a n8n; las que no pudo recibir, no),
y una que n8n nunca entrega pasa a *con problemas* a los 15 minutos. Hace falta al menos un logo o una foto en el kit (o el logo que ya tiene la tienda en Diseño).

La plataforma **no arma la maqueta**: se la pide a un flujo de **n8n**, que redacta los textos con Gemini y arma la página con la marca de la tienda. Configurá:

```
N8N_MAQUETAS_URL=https://tu-n8n/webhook/vezza-shop-maquetas   # la URL de producción del webhook del flujo "VEZZA Shop · Maquetas web"
N8N_MAQUETAS_SECRET=...                                       # opcional: sin él se usa N8N_WEBHOOK_SECRET
```

La dirección tiene que empezar con `https://` y no llevar comillas ni espacios (si lleva comillas o el nombre de la variable de más, se limpian; si igual no es una dirección, se avisa en el log al arrancar y la función queda apagada).
Sin `N8N_MAQUETAS_URL` el kit se puede completar, pero "Armar mi maqueta" queda deshabilitado con un aviso. Si n8n no recibe el pedido (caído, error), el pedido se descarta, no cuenta
para el tope del día y el cliente puede volver a intentarlo.

**Pedido a n8n.** `POST` a `N8N_MAQUETAS_URL` con el secreto en `X-Webhook-Secret` (igual que los mails). n8n tiene que contestar `2xx` enseguida (la plataforma espera 8 segundos) y entregar el
resultado después. Lleva links absolutos que n8n y la IA pueden abrir:

```json
{
  "evento": "maqueta_solicitada",
  "maqueta": { "id": 12, "token": "…", "respuesta": "https://<panel>/webhooks/maquetas/12" },
  "tienda": { "nombre": "Aurora", "url": "https://aurora.vezzashop.com" },
  "marca": { "colores": { "principal": "#7a3b1d", "secundario": "#f4e6dc", "acento": null }, "rubro": "…", "estilo": "calido", "descripcion": "…", "referencias": "…" },
  "archivos": [{ "tipo": "logo", "nombre": "logo.png", "url": "https://<panel>/subidas/3/<uuid>.webp", "miniatura": "https://<panel>/subidas/3/<uuid>-m.webp" }],
  "logoTienda": "https://…" ,
  "catalogo": { "categorias": ["Velas"], "productos": [{ "nombre": "Vela de lavanda", "precio": "$ 12.500", "foto": "https://…-m.webp" }] }
}
```

Las imágenes del kit se sirven como las demás de la tienda: por una dirección con nombre al azar y sin sesión, porque n8n y el navegador de quien mira la maqueta tienen que poder abrirlas (quitar un archivo del kit
lo borra, y las maquetas que ya lo usaban lo muestran roto). **A Gemini solo le llegan textos de la marca** (nombre de la tienda, rubro, estilo, descripción, referencias, colores y los nombres de las categorías y de algunos
productos): ni imágenes, ni links, ni el token.

**Entrega.** n8n manda el resultado a `maqueta.respuesta` (`POST /webhooks/maquetas/:id`, JSON) con el `token` de ese pedido: `{ token, estado: "generando" | "lista" | "error", html, resumen, textos, error }`. `textos` (opcional) son los que escribió la IA
(`anuncio`, `eslogan`, `bajada`, `boton`, `sobreTitulo`, `sobreTexto`, `valores` y `cierre`): el flujo los manda solo cuando de verdad los redactó la IA (los de ejemplo no sirven para una tienda real) y la plataforma los valida y los
recorta a su largo antes de guardarlos; con ellos, la tienda con esa maqueta muestra los mismos textos.
Responde `200 { ok: true }` (con `repetida: true` si es el mismo resultado otra vez, por ejemplo un reintento), `400` mal armado, `401` token que no corresponde (o pedido que no existe: no se puede
averiguar cuáles existen), `409` si la maqueta ya estaba resuelta con otro estado, `413` si pesa más de 1 MB, `422` si el HTML no sirve (la maqueta pasa a *con problemas*) y `429` por demasiados intentos.

Lo que usa la tienda (`src/tema-maqueta.js`) sale siempre de lo que la plataforma ya sabe de esa maqueta (el kit de cuando se pidió, guardado con el pedido, y sus textos), nunca de lo que mande el navegador. Las imágenes se copian
antes de cambiar nada (si algo falla, se borran y la tienda queda como estaba) y el cambio de diseño va en una transacción, con la tienda bloqueada.

Cómo se cuida (`src/maquetas.js`):

- **Token por pedido.** Se genera al azar, viaja una sola vez (en el pedido a n8n) y en la base queda solo su SHA-256. No hay una clave general que sirva para entregar cualquier maqueta: quien no recibió
  el pedido no puede completarlo, y una maqueta resuelta no se pisa.
- **El HTML de afuera nunca se confía.** `limpiarHtml()` lo deja solo con una lista de lo permitido: sin `<script>`, formularios, frames, eventos (`onclick`…), `javascript:`, `@import` ni `url()` que no sean
  imágenes https o de la plataforma; los links solo pueden ser anclas (`#…`), los `<link>` solo de Google Fonts, y siempre queda un documento completo en UTF-8. Lo que no entiende, lo descarta o lo escapa.
- **Se muestra aislada.** En un `<iframe sandbox="">` (sin scripts, formularios ni nada) cuyo contenido se sirve con su propia política: `default-src 'none'`, imágenes solo de la plataforma, estilos y tipografías de Google Fonts,
  `form-action 'none'`, `base-uri 'none'`, `frame-ancestors 'self'` y `sandbox`. Solo la ve la tienda dueña (con sesión), y solo mientras su plan lo incluya.

**El flujo de n8n** está en el repo, para importarlo y para probarlo:

| Archivo | Qué es |
| --- | --- |
| `n8n/maqueta-web.json` | El flujo "VEZZA Shop · Maquetas web", listo para importar (*Workflows → Import from file*). Lo arma `node scripts/armar-flujo-n8n.js` a partir de los dos archivos siguientes. |
| `n8n/maqueta-pedido.js` | Nodo *Code* "Validar y armar el pedido": revisa el pedido (la entrega solo puede ir a `https://<dominio>/webhooks/maquetas/<id>`, nunca a una IP ni a `localhost`) y arma lo que se le pide a la IA, que son solo los datos de la marca: ni el token ni ningún link. |
| `n8n/maqueta-armar.js` | Nodo *Code* "Armar la maqueta": la plantilla de la página (portada con el logo, las fotos y los colores de la marca, categorías, productos, valores, "sobre", galería y pie), con los textos de la IA. Lleva movimiento y efectos **solo con CSS** (la plataforma descarta el JavaScript al limpiar el HTML): portada con fondo que fluye, foto con zoom lento e insignia flotante, franja que corre, apariciones al hacer scroll (donde el navegador lo permite; en los demás la página se ve igual), tarjetas que se levantan, brillos y galería en mosaico. Cada estilo se mueve distinto (moderno, elegante, cálido con rebote y festón, audaz con diagonal y sombras duras) y se apaga todo con `prefers-reduced-motion`. Ojo al tocar el CSS: la limpieza rechaza **todo** el estilo si encuentra `scroll-behavior`, `@import`, `@font-face` o una barra invertida. |

Recorrido: *Webhook* (Header Auth) → *Validar y armar el pedido* → *¿Pedido válido?* → **Responder 202** (enseguida, así la IA no hace esperar a la plataforma) → **Gemini** *Redactar los textos* →
*Armar la maqueta* → *Entregar la maqueta* (con 3 reintentos; si falla, avisa el flujo de errores). **La IA solo escribe los textos**: el diseño es la plantilla, así la maqueta siempre se ve bien, se lee bien
(los colores se ajustan para cumplir contraste 4,5 a 1) y nada de lo que diga la IA puede meter código; si Gemini falla o contesta cualquier cosa, la maqueta sale igual con textos de ejemplo
(el resumen dice si hubo IA). El estilo elegido define las tipografías (Poppins e Inter, Playfair Display y Lato, Nunito o Montserrat) y las formas; si no eligió, se deduce del rubro.

Para ponerlo en marcha:

1. Importá `n8n/maqueta-web.json` y elegí las credenciales: en el nodo *Webhook*, la de *Header Auth* con el nombre `X-Webhook-Secret` y el mismo valor que `N8N_WEBHOOK_SECRET`; en *Redactar los textos*, la de Google Gemini
   (el modelo está en `scripts/armar-flujo-n8n.js`, `MODELO_DE_GEMINI`).
2. Recomendado: en `n8n/maqueta-pedido.js` escribí tu dominio del panel en `DOMINIO_DE_LA_PLATAFORMA` y corré `node scripts/armar-flujo-n8n.js`, así la entrega no puede ir a ningún otro lado.
3. Activá el flujo y poné su URL de producción en `N8N_MAQUETAS_URL`.

Para cambiar cómo se ve la maqueta (o lo que se le pide a la IA) se edita el archivo del nodo, se corre `node scripts/armar-flujo-n8n.js` y se pega en n8n (o se vuelve a importar). Lo prueba `test/kit-de-marca.test.js`
(el panel, el pedido a un n8n de mentira, la entrega y la limpieza del HTML con entradas hostiles) y `test/n8n-maqueta.test.js` (los dos nodos con los pedidos reales de la plataforma, el contraste de cualquier paleta,
que la maqueta pase la limpieza sin perder nada, la entrega de punta a punta y que `n8n/maqueta-web.json` esté al día).

### Casilla de mail propia

Los clientes cuyo plan incluye la función **Casilla de mail propia** (la tildás en `/plataforma/planes`) reciben una casilla con el nombre de su tienda, por ejemplo **camisetas@vezzadev.com**, creada en **Hostinger Email**. La plataforma no habla con Hostinger: le avisa a un flujo de **n8n** ("VEZZA Shop · Casillas") y n8n llama a la API de Hostinger.

- **Cuándo se crea.** Al terminar el alta de una cuenta nueva desde la landing con un plan que la incluye (las tiendas que das de alta a mano o con el script la piden ellas desde Cuenta), sin esperar y sin romper el alta (si algo falla, la tienda queda sin casilla y el cliente la pide después desde **Cuenta → Casilla de mail**). Un cliente que cambia a un plan que la incluye también la pide ahí.
- **El nombre** sale del link de la tienda **sin guiones**: `tienda-de-futbol` → `tiendadefutbol@vezzadev.com`. Los reservados (`info`, `admin`, `postmaster`, `abuse`, `soporte`...) llevan `tienda` al final: `infotienda@`. Una dirección que ya tiene otra tienda se rechaza (también la que solo difiere en los guiones: `mi-tienda` y `mitienda` dan la misma). Las casillas que ya se habían creado con guiones conservan su dirección.
- **Avisos de lo que pasa en la tienda.** Las tiendas con un plan que incluye la función reciben por mail, **en su casilla** (o en el email con el que se suscribieron mientras la casilla no está activa), un aviso por cada **pedido nuevo** (comprador, productos, entrega, pago, total y el **mensaje que dejó al comprar**; al responder ese mail le escribís directo al comprador), por cada **pago confirmado** de Mercado Pago y por cada **cambio de estado** (estado, envío, cancelación). Evento `aviso_tienda` (ver [Mails con n8n](#mails-con-n8n)); lógica en `src/avisos-tienda.js`. Un aviso que no sale nunca rompe la compra ni el cambio que lo causó. Hoy la plataforma no tiene mensajes entre comprador y tienda: lo que el comprador escribe en "Notas" al comprar viaja en el mail del pedido nuevo.
- **Olvidé mi clave del panel.** El login tiene "¿Olvidaste tu clave?" (`/admin/olvide`): se escribe el email de la cuenta y llega un link para elegir una clave nueva **a ese mismo email** (el de la cuenta), aunque la tienda tenga casilla propia: la casilla puede ser justo a lo que no se puede entrar. Siempre la misma respuesta, exista o no la cuenta (el mail sale después de contestar). El link tiene 256 bits al azar, en la base queda solo su SHA-256 (tabla `restablecer_claves`), vale 1 hora, sirve una vez, pedir otro anula el anterior, hasta 3 por hora y por cuenta (y 10 por hora por IP), y al usarlo se cierran las sesiones abiertas de esa cuenta. Evento `clave_restablecer`; lógica en `src/restablecer-clave.js`.
- **La contraseña** la genera la plataforma (18 caracteres, con mayúscula, minúscula, número y símbolo) y se le muestra al cliente **una sola vez** en su panel, con botón de copiar. En la base solo queda cifrada (`src/secretos.js`, igual que los tokens de Mercado Pago) y se borra al mostrarla, o a la semana si nadie la vio.
- **Olvidé la contraseña.** En **Cuenta → Casilla de mail**, "Olvidé la contraseña de mi casilla": n8n le pone una **provisoria** a la casilla y le llega por mail al **email con el que se suscribió** (no a la casilla), con el link al webmail (`https://mail.hostinger.com`). Después la cambia desde su casilla. Si el mail no sale, la provisoria se muestra una vez en el panel para que no se pierda. Hasta 6 pedidos por hora y por tienda.
- **Suspender y reactivar.** Cuando suspendés a un cliente desde `/plataforma`, su casilla queda **sin acceso pero con todos sus mails guardados** (Hostinger no documenta un "suspender": se la deja con una contraseña al azar que nadie conoce, y no se guarda). Al reactivar el cliente, la casilla vuelve con una provisoria que le llega por mail. **No se borra nunca sola.** *Hoy esto lo dispara solo la suspensión manual*: el vencimiento del acceso no suspende la casilla (no hay un proceso que corra solo).
- **Una acción por vez** por tienda; si n8n no contesta en 15 minutos se da por fallida y se puede volver a pedir.

Configurá (en Coolify):

```
N8N_CASILLAS_URL=https://tu-n8n/webhook/vezza-shop-casillas   # la URL de producción del webhook del flujo "VEZZA Shop · Casillas"
N8N_CASILLAS_SECRET=...                                       # opcional: sin él se usa N8N_WEBHOOK_SECRET
CASILLAS_DOMINIO=vezzadev.com                                 # opcional: el dominio de las direcciones (por defecto vezzadev.com); tiene que tener Hostinger Email
```

Sin `N8N_CASILLAS_URL` no se crean casillas y la pantalla lo dice.

**Pedido a n8n.** `POST` a `N8N_CASILLAS_URL` con el secreto en `X-Webhook-Secret` (igual que los mails). n8n contesta `2xx` enseguida (la plataforma espera 8 segundos) y entrega el resultado después:

```json
{
  "evento": "casilla_pedida",
  "accion": "crear",
  "casilla": { "id": 12, "token": "…", "respuesta": "https://<panel>/webhooks/casillas/12" },
  "usuario": "camisetas", "dominio": "vezzadev.com", "direccion": "camisetas@vezzadev.com",
  "clave": "…", "buzonId": ""
}
```

`accion` es `crear`, `clave` (olvidé la contraseña), `suspender` o `reactivar`; las tres últimas son cambiar la contraseña de la casilla (`buzonId` es su id en Hostinger). **Entrega:** `POST` a `casilla.respuesta` (`/webhooks/casillas/:id`) con el `token` de ese pedido: `{ token, ok: true | false, buzonId?, error? }`. Responde `200`, `400` (mal armado), `401` (token que no corresponde, o una tienda sin casilla), `409` (no había nada en camino), `413` o `429`. Cuando la acción es `clave` o `reactivar` y sale bien, la plataforma manda el mail `casilla_clave_provisoria` por el flujo de mails (ver [Mails con n8n](#mails-con-n8n)); es el **único** mail que lleva una contraseña.

Cómo se cuida (`src/casillas.js`): el token de cada acción viaja una sola vez y en la base queda su SHA-256 (quien no recibió el pedido no puede resolverlo; se usa una sola vez); la contraseña nunca queda en claro; `GET`/lecturas nunca devuelven la clave; y **el flujo de n8n no guarda sus ejecuciones** (el aviso lleva una contraseña y n8n la guardaría con el resto).

**Qué tenés que hacer vos, una sola vez:**

1. En Hostinger (hPanel → Perfil → API) creá un **token de API**. En n8n, creá una credencial **Header Auth** llamada "Hostinger API" con *Name* `Authorization` y *Value* `Bearer <tu token>`.
2. Importá `n8n/casillas.json` (o usá el flujo "VEZZA Shop · Casillas", que ya está creado e **inactivo**) y elegí esa credencial en los tres nodos que hablan con Hostinger (*Crear casilla*, *Buscar la casilla* y *Cambiar la clave*). En el nodo *Pedido de VEZZA Shop*, la de *Header Auth* con el secreto del webhook.
3. En el nodo *Validar el pedido* escribí `ID_DEL_PEDIDO_DE_CORREO`: el id de tu pedido de Hostinger Email (`GET https://developers.hostinger.com/api/mail/v1/orders` con tu token). Opcional: tu dominio del panel en `DOMINIO_DE_LA_PLATAFORMA` y el de las casillas en `DOMINIO_DE_LAS_CASILLAS`, para que el flujo no pueda usarse con otro.
4. Activá el flujo y poné su URL de producción en `N8N_CASILLAS_URL`.
5. Tildá **Casilla de mail propia** en los planes que la traigan, y probalo con una tienda de prueba antes de ofrecerlo (ver el punto 9 de `FALTANTES.md`: la API de Hostinger no está probada contra la cuenta real).

El código de los tres nodos está en el repo (`n8n/casillas-pedido.js`, `casillas-elegir.js` y `casillas-respuesta.js`); `node scripts/armar-flujo-casillas.js` arma `n8n/casillas.json` con ellos. Lo prueban `test/casillas.test.js` (el nombre, las contraseñas, los estados, el token, el vencimiento y el recorrido completo por el panel con un n8n de mentira), `test/n8n-casillas.test.js` (los nodos con los pedidos reales de la plataforma, el flujo y el mail de la provisoria) y el alta en `test/suscribirse.test.js`.

## Logo de Vezza

La firma "Desarrollado por VEZZA" aparece en la pantalla de ingreso y en el menú de la plataforma (donde además es el
logo de la administración), en el ingreso y el menú de cada panel de tienda y en el pie de cada vidriera. La pestaña del
navegador de los paneles usa el ícono `/vezza/icono.svg`.

Los archivos están en `src/publico/vezza/`: `logo.svg` (símbolo y nombre), `marca.svg` (solo el símbolo), sus versiones
`*-oscuro.svg` / `*-oscura.svg` para fondos oscuros (para usar afuera de la app, por ejemplo en un mail) e `icono.svg`.
Están trazados a partir del PNG original del logo (`imgs/vezza-logo.png` del repo `vezza`) y coinciden con él en más de un 99 % de
los píxeles. Dentro de la app el SVG se incrusta con `vezza()` (`src/util/vezza.js`) y toma los colores del CSS (`--vezza-tinta` y
`--vezza-acento`), así que sigue solo el modo claro u oscuro. Para cambiar el logo se reemplazan esos SVG, con el negro
`#13121a` y el índigo `#3b2ee4` como únicos colores; el helper los reemplaza por los del tema.

## Imágenes

Los clientes suben fotos de hasta 5 MB (JPG, PNG o WEBP; las de cámara pesan 2 a 5 MB y miden 4000 a 6000 px de lado).
Para que la tienda cargue rápido **no se guarda el original**: cada subida se convierte con `sharp` a WebP, se endereza
según la orientación de la cámara (EXIF) y se descartan los metadatos, como la ubicación. Se guardan en
`<DIR_SUBIDAS>/<tiendaId>/` y se sirven en `/subidas/<tiendaId>/<archivo>`:

| Imagen | Archivos | Medidas |
|---|---|---|
| Foto de producto | `<uuid>.webp` · `<uuid>-m.webp` · `<uuid>-s.webp` | 1600 px de ancho (la que se abre al ampliar) · 540 px (grilla y ficha) · 128 px (carrito, buscador, tira de fotos) |
| Banner | `<uuid>.webp` | recortado a la proporción de la tienda: hasta 1200 px de ancho (800 px el de celular) |
| Logo | `<uuid>.webp` | hasta 504 × 112 px: el doble del tamaño más grande que se puede elegir en Diseño (56 px de alto) |

La base de datos sigue guardando un solo nombre (el de la versión grande, `archivo` / `logo` / `imagen`); las miniaturas
se encuentran por nombre. En la vidriera, las grillas usan las miniaturas, la ficha usa `srcset` (mediana o grande según la
pantalla) y la versión grande solo se baja al tocar una foto para ampliarla. La segunda foto de cada tarjeta (la que aparece al
pasar el mouse) no se descarga hasta el primer hover. Todos los `<img>` llevan `width` y `height` para que la página no salte.

**Imágenes subidas antes de este formato.** Siguen funcionando: si falta una miniatura, `/subidas` redirige al original
(con caché corta). Para convertirlas, dentro del contenedor (Terminal de Coolify):

```bash
npm run migrar-imagenes -- --dry-run   # muestra qué haría, sin escribir nada
npm run migrar-imagenes                # convierte todas las tiendas (o --tienda 3 para una sola)
```

- No borra nada: los originales quedan donde están. Cuando verifiques que todo se ve bien, `--mover-originales` los
  pasa a `data/subidas-originales/` (o a la carpeta de `--respaldo <carpeta>`) para ocupar menos lugar en `/subidas`.
- Se puede correr varias veces: lo ya convertido se saltea, y si se corta a la mitad se completa en la siguiente.
- La base solo cambia cuando los archivos nuevos ya están escritos, así que la tienda sigue andando mientras corre.
- Antes de convertir completa la huella de las fotos que no tenían, para que la carga masiva siga sin repetir fotos.
- Informa los archivos que la base usa pero ya no existen en disco (y sale con código 2 si hay alguno).

**Compresión y caché.** La app comprime con gzip o brotli el HTML, CSS, JS y JSON (`compression`), y sirve `/subidas`
con `Cache-Control: public, max-age=31536000, immutable`: los nombres llevan un UUID y nunca se reutilizan. Las imágenes
WebP no se vuelven a comprimir. El repo no trae configuración de Nginx: en Coolify el proxy es Traefik, que no hace falta
tocar. Para comprobarlo en producción:

```bash
curl -sI -H 'Accept-Encoding: br, gzip' https://tienda.ejemplo.com/tienda.css | grep -i 'content-encoding\|cache-control'
curl -sI https://tienda.ejemplo.com/subidas/1/<archivo>.webp | grep -i 'cache-control'
```

## Publicar en Coolify

El repo trae un `Dockerfile` (Node 24 Alpine, corre sin root y responde `ok` en `/salud` para el chequeo de
salud). En los ejemplos el dominio es `vezzashop.com`: cambialo por el tuyo.

1. **DNS:** dos registros `A`, `vezzashop.com` y `*.vezzashop.com`, con la IP del servidor. Si usás Cloudflare,
   dejalos en **solo DNS** (nube gris). Con el proxy de Cloudflare todas las visitas llegan con la IP de
   Cloudflare y el límite de pedidos por IP del checkout las cuenta juntas.
2. **Certificado comodín (una sola vez por servidor):** el certificado de `*.vezzashop.com` solo se consigue con el
   DNS challenge. Seguí la guía de Coolify
   ([DNS challenge](https://coolify.io/docs/knowledge-base/proxy/traefik/dns-challenge) y
   [certificados comodín](https://coolify.io/docs/core/networking/proxy/traefik/wildcard-certs)): token de la API
   de tu DNS en **Servers → Proxy → Configuration**, **Restart Proxy**, y una *Dynamic Configuration* que pida
   `vezzashop.com` con `*.vezzashop.com` como SAN.
3. **Base de datos:** **+ New → Database → PostgreSQL** (versión 16 o más nueva) en el mismo proyecto y servidor.
   Dejá las opciones por defecto, iniciala y copiá la **Postgres URL (internal)**: es el valor de `DATABASE_URL` del paso 6.
   Después, en la pestaña **Backups** del recurso, programá copias automáticas (idealmente a un S3 externo).
4. **Nueva aplicación:** **+ New → Public Repository**, URL `https://github.com/valentinomezzavilla/vezzashop`,
   rama `master`, **Build Pack: Dockerfile**, **Ports Exposes: `3000`**. Si el repo pasa a ser privado,
   usá **Private Repository (with GitHub App)**.
5. **Domains:** `https://vezzashop.com` (el panel).
6. **Environment Variables:**
   - `SECRETO_SESION`: generalo con el comando de [Configuración](#configuración). No lo marques como
     variable de build.
   - `DOMINIO=vezzashop.com`
   - `DOMINIO_TIENDAS` (opcional): el dominio donde viven las tiendas, si no es el mismo del panel. Por ejemplo
     `DOMINIO=tiendas.vezzadev.com` y `DOMINIO_TIENDAS=vezzadev.com` dan el panel en `tiendas.vezzadev.com` y las
     tiendas en `<nombre>.vezzadev.com`. Los nombres `www`, `admin`, `panel`, `api`, `app`, `mail`, `tiendas` y
     `coolify` no se pueden usar como tienda.
   - `DATABASE_URL`: la **Postgres URL (internal)** del recurso del paso 3. Si la base y la aplicación están en el
     mismo servidor de Coolify, usá la interna (no sale a internet).
   - `NODE_ENV=production` y `PUERTO=3000` ya vienen en la imagen.
7. **Persistent Storage → + Add → Volume Mount**, destino **`/app/data`**. Ahí van las imágenes y los Excel
   pendientes. **Sin el volumen, cada deploy borra las imágenes subidas.**
8. **Healthcheck:** activalo con path `/salud` y puerto `3000`.
9. **Subdominios de las tiendas:** el campo Domains no alcanza para `*.vezzashop.com`. Guardá una vez para
   que Coolify genere las etiquetas y destildá **Readonly labels**. Después agregá al final de
   **Container Labels** (Traefik v3, el de las instalaciones nuevas):

   ```ini
   traefik.http.middlewares.redirect-to-https.redirectscheme.scheme=https
   traefik.http.routers.tiendas-http.rule=HostRegexp(`^[a-z0-9-]+\.vezzashop\.com$`)
   traefik.http.routers.tiendas-http.entryPoints=http
   traefik.http.routers.tiendas-http.middlewares=redirect-to-https
   traefik.http.routers.tiendas-http.service=tiendas
   traefik.http.routers.tiendas-https.rule=HostRegexp(`^[a-z0-9-]+\.vezzashop\.com$`)
   traefik.http.routers.tiendas-https.entryPoints=https
   traefik.http.routers.tiendas-https.tls=true
   traefik.http.routers.tiendas-https.tls.certresolver=letsencrypt
   traefik.http.routers.tiendas-https.service=tiendas
   traefik.http.services.tiendas.loadbalancer.server.port=3000
   ```

   Con las etiquetas en manual, Coolify ya no las actualiza solo: si cambiás el dominio, revisalas a mano.
10. **Deploy.** Después, en la **Terminal** de la aplicación, creá la primera tienda:
   `npm run crear-tienda -- --nombre "Mi Tienda" --email duenio@ejemplo.com`.
11. Probá `https://vezzashop.com/admin` y el subdominio de la tienda. Entrá siempre por **https**: en
    producción la cookie de sesión solo viaja por HTTPS, y por http el login no anda.

Para desplegar solo con cada push a `master`: con la GitHub App es automático; con repo público, copiá la
URL de la pestaña **Webhooks** de la aplicación en GitHub (Settings → Webhooks). Si no, usá **Redeploy**.
Las migraciones de la base se aplican solas al arrancar.

## Estructura

```
src/
  servidor.js            arranque
  app.js                 Express: sesiones, vistas, rutas
  config.js              lectura del .env
  db.js                  PostgreSQL (pg en producción, PGlite en desarrollo y tests) + migraciones (src/migraciones/*.sql)
  tiendas.js             alta de tiendas y login
  claves.js              hash de claves (scrypt)
  csrf.js                protección de formularios
  almacen-sesiones.js    sesiones guardadas en la base de datos
  productos.js           productos desde el panel: listado, validación, guardado y fotos
  categorias.js          árbol de categorías del panel, alta, edición y borrado
  inicio.js              datos del tablero de Inicio
  dashboard.js           estadísticas del Dashboard: períodos y consultas de ventas, pedidos, clientes, productos y stock
  dashboard-vista.js     links de cada período y panel, y los gráficos ya armados para las vistas
  vidriera.js            consultas de la vidriera pública
  diseno.js              ajustes de diseño de cada tienda y banners
  portada.js             la portada como lista de bloques: el catálogo de bloques, la limpieza de cada campo, los colores de cada bloque y la validación (lo comparten la vidriera y el editor)
  diseno-editor.js       lo que se cambia desde Diseñar además de los bloques (colores, letra, cabecera, franja, pie, catálogo): el esquema de cada campo y su validación (reusa la de Diseño)
  portada-editor.js      guardar lo que arma el cliente en Diseñar (bloques y estilo), la versión anterior y las imágenes (de los bloques y el logo)
  plantillas-diseno.js   las plantillas de Diseñar (portadas enteras por rubro) y las combinaciones de colores
  instrucciones-ia.js     INSTRUCCIONES-IA.md de la plantilla: reglas, método, mapa de clases y variables de la tienda para una IA
  plantilla-css.js       "Descargar plantilla": el HTML de la tienda en un .zip para escribir el CSS propio contra él
  recursos-css.js        imágenes y tipografías que sube la tienda para su CSS propio (validación por contenido, listado y borrado)
  diseno-por-plan.js     funciones de diseño de cada plan (colores, portada, CSS propio, dominio...) y sus puntos de partida (esencial, acompañado, a medida): qué puede personalizar cada plan, validaciones y el estilo que se genera
  dominios-propios.js    dominio propio de una tienda: validar, pedir, verificar el DNS, activar
  pagos.js               formas de entrega y de pago (Envíos y pagos)
  secretos.js            cifrado (AES-256-GCM) de los tokens de Mercado Pago de cada tienda
  mercadopago-tiendas.js cliente de Mercado Pago con el token de una tienda: OAuth, armar el pago y consultarlo
  tienda-mercadopago.js  la conexión de cada tienda con su cuenta: guardar (cifrado), renovar el token y desconectar
  cobros-mp.js           cobrar un pedido con Mercado Pago: armar el pago, comprobarlo y pasar el pedido a Pagado
  comisiones-mp.js       cuánto cobra Mercado Pago y cuánto le queda a la tienda (el código vive en publico/comisiones-mp.js)
  pedidos.js             checkout: totales, validación, crear el pedido; pedidos del panel
  estados-pedido.js      los estados de un pedido y cómo se llaman (para el negocio y para el comprador)
  envios.js              envío de los pedidos a domicilio: pasos, empresas, historial, línea de tiempo y avisos al comprador
  imagenes.js            imágenes subidas: conversión a WebP, miniaturas y medidas
  landing.js             datos de la landing: tarjetas de planes y precios para Google (la vista es vistas/landing.ejs)
  suscripciones.js       suscripciones a los planes: contratar, cobros, crear la cuenta después de pagar, cancelar y reactivar
  cambios-de-plan.js     cambios en un plan con clientes: qué cambió, aumentos con excepciones (precio fijo), Mercado Pago y avisos
  mercadopago.js         cliente de la API de Mercado Pago y validación de la firma de los webhooks
  notificaciones.js      avisos a n8n (el flujo que manda los mails de alta)
  marca.js               kit de marca (función del plan): colores y datos de la marca, y los logos y fotos que sube el cliente
  maquetas.js            maquetas web: pedido a n8n con su token, entrega (el HTML y los textos de la IA), límites, y la limpieza del HTML que entrega n8n
  diseno-activo.js       un solo diseño a la vez (manual, dinámico o maqueta): cuál se usa, cambiar de uno a otro y guardar el que se deja
  tema-maqueta.js        la tienda con el diseño de una maqueta: usarla (copias de sus imágenes), sus colores y su letra (los de n8n) y los textos de la portada
  plataforma.js          superadmin: cuentas, planes y clientes (alta, cobro, suspensión)
  estado.js              si una tienda está abierta o cerrada (suspensión a mano o cierre al vencer)
  limites.js             topes del plan de cada tienda, uso y estado de cobro
  migrar-imagenes.js     convierte al formato nuevo las imágenes subidas antes (lo usa scripts/migrar-imagenes.js)
  util/dominios.js       qué tienda corresponde a cada subdominio
  importacion/
    valores.js           interpreta celdas (precios, números, sí/no)
    interpretar.js       planilla -> productos con variantes + errores por fila
    aplicar.js           cruza con la base y guarda (todo o nada)
    leer-excel.js        lectura del .xlsx
    plantilla.js         plantilla descargable
    fotos-excel.js       fotos pegadas en el .xlsx (flotantes y colocadas en celda)
    descargar.js         descarga de fotos por link, solo a direcciones públicas
    fotos.js             fotos de cada fila y de cada producto, huellas
    pendiente.js         carpeta de la importación que espera confirmación
  rutas/admin.js         panel /admin: login, carga masiva y diseño
  rutas/admin-tienda.js  panel /admin: inicio, dashboard, productos, fotos, categorías y cuenta
  rutas/admin-pedidos.js panel /admin: pedidos, y envíos y pagos
  rutas/tienda.js        vidriera (catálogo, destacados, categorías, ficha, checkout y pedido)
  rutas/plataforma.js    panel /plataforma del administrador de la plataforma
  rutas/suscribirse.js   alta pública: elegir plan, pagar y crear la cuenta (/suscribirse)
  rutas/admin-suscripcion.js  panel /admin: la suscripción del cliente a su plan
  rutas/admin-marca.js   panel /admin: kit de marca y maqueta web
  rutas/admin-disenar.js panel /admin: Diseñar, el editor de la página (guardar, versión anterior, imágenes, banners y vista previa)
  rutas/webhooks.js      avisos de Mercado Pago (/webhooks/mercadopago y /webhooks/mercadopago/tienda/:id) y la entrega de las maquetas (/webhooks/maquetas/:id)
  util/iconos.js         íconos SVG de las vistas
  util/grafico.js        cuentas de los gráficos de columnas (alturas y ejes); el dibujo es HTML y CSS en vistas/parciales/dashboard/
  util/vezza.js          logo y firma de Vezza (SVG de publico/vezza/ incrustado en las vistas)
  vistas/                pantallas (EJS): admin/, tienda/ y parciales/
  publico/               CSS y scripts del panel (admin.js) y de la vidriera (tienda.js)
scripts/crear-tienda.js
scripts/crear-superadmin.js
scripts/cargar-planes.js
scripts/migrar-imagenes.js
scripts/armar-flujo-n8n.js   arma n8n/maqueta-web.json a partir del código de los nodos
scripts/armar-flujo-casillas.js   arma n8n/casillas.json a partir del código de los nodos
n8n/                     lo que vive en n8n: el nodo de los mails y los flujos de las maquetas web y de las casillas de mail (nodos Code y flujos importables)
test/                    tests (node:test)
```

## Qué falta

Etapas siguientes, en orden sugerido:

1. Cancelar solos los pedidos de Mercado Pago que no se pagan (hoy reservan el stock hasta que la tienda los cancela) y devolver el
   dinero desde la plataforma (hoy el reembolso se hace desde Mercado Pago).
2. Avisos por email: a la tienda cuando entra un pedido y al comprador con el detalle al hacerlo (los cambios de estado y de envío ya le llegan por mail y por WhatsApp;
   hoy la tienda se entera de un pedido nuevo por el contador del panel).
3. Cotizar envíos con Correo Argentino / Andreani según el código postal (hoy: costo fijo, precio por provincia cargado a mano en el panel, o "a coordinar").
4. Que el dominio propio se agregue solo en Coolify (hoy lo hacés a mano, ver [Dominio propio](#dominio-propio)) y un aviso por mail cuando un cliente pide o verifica el suyo.
5. Páginas institucionales (cambios, cómo comprar), botón de arrepentimiento, SEO, píxel de Meta y GA4.
6. Foto por color en las variantes.
7. Visitas a la tienda y tasa de conversión en el Dashboard: hoy la vidriera no registra visitas, así que el Dashboard solo
   cuenta lo que pasa desde el pedido en adelante.
8. Para producción: límite de intentos de login en el panel de cada tienda (el de `/plataforma` ya lo tiene), que cada dueño
   recupere su clave solo (hoy se la genera el administrador desde `/plataforma`), cerrar otras sesiones al cambiar la clave,
   programar las copias de seguridad de la base en Coolify (pestaña Backups del recurso PostgreSQL).
