# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **El dueño del negocio** (usuario principal del panel `/admin`): dueño de un negocio chico de Argentina, sin equipo técnico. Carga productos (a mano o con una planilla de Excel), recibe pedidos, cobra (Mercado Pago, transferencia o efectivo) y habla con sus clientes por WhatsApp. Usa el panel a diario, desde la computadora y desde el celular. También es quien decide contratar.
- **El comprador** (usuario principal de la vidriera, la tienda pública de cada cliente): mira productos, arma el carrito y en el checkout elige cómo recibir el pedido y cómo pagar. Para este rediseño pesa igual que el dueño (confirmado).
- **Quien administra la plataforma** (`/plataforma`): da de alta clientes y planes. No es el foco de este rediseño, pero comparte hoja de estilos con el panel del dueño.

## Product Purpose

Plataforma propia de tiendas online multi-cliente: cada cliente tiene su tienda en su propio subdominio, su panel en `/admin` y un checkout donde el pedido llega al panel. El dueño puede conectar su cuenta de Mercado Pago para que el cliente pague en el momento y el pedido pase a Pagado solo.

Éxito, según lo que la propia landing promete: que el dueño empiece rápido, no dependa de nadie, vea su tienda como su marca, venda más y siga siendo dueño de su plata; y que el comprador termine su compra sin fricción.

## Positioning

Sin confirmar frente a otros constructores de tiendas. Lo que el producto ya hace y el README documenta: la tienda toma la identidad de cada dueño (Diseño manual, Diseñar dinámico con bloques, kit de marca y maqueta), carga masiva desde Excel con variantes, Mercado Pago por tienda y pensado para Argentina.

## Operating Context

- Argentina: precios en pesos con formato es-AR, días y horas en UTC−3, provincias y ciudades, teléfonos comparados por sus últimos 10 dígitos, WhatsApp como canal con el cliente.
- Cada tienda vive en su subdominio (y en un dominio propio, con el plan que lo incluye); el link es lo que el dueño comparte para vender.
- El panel y la vidriera tienen diseño propio para el celular: el panel con una barra de accesos abajo y el menú como panel lateral; la vidriera con galería de borde a borde, carrito como hoja y barra de compra fija.
- Los dueños contratan por planes (suscripción) y cada plan incluye por función lo que se puede cambiar del diseño; lo que no incluye se ve bloqueado.

## Capabilities and Constraints

- Stack existente: Node ≥ 22, Express 5, vistas EJS renderizadas en el servidor, CSS propio sin framework (`src/publico/admin.css` para el panel y la plataforma, `src/publico/tienda.css` para la vidriera), JavaScript del navegador sin dependencias y PostgreSQL (PGlite en desarrollo y en los tests). La suite (`npm test`) tiene 780 tests.
- **La vidriera es un diseño base que cada tienda pisa.** El servidor suma a su hoja de estilos variables CSS por tienda (colores, letra, esquinas, productos por fila, ancho de la página, proporción de la foto, etc.) desde `ajustes_tienda`; las portadas armadas en Diseñar y las maquetas (`src/tema-maqueta.js`) también. Esas variables y los ajustes guardados (en el diseño manual, el dinámico y el de maqueta) son el contrato con lo que cada dueño ya eligió.
- El editor Diseñar dibuja bocetos con esas mismas variables (`--pv-*`, `src/publico/disenar/tema.js`): lo que cambie en la vidriera tiene que poder seguirse ahí.
- El panel del dueño y `/plataforma` comparten `admin.css` y los parciales, con tema claro y oscuro de los mismos tokens (lo controla `test/apariencia.test.js`).
- Los tests fijan textos, rutas, HTML y algunas reglas de CSS: solo cambian si cambia lo que fijan.
- Sin decidir: si `/plataforma` entra en el rediseño porque comparte hoja de estilos con el panel.

## Brand Commitments

- **Vezza**: su logo (`src/publico/vezza/`) y su índigo de marca se conservan (confirmado). Firma el pie del menú del panel y el pie de cada vidriera.
- **Lo que eligió cada tienda** (colores, letra, esquinas, portada y bloques, kit de marca) se conserva y manda sobre cualquier diseño base (confirmado).
- **Textos, rutas y comportamiento** se conservan: el rediseño cambia cómo se ve, no lo que dice ni lo que hace cada pantalla (confirmado).
- **El panel del dueño se ejecuta como el estándar de la categoría, sin ironía**, con la vara de calidad de Shopify Admin, Tiendanube, Stripe Dashboard y Mercado Pago (elegido por el usuario al rediseñar el panel). Esa decisión es solo del panel: la vidriera se decide aparte.
- Voz del producto: español rioplatense con voseo ("cargá", "necesitás", "compartís").

## Evidence on Hand

- Qué hace cada parte del producto: `README.md`. Sistema de diseño vigente del panel y de la vidriera: `docs/sistema-de-diseno.md`.
- Activos de marca: `src/publico/vezza/` (ícono, logo y marca, en versión clara y oscura).
- Una suite de 780 tests que fija el comportamiento.
- Ausencias: no se encontraron testimonios, casos de clientes ni cifras reales en la landing. No inventarlos.

## Product Principles

1. El dueño y el comprador pesan lo mismo: el panel y la vidriera se diseñan con igual prioridad.
2. Lo que cada dueño ya configuró manda sobre el diseño base de la vidriera.
3. Un rediseño cambia el aspecto, no lo que el producto dice ni lo que hace: textos, rutas y comportamiento se conservan.
4. La marca es una: el logo y el índigo de Vezza no se reemplazan.

## Accessibility & Inclusion

- Los pares de texto del panel cumplen contraste AA (regla vigente en `docs/sistema-de-diseno.md`); la vidriera exige un contraste mínimo de 4,5 a 1 a los colores que elige cada dueño.
- En el celular, campos de 44 px y objetivos táctiles de 40 a 44 px como mínimo.
- Todo movimiento respeta "reducir movimiento" del sistema y nada se mueve solo en bucle (regla de `docs/sistema-de-diseno.md`).
