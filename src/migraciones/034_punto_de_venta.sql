-- Punto de venta: las ventas hechas en el local se guardan como pedidos con origen 'mostrador' (nacen entregados) y suman
-- "tarjeta" (posnet) a las formas de pago.
ALTER TABLE pedidos ADD COLUMN origen TEXT NOT NULL DEFAULT 'tienda' CHECK (origen IN ('tienda', 'mostrador'));
ALTER TABLE pedidos DROP CONSTRAINT IF EXISTS pedidos_pago_check;
ALTER TABLE pedidos ADD CONSTRAINT pedidos_pago_check CHECK (pago IN ('transferencia', 'efectivo', 'mercadopago', 'tarjeta'));
