-- Archivar un cliente: lo saca de la lista y de los números del panel de la plataforma, sin tocar su tienda.
-- NULL: a la vista. Con fecha: archivado (se ve en la pestaña "Archivados", desde donde se restaura o se elimina).
ALTER TABLE tiendas ADD COLUMN archivada_en TEXT;
