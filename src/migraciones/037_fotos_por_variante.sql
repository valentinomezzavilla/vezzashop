-- Una foto puede ser de una opción de las variantes (por ejemplo "Negro" del atributo Color): en la ficha de la tienda, al elegir esa opción se ven
-- las fotos de esa opción y las generales. NULL: la foto es general (se ve con cualquier opción), como eran todas hasta ahora.
ALTER TABLE producto_fotos ADD COLUMN valor TEXT;
