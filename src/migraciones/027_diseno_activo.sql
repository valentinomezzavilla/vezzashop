-- Un solo diseño a la vez (ver src/diseno-activo.js): el manual (Diseño), el dinámico (Diseñar) o el de una maqueta (Kit de marca → Maqueta web).
--
-- ajustes_tienda.diseno_activo: 'manual', 'dinamico' o 'maqueta'. Las tiendas que ya armaron su portada en Diseñar arrancan con el dinámico.
--   Los ajustes de diseño de ajustes_tienda (colores, letra, franja, cabecera, pie, tarjetas, portada...) son siempre los del diseño manual o el
--   dinámico, el que esté en uso (con la maqueta en uso, los del último de los dos).
ALTER TABLE ajustes_tienda ADD COLUMN diseno_activo TEXT NOT NULL DEFAULT 'manual';
UPDATE ajustes_tienda SET diseno_activo = 'dinamico' WHERE portada_bloques <> '';

-- Lo que quedó guardado del diseño manual o del dinámico mientras no se usa (JSON con sus ajustes de diseño): al volver a él, vuelve tal cual.
CREATE TABLE disenos_guardados (
  tienda_id INTEGER NOT NULL REFERENCES tiendas(id),
  modo TEXT NOT NULL,
  ajustes TEXT NOT NULL,
  guardado_en TEXT NOT NULL DEFAULT ahora(),
  PRIMARY KEY (tienda_id, modo)
);

-- La maqueta que usa (o usó) la tienda como diseño: sus colores, su estilo, sus textos y copias propias del logo y las fotos del kit (JSON), para
-- dibujar la tienda igual que la maqueta aunque después se borre la maqueta o cambie el kit. Una por tienda: usar otra la reemplaza.
--  maqueta_id va sin clave foránea: la maqueta se puede borrar sin que la tienda pierda su diseño.
CREATE TABLE diseno_maqueta (
  tienda_id INTEGER PRIMARY KEY REFERENCES tiendas(id),
  maqueta_id INTEGER,
  datos TEXT NOT NULL,
  usada_en TEXT NOT NULL DEFAULT ahora()
);

-- "Usar en mi tienda" ya no lleva cosas sueltas de la maqueta al diseño de la tienda (ni las deshace de a una): ahora la maqueta es un diseño entero.
DROP TABLE maqueta_usada;
