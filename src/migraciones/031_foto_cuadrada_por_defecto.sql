-- Las tiendas nuevas muestran los productos en mosaicos cuadrados (la proporción de la foto en 100). Las que ya existen conservan lo que tenían
-- guardado (125, la vertical de antes): con otro valor que el de siempre la hoja de la tienda lo agrega, así que no cambia ninguna.
ALTER TABLE ajustes_tienda ALTER COLUMN tarjeta_foto SET DEFAULT 100;
