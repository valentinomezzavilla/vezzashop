-- Diseñar ahora también cambia los colores y el resto del diseño de la tienda (ver src/diseno-editor.js): la versión anterior, para "Volver a la versión anterior",
-- guarda también esos ajustes (como JSON, solo los que se editan desde Diseñar). Vacío: la que se guardó cuando Diseñar solo manejaba los bloques de la portada.
ALTER TABLE portada_anterior ADD COLUMN ajustes TEXT NOT NULL DEFAULT '';
