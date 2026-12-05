GOAL:    Que quien hoy vende respondiendo mensajes a mano sienta el alivio inmediato de tener su propia vidriera en VEZZA Shop cobrando y descontando stock las 24 horas.
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    28.0 s x 30 fps = 840 frames
LOOK:    contraste narrativo entre dos mundos reales de la marca VEZZA:
         Mundo Antes = #15131C (tinta oscura VEZZA) con texto #F5F3EE y #B9B6C0;
         Mundo Ahora = #F5F3EE (crema VEZZA) y #ECE8DF (arena) con tarjetas #FBFAF7, tinta #15131C y acento índigo #3D2FE0 (más #146C43 para confirmaciones);
         display Manrope 800 (60px–84px, tracking -0.03em), body Manrope 600/700 (28px–34px), etiquetas Sora 600 (28px);
         medio: pantalla dividida editorial con borde divisor #3D2FE0 de 6px, capturas reales de Nube Studio (tienda-producto-movil.webp, tienda-checkout.webp, panel-inicio.webp, panel-pedido.webp) y recortes interactivos a escala 1.75x.
OBJECTS: 1) Columna izquierda "23:42 hs" con 4 consultas reales de clientes ("¿Tenés en talle M?", "¿Precio transfiriendo?", "Pasame el alias", "Uh, vendí dos veces el mismo");
         2) Teléfono con ficha real móvil de Nube Studio mostrando talles S/M/L y stock al día;
         3) Divisor vertical #3D2FE0 que barre el lado oscuro de derecha a izquierda;
         4) Checkout real con descuento del 15% (-$ 22.740,00) y envío gratis calculados solos;
         5) Panel Inicio + Pedido #6 (Sofía Domínguez) + vista resumen de ventas de últimos 30 días;
         6) Cierre invertido oficial VEZZA (#15131C + logo-oscuro / marca + botón #3D2FE0).
MOTION:  enter = power4.out (0.38s / 11f); barrido divisor = power4.inOut (0.56s / 17f); morph de contenedor = expo.inOut (0.48s / 14f);
         mientras el lado viejo acumula mensajes con sacudida corta, el lado VEZZA entra firme y sereno; títulos fijos tras aterrizar.
SHOTS:
  - s1-caos     [0f–180f | 0.0s–6.0s]:   Frame 0 abre con "23:42 hs" y primera consulta ya en pantalla -> caen 3 mensajes más; en t=1.2s abre a la derecha la ficha móvil de Nube Studio con talles y stock listos. SFX: notification (0.3s), pop (1.25s), pop (2.6s). Handoff: el divisor #3D2FE0 se prepara para barrer.
  - s2-takeover [180f–306f | 6.0s–10.2s]: El divisor #3D2FE0 barre toda la izquierda -> lienzo #F5F3EE completo con titular "Tu vidriera vende sola las 24 hs" y barra nube-studio.vezzashop.com. SFX: whoosh (6.15s), click-soft (8.8s). Handoff: push-in hacia el checkout de la tienda.
  - s3-compra   [306f–495f | 10.2s–16.5s]: Ficha y Checkout "Finalizar compra" a 1.75x -> se marca "Envío en moto · Gratis" y "Descuento 15% -$ 22.740,00" -> clic en "Confirmar pedido · $ 128.860,00". SFX: click-soft (12.2s), pop (13.8s), click (15.4s). Handoff: el resumen de compra se transforma en la vista del panel /admin.
  - s4-control  [495f–696f | 16.5s–23.2s]: Panel de Nube Studio -> stock se actualiza solo (294 -> 290), Pedido #6 listo con "Marcar como entregado" + WhatsApp, y barras de últimos 30 días crecen con comparación positiva. SFX: pop (18.0s), chime (20.2s). Handoff: inundación de color a tinta #15131C para el cierre.
  - s5-endcard  [696f–840f | 23.2s–28.0s]: Escenario #15131C con marca VEZZA en claro, titular "Tu propio link, carrito y panel" y CTA "Probá 7 días gratis · vezzashop.com" quieto 3.0s (data-hold). SFX: impact-bass-2 (23.3s).
BANNED:  nombrar o burlarse de competidores; fondo negro vacío sin escena; resplandores neón; tres tarjetas en fila; títulos flotando en bucle; texto de lectura menor a 28px; logo pegado en una esquina.
QA:      frame 0 (pantalla partida con 23:42 hs y mensaje inicial visible); t=4.0s (contraste claro entre caos izquierdo y ficha móvil derecha); t=8.0s (titular de reveal estático y legible); t=14.5s (totales reales de checkout); t=20.5s (panel y stock actualizado); t=26.0s (end card invertido AA+).
