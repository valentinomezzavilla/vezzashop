# Review — Video 3: «Manifiesto Tipográfico en Vivo»

## Decisiones creativas
- **Eje narrativo y forma:** Spot editorial de póster suizo/arquitectónico clavado a `120 BPM` (`0.5s` por pulso) sobre planos plenos de marca (`#3D2FE0`, `#F5F3EE`, `#ECE8DF`, `#15131C`) con bordes duros de `4px` y cero sombras blandas, donde ventanas con `clip-path` revelan las pantallas reales del sistema.
- **Cierre geométrico:** Los tres polígonos reales de `marca.svg` (`<`, `/`, `>`) entran desde sus vectores diagonales para ensamblar la marca oficial sobre crema.
- **Otras historias de la serie:** Construidas aparte en `../01-del-excel-al-pedido` y `../02-sin-vueltas`.

## Medición y revisión visual
- **Medido con `hyperframes check --json`:** 0 errores, 0 advertencias, 15/15 controles de contraste WCAG AA aprobados, tiempos de lectura ajustados a 4 palabras por golpe en `s3-ritmo`.
- **Revisado visualmente (`snapshot --review`):** Se revisaron beats, legibilidad móvil a 360px y costuras. Se corrigió el corte de línea de `0 DUPLICADOS` en `s2-excel` (`white-space: nowrap`) y la entrada de la grilla en `t=5.5s` para que el cuadro nunca quede vacío en el corte.
- **Audio:** Impactos y transiciones clavados a grilla de 120 BPM más *riser* en pista 3; medidos técnicamente, no escuchados.

## Punto más débil y siguiente mejora
- Al estar diseñado para golpes rítmicos de 120 BPM, sumar una pista musical electrónica o percusiva a 120 BPM desde el catálogo de HeyGen (`hyperframes auth login`) potenciaría al máximo los cortes de `s3-ritmo` y `s4-payoff`.
