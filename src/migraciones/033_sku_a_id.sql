-- El "SKU" pasa a llamarse "ID" (el ID que la tienda le pone a cada variante, por ejemplo REM-NEGRA-M): la columna también.
-- Se llama id_producto y no id porque variantes.id y pedido_items.id ya son las claves internas de cada tabla.
-- Lo que lo hace único dentro de la tienda (UNIQUE (tienda_id, sku)) acompaña el cambio de nombre solo.
ALTER TABLE variantes RENAME COLUMN sku TO id_producto;
ALTER TABLE pedido_items RENAME COLUMN sku TO id_producto;
