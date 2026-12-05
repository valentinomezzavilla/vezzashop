GOAL:    Historia vertical de 15s para Instagram Stories donde un comerciante ve una fila de Excel convertirse en una venta cobrada con Mercado Pago en VEZZA Shop.
OUTPUT:  HyperFrames, 1080 x 1920 (portrait 9:16), 30 fps
TIME:    15.0 s x 30 fps = 450 frames
LOOK:    ground #F5F3EE (crema VEZZA) y #FBFAF7 (papel), tinta #15131C, acento #3D2FE0, estado Pagado #146C43 sobre #DCFCE7;
         tipografía vertical ampliada: Manrope 800 (58px–76px), Sora 600/700 (30px–34px), todo texto >= 30px;
         zona segura vertical estricta: contenido entre y=[296px, 1240px] y x=[120px, 776px] (deja libre la barra superior de Stories y el tercio inferior para el Sticker de Enlace de Instagram).
OBJECTS: 1) Tarjeta vertical de fila Excel (NB-101 · Remera Nube · $ 20.900) bajando a "Revisar archivo";
         2) Teléfono vertical real (tienda-producto-movil.webp / tienda-movil.webp) en nube-studio.vezzashop.com;
         3) Tarjeta de pedido #7 pasando de "• Nuevo" a "✓ Pagado" con Mercado Pago;
         4) Cierre vertical VEZZA Shop (logo.svg + "Probá 7 días gratis" + "vezzashop.com").
MOTION:  vertical-first: entradas apiladas con expo.out (0.34s), morph vertical (0.40s power3.inOut), 4 escenas ágiles de 3.6s–4.0s.
SHOTS:
  - h1-s1 [0.0s–3.6s]: Fila Excel NB-101 en pantalla desde frame 0 -> baja a Carga masiva -> "12 productos listos".
  - h1-s2 [3.6s–7.4s]: Se abre la vidriera móvil real nube-studio.vezzashop.com con talles y colores al día.
  - h1-s3 [7.4s–11.4s]: Entra el Pedido #7 al panel y pasa solo de "• Nuevo" a "✓ Pagado" con Mercado Pago + WhatsApp.
  - h1-s4 [11.4s–15.0s]: Marca VEZZA + "Probá 7 días gratis" + "vezzashop.com" (data-hold).
BANNED:  apaisado encogido; texto fuera de zona segura vertical; texto < 28px; más de 5 palabras por línea de titular; fondo negro vacío.
QA:      frame 0 con gancho visible; zona segura y=[288..1248] cumplida al 100%; contraste WCAG AA; cierre quieto >= 2.5s.
