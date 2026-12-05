GOAL:    Que cualquier comerciante vea cómo una fila de su Excel se transforma en una tienda propia que cobra sola con Mercado Pago, y entre a probar VEZZA Shop 7 días gratis.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    30.0 s x 30 fps = 900 frames (ritmo base 115 BPM ≈ 15.65 frames/beat)
LOOK:    ground #F5F3EE (crema VEZZA, plano sólido sin degradados oscuros) y #FBFAF7 (papel para tarjetas);
         ink #15131C (tinta principal, 16.5:1) y #514F5C (secundario, 7.2:1);
         accent #3D2FE0 (índigo VEZZA, 7.1:1, racionado a 1 foco por plano: botón primario, palabra clave o URL) + #146C43 sobre #DCFCE7 para el estado "Pagado";
         display Manrope 800 (64px–88px, tracking -0.03em), body Manrope 600/700 (28px–36px), etiquetas Sora 600 (28px, tracking -0.01em);
         medio: mesa editorial de producto real (capturas verificadas de Nube Studio y componentes reales a escala 1.75x, bordes 16px, trazo 2px rgba(21,19,28,0.14), sombra de contacto 0 24px 48px rgba(21,19,28,0.10), 0% grano artificial, 0% viñeta).
OBJECTS: 1) Fila real de Excel (.xlsx) con celdas SKU NB-101, "Remera Nube Oversize", Talle M, $ 20.900 y miniatura verde en columna img;
         2) Zona de carga "Carga masiva desde Excel" (panel-importar.webp + botón #3D2FE0 "Revisar archivo");
         3) Cursor vectorial de demostración (54px, negro #15131C con rebote limpio al clic);
         4) Panel Diseño (#2F6F5E + nube-studio.vezzashop.com) y ficha real de Remera Nube Oversize (tienda-producto.webp);
         5) Checkout real (tienda-checkout.webp) y fila de Pedido en /admin (panel-pedidos.webp) cambiando de "Nuevo" a "Pagado" con Mercado Pago;
         6) Marca oficial VEZZA (logo.svg / marca.svg) en el cierre.
MOTION:  enter = expo.out (0.42s / 13f); move/morph = power3.inOut (0.50s / 15f); exit = power3.in (0.24s / 7f);
         rebound de clic = scale 1 -> 0.92 -> 1 en 6 frames; títulos aterrizan con blur(8px)->0px + opacity 0->1 por palabra (stagger 0.07s) y quedan 100% quietos durante la lectura.
SHOTS:
  - s1-excel    [0f–156f | 0.0s–5.2s]:   Fila Excel NB-101 en cuadro desde frame 0 ("De tu planilla Excel") -> cursor la suelta en Carga masiva y pulsa "Revisar archivo" -> resumen "12 productos · 0 duplicados". SFX: whoosh-short (1.5s), click (3.0s), pop (3.5s). Handoff: el badge de confirmación se expande a pantalla completa.
  - s2-reveal   [156f–270f | 5.2s–9.0s]: Expansión papel #FBFAF7 -> titular quieto "Tu tienda online, sin vueltas" + píldora "nube-studio.vezzashop.com" -> clic en "Ver mi tienda". SFX: whoosh (5.25s), click (8.2s). Handoff: zoom a través del botón hacia la tienda.
  - s3-diseno   [270f–435f | 9.0s–14.5s]: Panel Diseño (#2F6F5E) + vidriera Nube Studio -> clic aplica identidad verde y cámara acerca 1.75x a "Remera Nube Oversize · $ 20.900,00 · En stock". SFX: click-soft (10.6s), pop (12.0s). Handoff: la tarjeta del producto viaja al checkout.
  - s4-checkout [435f–600f | 14.5s–20.0s]: Checkout "Finalizar compra" (Camila Rodríguez · Envío en moto Gratis) -> selección Mercado Pago -> clic en "Confirmar pedido". SFX: click-soft (16.4s), click (18.8s). Handoff: apertura circular desde el botón al panel de Pedidos.
  - s5-payoff   [600f–765f | 20.0s–25.5s]: Panel Pedidos con recorte 1.8x del nuevo pedido -> tras 0.4s de espera pasa solo de "• Nuevo" a "• Pagado" (#146C43), stock 35 -> 34 y aparece "Escribirle por WhatsApp". SFX: riser crestando en 22.0s + ping (22.03s) + pop (23.1s). Handoff: barrido limpio al cierre crema.
  - s6-endcard  [765f–900f | 25.5s–30.0s]: Cierre construido con marca VEZZA Shop (logo.svg), "Probá 7 días gratis" y botón "vezzashop.com" mantenido quieto 2.8s (data-hold). SFX: impact-bass-1 (25.7s).
BANNED:  fondo negro o azul oscuro vacío con tarjetas flotando; resplandores/neón/partículas; degradados violetas/mesh; serif itálicas; etiquetas "01 / 02" en esquinas; tres tarjetas iguales en fila; títulos que siguen flotando o escalando después de aterrizar; texto menor a 28px para leer; logo fijo en una esquina durante el video; dashboards inventados.
QA:      frame 0 (planilla Excel NB-101 y título ya visibles, nunca vacío); t=3.8s (confirmación sin duplicados); t=7.0s (reveal legible en móvil); t=12.5s (ficha Remera Nube Oversize); t=17.5s (checkout con envío gratis); t=22.8s (estado Pagado en verde con contraste AA); t=28.0s (end card VEZZA Shop completo y quieto).
