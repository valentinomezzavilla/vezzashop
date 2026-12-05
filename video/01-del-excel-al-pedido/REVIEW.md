# Review — Video 1: «Del Excel al primer pedido»

## Decisiones creativas
- **Eje narrativo:** Seguimos un único artículo real de la tienda de ejemplo (`Remera Nube Oversize · SKU NB-101 · $ 20.900`) desde su fila `.xlsx` con foto pegada en `img` hasta el panel `/admin/pedidos` pasando automáticamente a `✓ Pagado` con Mercado Pago.
- **Identidad visual:** Tokens reales de VEZZA Shop (`#F5F3EE`, `#FBFAF7`, `#ECE8DF`, `#15131C`, `#3D2FE0`, `#146C43`) con fuentes `Manrope` y `Sora` embebidas localmente en `assets/fonts/` y logos oficiales `marca.svg` / `logo.svg`.
- **Otras historias de la serie:** Construidas aparte en `../02-sin-vueltas` (Antes vs. Ahora) y `../03-manifiesto-tipografico` (Póster cinético a 120 BPM).

## Medición y revisión visual
- **Medido con `hyperframes check --json`:** 0 errores, 0 advertencias, 42/42 muestras de contraste WCAG AA aprobadas, 0 líneas bajo piso de lectura (`>= 28px`), audio verificado sin superposiciones en pista 2 y *riser* en pista 3.
- **Revisado visualmente (`snapshot --review`):** Se inspeccionaron las hojas de beats (`review-beats.jpg`), teléfono a 360px (`review-phone.jpg`) y costuras (`review-seam-01..05.jpg`). Se ajustó la costura `s2-reveal -> s3-diseno` (`t=9.0s`) para igualar el color de portal `#ECE8DF` y eliminar un fotograma intermedio vacío.
- **Audio:** Los picos y duraciones de efectos (`whoosh`, `click`, `pop`, `ping`, `riser`, `impact-bass-1`) fueron medidos con FFprobe/HyperFrames, no escuchados por oído humano; no se incluyó pista musical de fondo porque no hay sesión iniciada en HeyGen ni MusicGen local.

## Punto más débil y siguiente mejora
- En `s3-diseno` (`9.0s–14.5s`), la captura de fondo se desplaza con zoom mientras emerge la tarjeta ampliada del producto; con una captura en vivo del selector de color cambiando toda la vidriera de un color a otro cuadro por cuadro quedaría todavía más visceral.
