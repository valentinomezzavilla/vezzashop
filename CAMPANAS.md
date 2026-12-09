# Campañas de mail (ofertas por mail a los suscriptores de cada tienda)

## Qué hace

- **Suscriptores.** Cada tienda junta mails de gente que **aceptó recibir ofertas**: en la caja (casilla "El cliente acepta recibir ofertas por mail"), al comprar
  (casilla en el checkout) y en el formulario "Ofertas por mail" del pie de la tienda. Sin la casilla, el mail del comprobante o del pedido **no** suscribe a nadie.
  Cada mail de una campaña trae su link de baja (`/baja/<token>` en la tienda): abrirlo pide confirmar, y quien se da de baja no vuelve a recibir nada hasta que lo pida de nuevo.
- **Campañas** (menú del panel → Campañas). Asunto, mensaje, botón opcional, hasta 3 adjuntos (PDF, JPG, PNG o WEBP, 5 MB cada uno, 10 MB en total) y una **vista previa en vivo**
  (computadora / celular) que es el mismo mail que se manda. Se puede **enviar una prueba** a un mail propio y después **enviar** a todos los suscriptores activos.
  Lo enviado queda como registro: no se edita ni se borra.
- **Envío.** La plataforma arma el mail y se lo pasa al flujo de n8n **"VEZZA Shop · Campañas"** de a lotes de 25 destinatarios; n8n manda de a uno, con 2 segundos de pausa, desde `info@vezza.shop`
  con el nombre de la tienda ("Mi Tienda <info@vezza.shop>"). **Las respuestas van a la casilla de la tienda** (`camisetas@vezzadev.com`) si la tiene activa, y si no a su email de contacto.
  Que el remitente técnico sea `info@vezza.shop` y no la casilla es a propósito: Hostinger solo deja enviar *como* una casilla entrando con la contraseña de esa casilla, y la plataforma no la guarda. Cada lote aceptado por n8n se anota: si el envío se corta, al reintentar sigue por los que faltan y no repite a nadie.

## Cómo ponerlo en marcha

1. En n8n: **Workflows → Import from file → `n8n/campanas.json`**. Revisá que "Pedido de VEZZA Shop" tenga la credencial *Header Auth* del secreto
   (la misma de los otros flujos) y que "Enviar mail (Hostinger)" tenga la credencial SMTP de `info@vezza.shop`. Activá el flujo.
2. En Coolify: `N8N_CAMPANAS_URL=https://<tu-n8n>/webhook/vezza-shop-campanas`. Usa el mismo secreto que los mails (`N8N_WEBHOOK_SECRET`) salvo que definas `N8N_CAMPANAS_SECRET`.
   Sin la URL, las campañas se pueden redactar pero el panel avisa que el envío no está activado.
3. Probalo: armá una campaña con un adjunto y **Enviar prueba** a tu mail. Mirá que llegue con el archivo y que el link de baja ande.

El flujo sale del repo: si cambiás `n8n/campanas-pedido.js` o `n8n/campanas-armar.js`, corré `node scripts/armar-flujo-campanas.js` (un test avisa si el JSON quedó viejo).

## Qué quedó verificado y qué no

- Verificado con tests: suscripción y baja, la caja y el checkout, el panel completo (redactar, adjuntar, vista previa, prueba, envío por lotes, reintento sin repetir),
  el código de los dos nodos Code y que el JSON del flujo coincide con ese código. El validador de n8n da el flujo como válido.
- **No verificado:** una corrida real en n8n. En especial, que `this.helpers.httpRequest` y `this.helpers.prepareBinaryData` anden en el nodo Code de **tu** versión de n8n
  (para bajar los adjuntos) y que el nodo Send Email adjunte con `fileAttachments`. Por eso el paso 3 de arriba.

## Limitaciones conocidas

- **No hay estadísticas** (aperturas, clics). La plataforma sabe a cuántos se los pasó a n8n; si algún mail no sale, el flujo de errores ("VEZZA · Alerta de errores") avisa, pero la tienda no lo ve en el panel.
- **Límites del correo.** Todo sale por la casilla SMTP de `info@vezza.shop`, que tiene un tope de mails por hora/día en Hostinger. Una tienda con miles de suscriptores puede pasarse: con la pausa de 2 segundos salen unos 1.800 por hora.
  Además, **todas las tiendas comparten ese remitente**: si una manda spam, afecta la reputación de todas. No hay tope por tienda ni por plan (se puede agregar).
- El link de baja es solo un link en el mail (no el encabezado `List-Unsubscribe` que muestran Gmail y otros): el nodo Send Email no permite encabezados propios.
- El "ya se está enviando" (para que un doble clic no mande dos veces) vive en memoria: vale con una sola instancia de la app.
- La lista de suscriptores no se importa ni se exporta.
- Consentimiento: lo da la persona al marcar la casilla o dejar su mail en el formulario del pie. Conviene que cada tienda lo sepa; en Argentina rige la Ley 25.326 (datos personales).

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Suscriptores (alta, baja, listas) | `src/suscriptores.js` |
| Campañas (redactar, adjuntos, armar el mail, enviar) | `src/campanas.js` |
| Pantallas del panel | `src/rutas/admin-campanas.js`, `src/vistas/admin/campanas.ejs`, `campana.ejs`, `suscriptores.ejs`, `src/publico/campanas.js` |
| Formulario del pie, baja y casilla del checkout | `src/rutas/tienda.js` (`/ofertas`, `/baja/:token`), `src/vistas/tienda/pie.ejs`, `ofertas.ejs`, `checkout.ejs` |
| Casilla de la caja | `src/vistas/admin/venta.ejs`, `src/rutas/admin-venta.js` |
| Tablas | `src/migraciones/035_campanas.sql` |
| Flujo de n8n | `n8n/campanas.json` (lo arma `node scripts/armar-flujo-campanas.js`) |
| Nodos del flujo | `n8n/campanas-pedido.js`, `n8n/campanas-armar.js` |
| Tests | `test/campanas.test.js` |
