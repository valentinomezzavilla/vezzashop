-- Un banner puede ser solo para la computadora ('pc'), solo para el celular ('celular') o para las dos pantallas ('todas', como eran todos hasta ahora).
-- En los de una sola pantalla, `imagen` es la imagen de esa pantalla.
ALTER TABLE banners ADD COLUMN pantalla TEXT NOT NULL DEFAULT 'todas' CHECK (pantalla IN ('todas', 'pc', 'celular'));
