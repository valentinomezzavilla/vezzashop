-- El tamaño del logo (ajustes_tienda.logo_tamano) se elige con una barra y pasa de tres nombres (chico, mediano, grande) al alto del logo en píxeles.
-- Los nombres de antes valían 32, 40 y 56 px: cada tienda sigue con el mismo logo. Hasta dónde llega la barra está en src/diseno.js (LOGO_ALTO).
ALTER TABLE ajustes_tienda DROP CONSTRAINT IF EXISTS ajustes_tienda_logo_tamano_check;
ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano DROP DEFAULT;
ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano TYPE INTEGER USING (CASE logo_tamano WHEN 'chico' THEN 32 WHEN 'grande' THEN 56 ELSE 40 END);
ALTER TABLE ajustes_tienda ALTER COLUMN logo_tamano SET DEFAULT 40;

-- Lo guardado como JSON (los diseños que se dejaron de usar y la versión anterior de Diseñar) lleva el mismo valor: sin esto, al volver a ellos el logo volvería al de siempre.
UPDATE disenos_guardados
   SET ajustes = replace(replace(replace(ajustes, '"logoTamano":"chico"', '"logoTamano":32'), '"logoTamano":"mediano"', '"logoTamano":40'), '"logoTamano":"grande"', '"logoTamano":56')
 WHERE ajustes LIKE '%"logoTamano":"%';
UPDATE portada_anterior
   SET ajustes = replace(replace(replace(ajustes, '"logoTamano":"chico"', '"logoTamano":32'), '"logoTamano":"mediano"', '"logoTamano":40'), '"logoTamano":"grande"', '"logoTamano":56')
 WHERE ajustes LIKE '%"logoTamano":"%';
