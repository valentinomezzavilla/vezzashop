# Qué falta y qué tenés que hacer vos

Estado al 01/12/2026. **Todo el trabajo está commiteado y pusheado** (`master` igual a `origin/master`, árbol limpio). Desde el 24/11 se sumaron el Dashboard
(en su pestaña, con la comisión de Mercado Pago en Ventas), el precio de envío por provincia, el kit de marca y las maquetas web (con "usarla en la tienda real" y deshacerlo), los planes editables y el editor "Diseñar" de la portada.
Tests: el 24/11 la suite tenía 482 y fallaban 6 que ya fallaban antes (apariencia CSS del panel, banners x2 de diseño, migración de imágenes x2, recorte).
No la volví a correr con lo nuevo (esta copia no tiene `node_modules`): corré `npm install && npm test` para tener el número actual.

## Qué quedó hecho (de tu lista de 11 puntos)

| Punto | Estado |
| --- | --- |
| 1. Clave de 6 caracteres | Hecho |
| 2. Aumento de precios con clientes exceptuados | Hecho: pantalla de confirmación con una casilla por cliente; el exceptuado queda con **precio fijo** |
| 3. Mail a los clientes cuando se modifica un plan | Hecho (evento `plan_modificado`) |
| 4. Baja de suscripción: "tu tienda sigue activa hasta el X" + reactivar | Hecho, en pantalla y por mail (evento `suscripcion_cancelada`) |
| 5. Pasos de la tienda nueva completos → aparecen los pedidos | Hecho |
| 6. Lista de pedidos: menú "Acciones" (computadora) y botón "Ver" (celular) | Hecho |
| 7. Envíos: empresa, n.º de seguimiento, estados, historial, aviso por mail y WhatsApp, línea de tiempo para el comprador, nota interna, remito para imprimir | Hecho (evento `pedido_actualizado`) |
| 8. Mercado Pago dentro de cada tienda: cobro en el momento, pedido a "Pagado" solo, comisiones reales y calculadora ($50.000 → cuánto queda, y a cuánto vender para que queden $50.000) | Hecho |
| 9. Diseño por plan (Esencial / Acompañado / A medida) y dominio propio | Hecho (ver abajo) |
| 10. Productos: filtros, orden, acciones en lote, "ocultar sin stock" | Hecho |
| 11. Muchas categorías: no listar todas en la portada | Hecho |

El flujo de n8n **ya está actualizado en vivo** (nodo "Validar y armar mail" y remitente / Reply-To del nodo de envío).

### Punto 9 en dos líneas
- **Diseño por plan:** cada plan tiene su propia lista de **funciones de diseño** que tildás en `/plataforma/planes` (colores, logo y cabecera, portada, tarjetas, pie, tipografías, ancho, CSS propio, dominio
  propio, códigos de seguimiento y kit de marca), más los textos de su tarjeta en la web. En el panel de Diseño de cada cliente, lo que su plan no incluye sale **bloqueado** función por función, y
  arriba hay una tabla de qué incluye cada plan. Los tres niveles de antes (Esencial, Acompañado y A medida) quedaron como botones de punto de partida que tildan sus funciones. Lo de más que haya
  elegido un cliente que baja de plan queda guardado pero no se ve.
- **Dominio propio:** el cliente cuyo plan lo incluye lo pide en *Cuenta*, verifica su DNS, y **vos lo activás** desde su ficha en `/plataforma` (en la lista de clientes aparece "Dominio por activar").

## Lo que tenés que hacer vos

### 1. Antes de publicar
- [x] Commit y push: hecho (los commits están en `origin/master`).
- [ ] Correr `npm install && npm test` y confirmar que solo fallan los 6 de siempre.
- [ ] Antes de publicar en Coolify, **hacé una copia de la base** (pestaña Backups del recurso PostgreSQL). Las migraciones 012 a 020 se aplican
      solas al arrancar.
- [ ] **No cambies `SECRETO_SESION`**: ahora también cifra los tokens de Mercado Pago de las tiendas. Si cambia, cada tienda tiene que volver a conectar.

### 2. Planes y funciones de diseño (punto 9)
Los planes ya no tienen tres niveles fijos: cada uno tiene su **lista de funciones de diseño** (colores, portada, tarjetas, CSS propio, dominio propio...), que tildás en `/plataforma/planes`, y los textos de su tarjeta en la web.
- [ ] Entrá a `/plataforma/planes` y mirá la columna **Diseño** de cada plan. La migración `020` copió el nivel de antes a las funciones: *Acompañado* al plan que se llamaba "Acompañado", *A medida* a "A medida" y a "Sin límites"
      (el interno de las tiendas que ya existían, para que no pierdan nada), y ninguna (*Esencial*) a los demás. Si renombraste planes, corregilo editando cada plan: tocá un plan y tildá lo que corresponda
      (los botones **Esencial / Acompañado / A medida** tildan de una las funciones de ese nivel).
- [ ] La migración también marcó como **Recomendado** al plan pago más barato (lo que se mostraba hasta ahora). Si preferís otro, abrilo y tildá *Mostrarlo como "Recomendado"*: lo tiene un solo plan.
- [ ] Armá un plan a tu gusto (por ejemplo, solo *Colores* y *Pie de página*) y escribí su **frase** y su **lista de lo que incluye** en *Cómo se ve en la web*: la frase y el Recomendado se ven en la landing, y la lista también en `/suscribirse` y en `/admin/suscripcion`. Dejá vacío lo que
      quieras que se arme solo. No lo hice con tus planes reales: probalo con uno de prueba.
- [ ] Mirá el panel de **Diseño** de un cliente de cada plan (podés entrar a su panel desde `/plataforma`) y probá guardar colores, logo al centro, portada con ofertas, etc. Probé todo con
      fotos de relleno (letras); conviene verlo con **fotos y un logo reales**, y con un menú de categorías, que fue lo que no pude probar. Lo que el plan no incluye sale bloqueado, función por función.
- [ ] Probá una **tipografía de Google Fonts** a elección (función *Tipografías a elección*, ej. `Playfair Display`). Con `Playfair Display` y conexión a internet se vio bien; probá una que tenga un solo peso
      (ej. `Pacifico`) por si tu navegador la trata distinto.
- [ ] Tené en cuenta: los **colores** personalizados no se aplican al checkout ni a la página del pedido (para no romper su lectura); el **CSS propio** sí se aplica en todas las páginas de la tienda.
- [ ] Si le sacás una función a un plan que ya tienen clientes, la pantalla de confirmación te lo muestra y, si dejás tildado "Avisarles por mail", se les avisa. Lo que habían elegido queda guardado y vuelve si la función se vuelve a tildar.

### 3. Dominio propio de un cliente (punto 9): lo que hacés cuando pide uno
La plataforma **no** avisa por mail cuando un cliente pide o verifica su dominio: lo ves en `/plataforma/clientes` (etiqueta "Dominio por activar"). Para cada uno:
- [ ] En la ficha del cliente → *Dominio propio* → **Verificar DNS** (tiene que apuntar al dominio del panel).
- [ ] En **Coolify**: aplicación → *Configuration* → *Domains* → sumá `https://www.sudominio.com` a los que ya hay (separados por coma) → guardar → *Redeploy* (Coolify saca el certificado solo).
- [ ] Abrí `https://www.sudominio.com`, comprobá que carga con el candado y recién ahí tocá **Activar** en la ficha. Desde ahí el link de siempre redirige al dominio propio.
- [ ] Para dominios **sin www** (`sudominio.com`) hace falta un registro A: poné en Coolify la variable `IP_SERVIDOR` (la IP pública de tu servidor) para que el panel se la muestre al cliente.
- [ ] Si el cliente usa Cloudflare, el registro tiene que estar en "solo DNS" (nube gris), o la verificación no lo ve (igual podés activarlo a mano si ya carga).
- [ ] Los **códigos de seguimiento** (píxel de Meta, Google Analytics) los cargás vos en la misma ficha, en *Códigos de seguimiento*: solo se usan si su plan incluye la función *Códigos de seguimiento*.

### 4. n8n: probar los mails nuevos (no mandé ninguno de prueba, como pediste)
El secreto del webhook no está en el repo, así que tampoco llamé al flujo en vivo. Probá con un email tuyo, uno de cada tipo:
- [ ] **Cambio de plan** (`plan_modificado`): en `/plataforma`, cambiá el precio, un tope o las funciones de diseño de un plan que tenga un cliente de prueba, y dejá tildado "Avisarles por mail".
- [ ] **Suscripción nueva** (`suscripcion_nueva`): después de pegar `n8n/validar-y-armar-mail.js` en el nodo del flujo, suscribite a un plan (o empezá una prueba gratis) y fijate que llegue a info@vezzadev.com un mail "Nueva suscripción" con el cliente, el plan y el botón a la plataforma, y que al responderlo le escriba al cliente.
- [ ] **Baja** (`suscripcion_cancelada`): cancelá la suscripción de un cliente de prueba y fijate que el mail diga hasta cuándo sigue la tienda y traiga el botón para reactivar.
- [ ] **Pedido** (`pedido_actualizado`): en una tienda de prueba, un pedido con tu email; pasalo a "Despachado" con "Avisarle por email" tildado. Tiene que salir con **el nombre de la tienda** como remitente y responder al email de contacto de la tienda.
- [ ] Si algo sale mal, se vuelve atrás: en n8n, historial de versiones del flujo (versión `1009cd1c`), o el respaldo local `17863`. El código nuevo del nodo está también en `n8n/validar-y-armar-mail.js`.

### 5. Mercado Pago de las tiendas (punto 8)
- [ ] En tu aplicación de [Mercado Pago Developers](https://www.mercadopago.com.ar/developers/panel/app): habilitá OAuth y cargá la Redirect URL **exacta**
      `https://tiendas.vezzadev.com/admin/pagos/mercadopago/volver`.
- [ ] En Coolify, variables `MP_CLIENT_ID` y `MP_CLIENT_SECRET` (las dos juntas, las de esa aplicación). Sin ellas no aparece el botón "Conectar con Mercado Pago"
      y las tiendas solo pueden pegar su Access Token.
- [ ] **Probalo con cuentas de prueba** (una de vendedor y una de comprador) antes de ofrecerlo: conectar la tienda, comprar, ver que el pedido pasa a "Pagado" solo y que el pedido
      muestra la comisión y lo que le llega. Mis tests usan un Mercado Pago de mentira; **no está verificado contra el real**: el canje del código de OAuth, si el
      refresh token es de un solo uso, el formato de la fecha de vencimiento del pago, y que llegue el aviso a `https://tiendas.vezzadev.com/webhooks/mercadopago/tienda/<id>`.
      Si algo no coincide, todo está en `src/mercadopago-tiendas.js` y `src/cobros-mp.js`.
- [ ] Confirmá las tasas de la calculadora cuando salgas (6,29 % al instante, 4,39 % a 10 días, 3,39 % a 18, 1,49 % a 35, más 21 % de IVA sobre la comisión; las leí en noviembre de 2026
      de la página de Mercado Pago). Si cambian, se editan en `src/publico/comisiones-mp.js`, un solo lugar.

### 6. Suscripciones a los planes (puntos 2 y 4): confirmarlo en el sandbox de Mercado Pago
- [ ] Que `PUT /preapproval/{id}` acepte el aumento de monto (puede tener límites de cuánto se sube de una vez; si lo rechaza, el panel lo avisa y queda para reintentar desde la ficha del cliente).
- [ ] Que al reactivar con `start_date` el primer cobro caiga el día de siempre y no se cobre dos veces.

### 7. Kit de marca y maqueta web (función del plan): ponerlo en marcha
El panel, el pedido a n8n, la entrega y el flujo de n8n (`n8n/maqueta-web.json`) están hechos y probados (ver *Kit de marca y maquetas web* en el README). Falta lo que depende de tu n8n y tu Coolify:
- [x] En n8n: el flujo **VEZZA Shop · Maquetas web** ya está creado (id `DCgxn1z2ELG90S0f`) y **activo**, con tu credencial *VEZZA Shop · Secreto del webhook de cuentas* en el webhook, la de Google Gemini en *Redactar los textos*
      (`models/gemini-3.5-flash-lite`) y *VEZZA · Alerta de errores* como flujo de errores. Lo probé activo, con un secreto temporal que ya borré (y borré también las ejecuciones de prueba): un pedido inválido
      responde 400 con sus errores; uno válido, 202 en menos de un segundo, y después Gemini redacta los textos (con tildes y ñ), la plantilla arma la maqueta y la entrega sale con el cuerpo que espera la plataforma.
      Lo único que no pude ver es la entrega exitosa, porque apunté a un dominio de prueba que no existe: eso se ve cuando la plataforma nueva esté en producción.
- [x] **Activar el flujo**: ya lo activaste vos. Después le sumé que **entregue los textos de la IA como datos** (para "Usar en mi tienda"): lo probé primero en un flujo de prueba aparte (que borré, con sus ejecuciones) y
      recién ahí le apliqué el cambio al flujo real, que sigue activo y con sus credenciales; solo cambié tres cosas: el final del nodo *Armar la maqueta*, el cuerpo del nodo *Entregar la maqueta* y la nota del flujo.
      Funciona en cualquier orden: si el flujo ya manda `textos` y la plataforma todavía no es la nueva, ignora ese campo.
- [ ] Recomendado: escribí tu dominio del panel en `DOMINIO_DE_LA_PLATAFORMA` (`n8n/maqueta-pedido.js`), corré `node scripts/armar-flujo-n8n.js` y pegá el código en el nodo: así la entrega de la maqueta no puede ir a ningún otro dominio.
- [ ] En Coolify: `N8N_MAQUETAS_URL=https://<tu n8n>/webhook/vezza-shop-maquetas` (y `N8N_MAQUETAS_SECRET` si no querés usar el mismo secreto que los mails).
- [ ] Probalo con una tienda cuyo plan incluya el kit de marca (por ejemplo, Acompañado): subí un logo y fotos, guardá los colores, "Armar mi maqueta" y esperá menos de un minuto. Si el resumen debajo de la vista previa dice "Textos de ejemplo" en vez de
      "Textos redactados con IA", Gemini no contestó (o contestó en otro formato): mirá esa ejecución en n8n y mandame lo que devolvió el nodo.
- [ ] Mirá cómo queda: el diseño de la maqueta es la plantilla de `n8n/maqueta-armar.js` (hay cuatro estilos, cada uno con su propio movimiento: ver README). Si querés otro look, se cambia ahí y se vuelve a armar el flujo.
- [x] **Plantilla nueva en n8n** (movimiento y efectos): ya está pegada en el nodo *Armar la maqueta* del flujo en vivo (01/12/2026). Falta que **pidas una maqueta real** y la revises **con tus fotos reales** y en el celular: los efectos de hover (tarjetas, botones, mosaico) los probé solo leyendo el CSS, no con el mouse. Para volver atrás: historial de versiones del flujo en n8n.
- [x] El cliente ya puede **usar la maqueta en su tienda** con un botón (color principal, logo, franja de anuncios, "Sobre la tienda" y un banner), eligiendo qué llevar, y **deshacerlo**.
- [ ] Probalo de punta a punta cuando la plataforma nueva esté publicada: pedí una maqueta, abrí **Usar en mi tienda**, mirá que los textos que aparecen son los de la maqueta (si dice que no guardó los textos, la maqueta es de antes: pedí
      una nueva), aplicá, mirá la tienda y probá **Deshacer**. Si querés confirmar que n8n manda los textos, mirá la última ejecución de *VEZZA Shop · Maquetas web*: el nodo *Armar la maqueta* tiene que devolver `textos`.
- [ ] Decidí si querés que al cliente le llegue un mail cuando su maqueta está lista (hoy solo la ve en el panel).

### 8. Diseñar: el editor de la página (función *Portada personalizable*): probarlo
El cliente con esa función (por ejemplo, Acompañado) arma su portada en **Diseño → Diseñar tu portada** (`/admin/disenar`): arrastra bloques (banners, destacados, ofertas, texto, imagen y texto, tres puntos fuertes y el catálogo), les pone **colores**
(fondo, texto, de punta a punta) y cambia desde la misma pantalla **toda la página**: colores, letra, esquinas, franja de anuncios, cabecera (con el logo), pie, catálogo y tarjetas, cada uno según la función de su plan. Tiene **vista previa** de la tienda de verdad,
**volver a la versión anterior** (bloques y estilo) y los **banners** se manejan desde ahí. Está hecho y probado (ver *Diseñar* en el README) y lo miré en un navegador de verdad: arrastrar con el mouse, con el dedo (celular) y con el teclado, elegir colores y ver el
cambio al instante, subir el logo, los banners y una imagen, la vista previa, guardar, ver la tienda, volver atrás y los errores de validación.
- [ ] Las migraciones `022` y `023` se aplican solas al arrancar (una columna y dos tablas, y una columna más): como siempre, **hacé una copia de la base** antes de publicar.
- [ ] Probalo con una tienda **Acompañado** y **fotos y un logo reales**: cambiá los colores de la página y de un bloque, subí el logo, armá una portada con un texto, una imagen y texto y los tres puntos fuertes, mirá la **vista previa** en computadora y celular,
      guardá, mirá la tienda en el celular y probá *Volver a la versión anterior*. Los bocetos del editor son esquemas con los colores y la letra elegidos, no la tienda real: para eso está la vista previa.
- [ ] En un plan **sin** tipografías a elección, ancho o CSS propio (como Acompañado) esos campos se ven bloqueados con un aviso; si querés que un plan los tenga, se tildan en `/plataforma/planes`.
- [ ] Una tienda que nunca guardó nada **no cambia**, y las que ordenaban sus secciones con el ajuste de antes las siguen viendo igual hasta que guarden por primera vez. En Diseño siguen estando los mismos ajustes (son los mismos valores).
- [ ] Decidí qué sigue (no lo hice, porque cambia lo que le ofrecés al cliente): bloques de **Categorías** y de **Galería**; elegir desde Diseñar qué categorías van en el menú (hoy se hace en Diseño); el recorte fino de los banners dentro de Diseñar (hoy la imagen se
      sube entera, y el recortador está en Diseño); que la **maqueta / la IA arme la portada inicial** con estos bloques y que *Usar en mi tienda* la aplique (hoy lleva color, logo, franja, "Sobre la tienda" y un banner, no el orden de la portada); y editar sobre la
      tienda real, no sobre bocetos (la vista previa es para mirar).

### 9. Casilla de mail propia (camisetas@vezzadev.com): ponerla en marcha
Cada tienda de un plan que la incluya recibe su casilla en Hostinger Email, creada sola por n8n (ver *Casilla de mail propia* en el README). Está todo hecho y probado **con un Hostinger de mentira**; falta lo que depende de tu cuenta:
- [x] El flujo **VEZZA Shop · Casillas** ya está creado en n8n (id `uSKgiD6l4nzRDx5I`), **inactivo**, sin guardar ejecuciones (el aviso lleva una contraseña). Y el flujo de mails ya conoce el evento nuevo (`casilla_clave_provisoria`): le sumé solo ese caso al nodo, los demás mails no cambian.
- [ ] En Hostinger (hPanel → Perfil → API) creá un **token de API**. En n8n creá una credencial **Header Auth** "Hostinger API" con *Name* `Authorization` y *Value* `Bearer <tu token>`, y elegila en los nodos *Crear casilla*, *Buscar la casilla* y *Cambiar la clave*. En *Pedido de VEZZA Shop*, la del secreto del webhook.
- [ ] En el nodo *Validar el pedido* completá `ID_DEL_PEDIDO_DE_CORREO` (el id de tu pedido de Hostinger Email: `GET https://developers.hostinger.com/api/mail/v1/orders`). Mientras esté vacío, el flujo rechaza todo con ese mensaje. Recomendado: también `DOMINIO_DE_LA_PLATAFORMA` y `DOMINIO_DE_LAS_CASILLAS`.
- [ ] Activá el flujo y cargá en Coolify `N8N_CASILLAS_URL` (la URL de producción de su webhook). Opcional: `N8N_CASILLAS_SECRET` y `CASILLAS_DOMINIO` (por defecto `vezzadev.com`).
- [ ] **Confirmá en Hostinger cuántas casillas permite tu plan y cuánto cuesta cada una extra**: cada tienda nueva suma una. Por eso la función **no** viene en *A medida*: tildá **Casilla de mail propia** a propósito en los planes que quieras (`/plataforma/planes`).
- [ ] **Probalo con una tienda de prueba antes de ofrecerlo**, de punta a punta: que se cree la casilla, que se vea la contraseña una sola vez, que entre a `mail.hostinger.com`, que "Olvidé la contraseña" mande la provisoria por mail y funcione, y que suspender y reactivar el cliente desde `/plataforma` la deje sin acceso y la devuelva.
- **Lo que no pude verificar** (mis tests usan un Hostinger de mentira y la documentación no me mostró las respuestas): el formato de lo que contesta Hostinger al crear una casilla (de dónde sale el id: si no viene, el flujo lo busca en la lista), si tu plan de Hostinger acepta crear casillas por API, y si cambiarle la contraseña a una casilla cierra las sesiones que ya tenía abiertas (para "suspender" importa). Si algo no coincide, todo está en los tres nodos `n8n/casillas-*.js`.
- **Limitación conocida:** al **vencer** el acceso de un cliente la casilla no se suspende sola (no hay un proceso que corra por su cuenta); hoy solo se suspende cuando suspendés al cliente a mano. Si lo querés automático, hace falta un aviso diario (por ejemplo, un cron en n8n) que lo dispare: decime y lo armo.
- Las casillas **no se borran nunca solas**: si un cliente se va, la casilla sigue ocupando un lugar en tu Hostinger hasta que la borres vos desde hPanel.

## Otras cosas a tener en cuenta
- Los pedidos con Mercado Pago **reservan el stock hasta que la tienda cancela** uno sin pagar (no se cancelan solos), y los reembolsos se hacen desde Mercado Pago: quedó anotado en "Qué falta" del README.
- Que el dominio propio se agregue solo en Coolify (hoy lo hacés a mano) y un mail cuando un cliente lo pide son mejoras posibles; no las hice porque dependen de tu Coolify.
- El README documenta todo lo hecho (envíos, avisos por mail, Mercado Pago en cada tienda, calculadora, diseño por plan, dominio propio, configuración).
