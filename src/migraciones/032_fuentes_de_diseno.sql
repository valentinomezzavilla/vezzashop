-- Las tipografías de Diseño y Diseñar ya no se limitan en la base a las cinco primeras (sistema, moderna, elegante, geométrica y suave).
--
-- Se sumaron editorial, clásica, artesanal, técnica e impacto (ver FUENTES en src/diseno.js) y las usan varias plantillas de Diseñar: la pantalla las
-- ofrecía y el servidor las validaba bien, pero la base las rechazaba al guardar con un error 500. La lista de tipografías válidas vive en el código
-- (el servidor valida todo lo que llega); tenerla también acá obligaba a acordarse de ampliarla cada vez que se suma una.
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_fuente_check;
