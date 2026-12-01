-- Casilla de mail propia de cada tienda (función "Casilla de mail propia" del plan): camisetas@vezzadev.com, creada en Hostinger por un flujo de n8n.
-- Una fila por tienda; sin fila, la tienda no tiene (ni pidió) casilla. Nunca se guarda la contraseña en claro (ver src/casillas.js).
--  usuario / dominio: la dirección ("camisetas" y "vezzadev.com"). Se guardan por separado porque Hostinger pide solo la parte de antes de la @.
--  estado: pendiente (se está creando) -> activa | error (no se pudo crear). Una activa puede pasar a suspendida (sin acceso, con sus mails
--          guardados) y volver a activa.
--  accion: lo que n8n tiene en camino ahora ('crear', 'clave', 'suspender' o 'reactivar'); vacío si no hay nada en camino.
--  token_hash: SHA-256 del token de esa acción. El token viaja una sola vez, en el aviso a n8n, y n8n lo devuelve al contestar: solo quien
--          recibió el pedido puede resolverlo.
--  clave_cifrada: la contraseña que n8n está poniendo (o que acaba de poner), cifrada con src/secretos.js. Se borra apenas se usa:
--          se muestra una vez en el panel, o se manda por mail al titular como clave provisoria.
--  clave_visible: 1 si esa contraseña todavía tiene que mostrarse (una sola vez) en el panel.
--  buzon_id: el identificador de la casilla en Hostinger (hace falta para cambiarle la contraseña).
CREATE TABLE casillas (
  tienda_id INTEGER PRIMARY KEY REFERENCES tiendas(id),
  usuario TEXT NOT NULL,
  dominio TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'activa', 'suspendida', 'error')),
  accion TEXT NOT NULL DEFAULT '' CHECK (accion IN ('', 'crear', 'clave', 'suspender', 'reactivar')),
  token_hash TEXT NOT NULL DEFAULT '',
  clave_cifrada TEXT NOT NULL DEFAULT '',
  clave_visible INTEGER NOT NULL DEFAULT 0,
  buzon_id TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  creada_en TEXT NOT NULL DEFAULT ahora(),
  actualizada_en TEXT NOT NULL DEFAULT ahora()
);
-- Dos tiendas no pueden tener la misma dirección (sin importar mayúsculas).
CREATE UNIQUE INDEX casillas_direccion_unica ON casillas (lower(usuario), lower(dominio));
