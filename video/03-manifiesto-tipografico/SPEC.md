GOAL:    Frenar el scroll en medio segundo con un manifiesto editorial de alto impacto que demuestre las 4 piezas reales de VEZZA Shop (link propio, carga Excel, diseño/checkout y panel de pedidos).
OUTPUT:  HyperFrames, 1920 x 1080, 30 fps
TIME:    27.0 s x 30 fps = 810 frames; 120 BPM exactos = 15 frames por pulso (0.50s), 60 frames por compás (2.00s)
LOOK:    póster arquitectónico de planos plenos a borde vivo sin sombras difusas ni degradados:
         Plano A = #3D2FE0 (índigo VEZZA) con tinta #F5F3EE;
         Plano B = #F5F3EE (crema VEZZA) con tinta #15131C y líneas estructurales de 3px #15131C;
         Plano C = #15131C (tinta VEZZA) con texto #F5F3EE y acento #3D2FE0 / #22C55E;
         display Manrope 800 (92px–148px, mayúsculas/oración, tracking -0.04em, line-height 0.96), etiquetas Sora 600 (28px–34px);
         medio: serigrafía/póster editorial donde las palabras se abren con clip-path rectangulares netos revelando capturas reales encastradas al 100% de nitidez con marcos sólidos de 3px.
OBJECTS: 1) Máscara tipográfica "TU PROPIO LINK" que se abre hacia tienda-inicio.webp (nube-studio.vezzashop.com);
         2) Grilla editorial con panel-importar.webp y panel-productos.webp ("SUBÍ UN EXCEL. LISTO EL CATÁLOGO.");
         3) Secuencia de 3 planos a compás completo (nunca 3 tarjetas juntas): "TU MARCA" (panel-diseno.webp) -> "TU CHECKOUT" (tienda-checkout.webp) -> "COBRO EN EL ACTO" (panel-pagos.webp / Mercado Pago);
         4) Cascada cinética de estados reales ("NUEVO -> PAGADO -> ENVIADO -> ENTREGADO") junto a panel-pedidos.webp;
         5) Geometría vectorial < / > de marca.svg ensamblándose en ángulo exacto en el cierre sobre #F5F3EE.
MOTION:  cortes y cambios de plano clavados a múltiplos de 15 frames (0.5s); aperturas de ventana = expo.inOut (0.40s / 12f); entradas tipográficas = corte neto por bloque o wipe vertical con máscara (0.20s / 6f `power4.out`), luego 100% inmóviles hasta el siguiente cambio de plano.
SHOTS:
  - s1-link    [0f–165f | 0.0s–5.5s]:   Frame 0 plano #3D2FE0 pleno con "TU PROPIO LINK" gigante -> en frame 30 (1.0s) la ventana se expande revelando nube-studio.vezzashop.com en vivo. SFX: impact-bass-1 (0.1s), whoosh-short (1.03s). Handoff: corte arquitectónico vertical en frame 165.
  - s2-excel   [165f–330f | 5.5s–11.0s]: Plano #F5F3EE con grilla de 3px -> "SUBÍ UN EXCEL." / "LISTO EL CATÁLOGO." + transición de panel-importar.webp a panel-productos.webp (12 productos · 294 en stock). SFX: whoosh (5.53s), click (7.53s), pop (8.03s). Handoff: persiana horizontal hacia la secuencia rítmica.
  - s3-ritmo   [330f–495f | 11.0s–16.5s]: Tres golpes de compás a cuadro completo: [11.0s] "TU MARCA" (#ECE8DF + Diseño #2F6F5E) -> [12.8s] "TU CHECKOUT" (#15131C + Finalizar compra) -> [14.6s] "COBRÁ AL INSTANTE" (#3D2FE0 + Mercado Pago). SFX: click-soft (11.05s), whoosh-short (12.83s), ping (14.63s). Handoff: corte al golpe de estados.
  - s4-payoff  [495f–660f | 16.5s–22.0s]: Plano #FBFAF7 dividido con grilla -> cascada tipográfica NUEVO / PAGADO / ENVIADO / ENTREGADO sincronizada con panel-pedidos.webp y destaque en "• Pagado · $ 52.500,00". SFX: riser (desde 12.0s hasta 22.0s en pista separada) + pop (17.5s, 18.5s) + chime (19.5s). Handoff: apertura simétrica desde el centro.
  - s5-cierre  [660f–810f | 22.0s–27.0s]: Plano #F5F3EE -> los tres trazos de marca.svg encastran formando VEZZA SHOP + "7 días de prueba gratis" + "vezzashop.com" fijo 3.0s (data-hold). SFX: impact-bass-2 (22.03s).
BANNED:  sombras difusas; bordes redondeados blandos tipo tarjeta SaaS genérica; degradados; resplandores; partículas; tres columnas pequeñas al mismo tiempo; desvanecimientos lentos (crossfades); texto menor a 28px; títulos que se mueven mientras se leen.
QA:      frame 0 (póster índigo #3D2FE0 con "TU PROPIO LINK" a tamaño gigante); t=3.0s (vidriera real encastrada); t=8.5s (catálogo cargado legible); t=13.5s (plano oscuro TU CHECKOUT sin fallas de contraste); t=19.8s (cascada en PAGADO + tabla real); t=25.0s (cierre VEZZA SHOP centrado y quieto).
