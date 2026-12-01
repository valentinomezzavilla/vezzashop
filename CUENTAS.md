# Casillas de mail por tienda (camisetas@vezzadev.com)

Leelo cuando vuelvas: dice qué es, en qué estado quedó y qué tenés que hacer vos, en orden.

## La idea en una línea

Cuando una tienda se suscribe a un plan, un flujo de n8n le crea sola una casilla en **tu Hostinger Email** con el nombre de su tienda
(`camisetas@vezzadev.com`), y ella entra desde su panel. **No usa `info@vezzadev.com`**: ese sigue siendo solo de la plataforma.

## Estado: qué está hecho y qué falta

| | Estado |
| --- | --- |
| Código de la plataforma (crear, ver contraseña, olvidé la contraseña, suspender, reactivar) | **Hecho y probado** (743 tests pasan) |
| Flujo de n8n "VEZZA Shop · Casillas" | **Creado, inactivo** (id `uSKgiD6l4nzRDx5I`). Falta conectarlo a Hostinger |
| Mail con la contraseña provisoria | **Hecho y ya activo** en tu flujo de mails (evento `casilla_clave_provisoria`) |
| Probado contra Hostinger **de verdad** | **No.** Mis tests usan un Hostinger de mentira |

**Hoy no crea ninguna casilla todavía.** Faltan los pasos de abajo.

## Lo que tenés que hacer (una sola vez, en este orden)

1. **Hostinger → hPanel → Perfil → API**: creá un token de API.
2. **n8n → Credentials**: creá una credencial **Header Auth** llamada `Hostinger API`, con *Name* = `Authorization` y *Value* = `Bearer <tu token>`.
3. **n8n → flujo "VEZZA Shop · Casillas"**:
   - En los nodos **Crear casilla**, **Buscar la casilla** y **Cambiar la clave**, elegí la credencial `Hostinger API`.
   - En **Pedido de VEZZA Shop**, elegí la credencial del secreto del webhook (la misma que usan los otros flujos).
   - En **Validar el pedido**, completá `ID_DEL_PEDIDO_DE_CORREO` con el id de tu pedido de Hostinger Email. Se obtiene con
     `GET https://developers.hostinger.com/api/mail/v1/orders` y tu token. Mientras esté vacío, el flujo rechaza todo con un mensaje claro.
   - Recomendado, en el mismo nodo: `DOMINIO_DE_LA_PLATAFORMA` (tu dominio del panel) y `DOMINIO_DE_LAS_CASILLAS` (`vezzadev.com`).
4. **Activá el flujo** y copiá su URL de producción.
5. **Coolify → variables de la app**:
   ```
   N8N_CASILLAS_URL=https://tu-n8n/webhook/vezza-shop-casillas
   N8N_CASILLAS_SECRET=...      # opcional: si no está, usa N8N_WEBHOOK_SECRET
   CASILLAS_DOMINIO=vezzadev.com  # opcional: ese es el valor por defecto
   ```
   Y redesplegá. Sin `N8N_CASILLAS_URL` la función queda apagada y la pantalla lo dice.
6. **`/plataforma/planes`**: tildá **Casilla de mail propia** en los planes que la traigan (ver "Costo" abajo).
7. **Probalo con una tienda de prueba** antes de ofrecerlo (ver "Cómo probarlo").

## Costo: leelo antes de tildar la función

Cada casilla es una casilla más en tu Hostinger Email, y los planes pagos cobran **por casilla**. Cada tienda nueva con la función suma una.
Por eso la función **no** viene incluida en el punto de partida "A medida": hay que tildarla a propósito, plan por plan.
Antes de empezar, mirá en Hostinger cuántas casillas permite tu plan y cuánto cuesta cada extra.

## Cómo funciona

- **Alta.** Al terminar el alta de una cuenta nueva desde la landing, con un plan que incluye la función, la plataforma le avisa a n8n.
  Las tiendas dadas de alta a mano o con el script la piden ellas, desde **Cuenta → Casilla de mail**.
- **Nombre.** Sale del link de la tienda. Los reservados (`info`, `admin`, `postmaster`, `abuse`, `soporte`...) llevan `-tienda` al final.
  Una dirección que ya tiene otra tienda se rechaza.
- **Contraseña inicial.** La genera la plataforma (18 caracteres) y se muestra **una sola vez** en el panel, con botón de copiar.
  En la base queda cifrada y se borra al mostrarla (o a la semana si nadie la vio).
- **Olvidé la contraseña.** Botón en **Cuenta → Casilla de mail**. n8n le pone una **provisoria** a la casilla y le llega al **email con el que se suscribió**
  (no a la casilla), con el link a `mail.hostinger.com`. Después la cambia desde su casilla. Tope: 6 pedidos por hora por tienda.
  Si el mail no sale, la provisoria se muestra una vez en el panel para que no se pierda.
- **Suspender / reactivar.** Cuando suspendés a un cliente desde `/plataforma`, su casilla queda **sin acceso pero con todos sus mails**.
  Hostinger no documenta un "suspender": se la deja con una contraseña al azar que nadie conoce (y que no se guarda).
  Al reactivar al cliente, la casilla vuelve con una provisoria por mail. **Nunca se borra sola.**
- **Si algo no contesta**, a los 15 minutos la acción se da por fallida y se puede volver a pedir.

## Cómo probarlo (tienda de prueba)

1. Tildá la función en un plan de prueba y dale de alta una tienda con ese plan.
2. En **Cuenta → Casilla de mail** tiene que pasar de "Creándose" a "Activa" y mostrar la contraseña una vez. Anotala.
3. Entrá a `https://mail.hostinger.com` con la dirección y esa contraseña.
4. Tocá "Olvidé la contraseña de mi casilla": tiene que llegar el mail con la provisoria, y la provisoria tiene que servir en el webmail.
5. Desde `/plataforma`, suspendé al cliente: la casilla tiene que dejar de abrir. Reactivalo: tiene que llegar otra provisoria y volver a abrir.
6. Si algo falla, mirá la última ejecución del flujo en n8n: **no guarda ejecuciones** (a propósito), así que mirá el error en el flujo "VEZZA · Alerta de errores"
   y el mensaje que muestra la pantalla de Cuenta ("Hostinger respondió 4xx: ...").

## Lo que no pude verificar

La documentación de Hostinger no me mostró las respuestas de la API. Puede pasar que:

- **El id de la casilla no venga al crearla.** El flujo ya lo busca en la lista (nodo *Buscar la casilla*), pero la forma de esa lista es una suposición.
- **Tu plan de Hostinger no acepte crear casillas por API.** Se vería como "Hostinger respondió 4xx" en la pantalla.
- **Cambiar la contraseña no cierre las sesiones que ya estaban abiertas.** Para "suspender" importa: alguien con la sesión abierta podría seguir leyendo.

Si algo no coincide, todo está en los tres nodos `n8n/casillas-*.js` (ver "Dónde está cada cosa").

## Limitaciones conocidas

- **Vencimiento.** Cuando vence el acceso de un cliente, la casilla **no** se suspende sola (no hay un proceso que corra por su cuenta).
  Hoy solo se suspende cuando suspendés al cliente a mano. Para automatizarlo haría falta un cron diario en n8n que lo dispare.
- **Clientes que se van.** Sus casillas siguen ocupando un lugar en tu Hostinger hasta que las borres vos desde hPanel.
- **El flujo no guarda sus ejecuciones.** Es a propósito: el aviso lleva una contraseña y n8n la guardaría con el resto de los datos.
- **La provisoria viaja por mail** (a pedido: así es el "olvidé mi contraseña"). Por eso el mail le dice que la cambie apenas entre y borre el mail.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Lógica (nombre, contraseñas, estados, token, vencimiento) | `src/casillas.js` |
| Pantalla del cliente | `src/vistas/admin/cuenta.ejs` (sección "Casilla de mail") y `src/rutas/admin-tienda.js` |
| Dónde contesta n8n | `POST /webhooks/casillas/:id` en `src/rutas/webhooks.js` |
| Se pide al dar de alta / al suspender y reactivar | `src/rutas/suscribirse.js` / `src/rutas/plataforma.js` |
| Tabla | `src/migraciones/024_casillas.sql` |
| Función del plan | `casilla` en `src/diseno-por-plan.js` |
| Flujo de n8n | `n8n/casillas.json` (lo arma `node scripts/armar-flujo-casillas.js`) |
| Nodos del flujo | `n8n/casillas-pedido.js`, `n8n/casillas-elegir.js`, `n8n/casillas-respuesta.js` |
| Mail de la provisoria | `n8n/validar-y-armar-mail.js` (evento `casilla_clave_provisoria`) |
| Tests | `test/casillas.test.js`, `test/n8n-casillas.test.js`, `test/suscribirse.test.js`, `test/config-n8n.test.js` |
| Detalle técnico completo | README, sección "Casilla de mail propia" |

## Si hay que volver atrás

- **Apagar todo:** sacá `N8N_CASILLAS_URL` de Coolify (o desactivá el flujo en n8n). La función queda apagada y nada más se rompe.
- **Mails:** el flujo "VEZZA Shop · Mails de cuentas" tiene historial de versiones en n8n; la versión anterior a este cambio no tiene el evento
  `casilla_clave_provisoria`, y el resto de los mails es idéntico.
- **Una casilla puntual:** se borra desde hPanel (Emails). En la base queda la fila de `casillas` de esa tienda; si querés que pueda pedirla de nuevo,
  hay que borrar esa fila.

## Pendiente si lo querés

- Suspensión automática al vencer el acceso (cron diario en n8n).
- Borrar la casilla cuando un cliente se va definitivamente (hoy no se borra nunca).
- Que el aviso de "tu casilla está lista" salga también por mail (hoy se ve solo en el panel).
