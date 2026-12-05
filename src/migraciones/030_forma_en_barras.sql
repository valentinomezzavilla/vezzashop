-- La forma de la tienda se elige con barras (como el tamaño del logo): las esquinas, los productos por fila, el ancho de la página y la proporción de la foto pasan de unos nombres a un
-- número. Los nombres de antes valían lo mismo que ahora, así que cada tienda sigue con la forma que tenía. Hasta dónde llega cada barra está en src/publico/rangos.js.
--  esquinas:     el redondeo en % (redondeadas 100, suaves 60, rectas 0).
--  tarjetas:     cuántas entran por fila en la computadora (chicas 5, normales 4, grandes 3).
--  ancho_pagina: el ancho máximo en px (angosto 960, normal 1240, ancho 1440); "completo" (sin tope) es lo último de la barra: 1680.
--  tarjeta_foto: el alto de la foto en % de su ancho (vertical 125, cuadrada 100, apaisada 75).
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_esquinas_check;
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_tarjetas_check;
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_ancho_pagina_check;
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_tarjeta_foto_check;
ALTER TABLE ajustes_tienda ALTER COLUMN esquinas DROP DEFAULT;
ALTER TABLE ajustes_tienda ALTER COLUMN tarjetas DROP DEFAULT;
ALTER TABLE ajustes_tienda ALTER COLUMN ancho_pagina DROP DEFAULT;
ALTER TABLE ajustes_tienda ALTER COLUMN tarjeta_foto DROP DEFAULT;
ALTER TABLE ajustes_tienda ALTER COLUMN esquinas TYPE INTEGER USING (CASE esquinas WHEN 'suaves' THEN 60 WHEN 'rectas' THEN 0 ELSE 100 END);
ALTER TABLE ajustes_tienda ALTER COLUMN tarjetas TYPE INTEGER USING (CASE tarjetas WHEN 'chicas' THEN 5 WHEN 'grandes' THEN 3 ELSE 4 END);
ALTER TABLE ajustes_tienda ALTER COLUMN ancho_pagina TYPE INTEGER USING (CASE ancho_pagina WHEN 'angosto' THEN 960 WHEN 'ancho' THEN 1440 WHEN 'completo' THEN 1680 ELSE 1240 END);
ALTER TABLE ajustes_tienda ALTER COLUMN tarjeta_foto TYPE INTEGER USING (CASE tarjeta_foto WHEN 'cuadrada' THEN 100 WHEN 'apaisada' THEN 75 ELSE 125 END);
ALTER TABLE ajustes_tienda ALTER COLUMN esquinas SET DEFAULT 100;
ALTER TABLE ajustes_tienda ALTER COLUMN tarjetas SET DEFAULT 4;
ALTER TABLE ajustes_tienda ALTER COLUMN ancho_pagina SET DEFAULT 1240;
ALTER TABLE ajustes_tienda ALTER COLUMN tarjeta_foto SET DEFAULT 125;

-- Lo guardado como JSON (los diseños que se dejaron de usar y la versión anterior de Diseñar) lleva los mismos valores: sin esto, al volver a ellos la forma volvería a la de siempre.
UPDATE disenos_guardados
   SET ajustes = replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(ajustes,
         '"esquinas":"redondeadas"', '"esquinas":100'),
         '"esquinas":"suaves"', '"esquinas":60'),
         '"esquinas":"rectas"', '"esquinas":0'),
         '"tarjetas":"chicas"', '"tarjetas":5'),
         '"tarjetas":"normales"', '"tarjetas":4'),
         '"tarjetas":"grandes"', '"tarjetas":3'),
         '"anchoPagina":"angosto"', '"anchoPagina":960'),
         '"anchoPagina":"normal"', '"anchoPagina":1240'),
         '"anchoPagina":"ancho"', '"anchoPagina":1440'),
         '"anchoPagina":"completo"', '"anchoPagina":1680'),
         '"tarjetaFoto":"vertical"', '"tarjetaFoto":125'),
         '"tarjetaFoto":"cuadrada"', '"tarjetaFoto":100'),
         '"tarjetaFoto":"apaisada"', '"tarjetaFoto":75')
 WHERE ajustes LIKE '%"esquinas":"%' OR ajustes LIKE '%"tarjetas":"%' OR ajustes LIKE '%"anchoPagina":"%' OR ajustes LIKE '%"tarjetaFoto":"%';
UPDATE portada_anterior
   SET ajustes = replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(ajustes,
         '"esquinas":"redondeadas"', '"esquinas":100'),
         '"esquinas":"suaves"', '"esquinas":60'),
         '"esquinas":"rectas"', '"esquinas":0'),
         '"tarjetas":"chicas"', '"tarjetas":5'),
         '"tarjetas":"normales"', '"tarjetas":4'),
         '"tarjetas":"grandes"', '"tarjetas":3'),
         '"anchoPagina":"angosto"', '"anchoPagina":960'),
         '"anchoPagina":"normal"', '"anchoPagina":1240'),
         '"anchoPagina":"ancho"', '"anchoPagina":1440'),
         '"anchoPagina":"completo"', '"anchoPagina":1680'),
         '"tarjetaFoto":"vertical"', '"tarjetaFoto":125'),
         '"tarjetaFoto":"cuadrada"', '"tarjetaFoto":100'),
         '"tarjetaFoto":"apaisada"', '"tarjetaFoto":75')
 WHERE ajustes LIKE '%"esquinas":"%' OR ajustes LIKE '%"tarjetas":"%' OR ajustes LIKE '%"anchoPagina":"%' OR ajustes LIKE '%"tarjetaFoto":"%';
