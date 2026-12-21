// Campañas de mail: suscriptores (caja, checkout, pie de la tienda y baja), el módulo Campañas del panel (redactar, adjuntar, previsualizar, probar,
// enviar) y el flujo de n8n que las manda (n8n/campanas-*.js, n8n/campanas.json).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { abrirBase } from '../src/db.js';
import { crearApp } from '../src/app.js';
import { crearTienda } from '../src/tiendas.js';
import { interpretarHoja } from '../src/importacion/interpretar.js';
import { aplicarImportacion } from '../src/importacion/aplicar.js';
import { suscribir, contarActivos, darDeBaja, listarSuscriptores } from '../src/suscriptores.js';
import { armarMail, MARCA_BAJA, LOTE, tipoDeAdjunto } from '../src/campanas.js';
import { leerConfig } from '../src/config.js';
import { actualizarAjustes } from '../src/diseno.js';
import { eliminarCliente } from '../src/plataforma.js';
import { crearMetodoEntrega } from '../src/pagos.js';
import { armarFlujo, flujoDesdeElRepo, textoDelFlujo, ARCHIVO_DEL_FLUJO } from '../scripts/armar-flujo-campanas.js';
import { crearNavegador, enviarConHost, pedirConHost, PNG } from './ayudantes.js';

let servidor;
let puerto;
let db;
let dirSubidas;
let n8n;
let falla = false; // para probar un envío que se corta
const avisos = [];

before(async () => {
  dirSubidas = mkdtempSync(path.join(tmpdir(), 'subidas-'));
  db = await abrirBase(':memory:');
  n8n = http.createServer((req, res) => {
    let cuerpo = '';
    req.on('data', (parte) => (cuerpo += parte));
    req.on('end', () => {
      const aviso = JSON.parse(cuerpo);
      if (falla) { res.statusCode = 500; return res.end('no'); }
      avisos.push(aviso);
      res.end('ok');
    });
  }).listen(0);
  await once(n8n, 'listening');
  const url = `http://127.0.0.1:${n8n.address().port}/aviso`;
  const config = {
    produccion: false, secretoSesion: 'secreto-de-prueba-de-al-menos-32-caracteres', dominio: 'localhost', dirSubidas,
    n8n: { url }, campanas: { url, secreto: '' },
  };
  servidor = crearApp({ db, config }).listen(0);
  await once(servidor, 'listening');
  puerto = servidor.address().port;
});

after(() => {
  servidor.close();
  n8n.close();
  rmSync(dirSubidas, { recursive: true, force: true });
});

async function tienda(slug) {
  const { tienda: creada, clave } = await crearTienda(db, { nombre: slug, email: `${slug}@ejemplo.com` });
  const { productos } = interpretarHoja([['ID', 'Nombre', 'Precio', 'Stock'], ['TAZA', 'Taza', 1500, 10]]);
  await aplicarImportacion(db, creada.id, productos);
  const nav = crearNavegador(`http://127.0.0.1:${puerto}`);
  assert.equal((await nav.enviar('/admin/ingresar', { email: `${slug}@ejemplo.com`, clave })).status, 302);
  return { nav, tiendaId: creada.id, slug };
}
const pdf = (nombre = 'Lista de precios.pdf') => ({ contenido: Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n'), nombre });
const CAMPOS = { asunto: 'Ofertas de la semana', mensaje: 'Hola!\n\nEsta semana todo con 20% off.', botonTexto: 'Ver ofertas', botonUrl: 'https://ejemplo.com/ofertas' };

// ---------- Suscriptores ----------

test('suscribir: un mail por tienda, en minúsculas, y quien se dio de baja vuelve solo si lo pide de nuevo', async () => {
  const { tiendaId } = await tienda('cm-susc');
  assert.equal(await suscribir(db, tiendaId, { email: ' Ana@Ejemplo.COM ', origen: 'tienda' }), true);
  assert.equal(await suscribir(db, tiendaId, { email: 'ana@ejemplo.com', origen: 'pedido' }), false, 'ya estaba');
  assert.equal(await suscribir(db, tiendaId, { email: 'no-es-un-mail', origen: 'tienda' }), false);
  assert.equal(await suscribir(db, tiendaId, { email: 'x@ejemplo.com', origen: 'inventado' }), false);
  assert.equal(await contarActivos(db, tiendaId), 1);
  const [ana] = await listarSuscriptores(db, tiendaId);
  assert.equal(ana.email, 'ana@ejemplo.com');
  assert.equal(await darDeBaja(db, tiendaId, { id: ana.id }), true);
  assert.equal(await contarActivos(db, tiendaId), 0);
  assert.equal(await suscribir(db, tiendaId, { email: 'ana@ejemplo.com', origen: 'mostrador' }), true, 'se vuelve a suscribir con su consentimiento');
  assert.equal(await contarActivos(db, tiendaId), 1);
  const otra = await tienda('cm-susc-otra');
  assert.equal(await contarActivos(db, otra.tiendaId), 0, 'cada tienda tiene los suyos');
});

test('el pie de la tienda suscribe, el checkout suscribe solo con la casilla y el link de baja pide confirmar', async () => {
  const { tiendaId, slug } = await tienda('cm-vidriera');
  const host = `${slug}.localhost`;
  const pie = await pedirConHost(puerto, host, '/');
  assert.match(pie.cuerpo, /action="\/ofertas"/);

  assert.equal((await enviarConHost(puerto, host, '/ofertas', { email: 'no-sirve' })).status, 400);
  assert.equal((await enviarConHost(puerto, host, '/ofertas', { email: 'robot@ejemplo.com', sitio: 'x' })).status, 303, 'el campo trampa');
  assert.equal(await contarActivos(db, tiendaId), 0);
  const ok = await enviarConHost(puerto, host, '/ofertas', { email: 'Marta@Ejemplo.com' });
  assert.equal(ok.status, 200);
  assert.equal(await contarActivos(db, tiendaId), 1);

  const { token } = await db.prepare('SELECT token FROM suscriptores WHERE tienda_id = ?').get(tiendaId);
  const confirmar = await pedirConHost(puerto, host, `/baja/${token}`);
  assert.equal(confirmar.status, 200);
  assert.equal(await contarActivos(db, tiendaId), 1, 'abrir el link no da de baja (los programas de mail lo abren solos)');
  assert.equal((await enviarConHost(puerto, host, `/baja/${token}`, {})).status, 200);
  assert.equal(await contarActivos(db, tiendaId), 0);
  assert.equal((await pedirConHost(puerto, host, '/baja/token-que-no-existe-123')).status, 404);
  const otra = await tienda('cm-vidriera-otra');
  assert.equal((await pedirConHost(puerto, `${otra.slug}.localhost`, `/baja/${token}`)).status, 404, 'el link de una tienda no sirve en otra');

  // Checkout: con el mail y la casilla marcada se suscribe; con el mail y sin la casilla, no.
  await actualizarAjustes(db, tiendaId, { pagoEfectivo: true });
  await crearMetodoEntrega(db, tiendaId, { tipo: 'retiro', nombre: 'Retiro', descripcion: '', costo: 0, gratisDesde: null, aceptaEfectivo: true, activo: true });
  const entregaId = (await db.prepare('SELECT id FROM metodos_entrega WHERE tienda_id = ?').get(tiendaId)).id;
  const compra = (extra) => enviarConHost(puerto, host, '/checkout', [
    ['id', 'TAZA'], ['cantidad', '1'], ['nombre', 'Lucía Gómez'], ['telefono', '351 123 4567'], ['entrega', String(entregaId)], ['pago', 'efectivo'], ...extra,
  ]);
  assert.equal((await compra([['email', 'sin@ejemplo.com']])).status, 303);
  assert.equal(await contarActivos(db, tiendaId), 0);
  assert.equal((await compra([['email', 'con@ejemplo.com'], ['ofertas', '1']])).status, 303);
  assert.equal((await listarSuscriptores(db, tiendaId)).find((s) => s.email === 'con@ejemplo.com').origen, 'pedido');
  assert.equal(await contarActivos(db, tiendaId), 1);
});

test('la caja suscribe solo si el cliente aceptó recibir ofertas', async () => {
  const { nav, tiendaId } = await tienda('cm-caja');
  const csrf = await nav.csrfDe('/admin/venta');
  const vender = (extra) => nav.pedir('/admin/venta', { method: 'POST', body: new URLSearchParams([['_csrf', csrf], ['pago', 'efectivo'], ['id', 'TAZA'], ['cantidad', '1'], ...extra]) });
  assert.equal((await vender([['email', 'a@ejemplo.com']])).status, 200);
  assert.equal(await contarActivos(db, tiendaId), 0, 'el comprobante no suscribe');
  assert.equal((await vender([['email', 'b@ejemplo.com'], ['ofertas', '1']])).status, 200);
  assert.deepEqual((await listarSuscriptores(db, tiendaId)).map((s) => [s.email, s.origen]), [['b@ejemplo.com', 'mostrador']]);
});

// ---------- Campañas en el panel ----------

test('redactar: validaciones, borrador con adjunto, vista previa y el adjunto no puede ser cualquier archivo', async () => {
  const { nav, tiendaId } = await tienda('cm-redactar');
  assert.match(await (await nav.pedir('/admin/campanas')).text(), /Todavía no armaste campañas/);
  assert.equal((await nav.pedir('/admin/campanas/nueva')).status, 200);

  const mala = await nav.enviarArchivos('/admin/campanas', { asunto: '', mensaje: '', botonUrl: 'http://inseguro.com' }, { desde: '/admin/campanas/nueva' });
  assert.equal(mala.status, 400);
  const html = await mala.text();
  assert.match(html, /Escribí el asunto/);
  assert.match(html, /Escribí el mensaje/);
  assert.match(html, /tiene que empezar con https/);

  const creada = await nav.enviarArchivos('/admin/campanas', { ...CAMPOS, adjuntos: pdf() }, { desde: '/admin/campanas/nueva' });
  assert.equal(creada.status, 302);
  const editor = await (await nav.pedir(creada.headers.get('location'))).text();
  assert.match(editor, /lista-de-precios\.pdf/);
  assert.match(editor, /srcdoc="[^"]*Esta semana todo con 20% off/, 'la vista previa trae el mensaje');
  const { id, archivo } = await db.prepare('SELECT c.id, a.archivo FROM campanas c JOIN campana_adjuntos a ON a.campana_id = c.id WHERE c.tienda_id = ?').get(tiendaId);
  assert.ok(existsSync(path.join(dirSubidas, String(tiendaId), 'campanas', archivo)));

  // Un archivo que se hace pasar por PDF o una imagen disfrazada de otra cosa no se adjunta; un ejecutable tampoco.
  const falso = await nav.enviarArchivos(`/admin/campanas/${id}`, { ...CAMPOS, adjuntos: { contenido: Buffer.from('<script>alert(1)</script> hola'), nombre: 'oferta.pdf' } }, { desde: `/admin/campanas/${id}` });
  assert.equal(falso.status, 302);
  assert.match(await (await nav.pedir(`/admin/campanas/${id}`)).text(), /no sirve: se adjuntan PDF, JPG, PNG o WEBP/);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM campana_adjuntos WHERE campana_id = ?').get(id)).n, 1);
  assert.equal(tipoDeAdjunto(PNG), 'png');

  // La vista previa en vivo.
  const csrf = await nav.csrfDe(`/admin/campanas/${id}`);
  const vista = await nav.pedir('/admin/campanas/vista-previa', { method: 'POST', body: new URLSearchParams({ _csrf: csrf, asunto: 'Hola <b>x</b>', mensaje: 'Una oferta', archivo: 'folleto.pdf' }) });
  const { html: previa } = await vista.json();
  assert.match(previa, /Hola &lt;b&gt;x&lt;\/b&gt;/, 'el texto de la tienda va escapado');
  assert.match(previa, /Adjuntamos: folleto\.pdf/);
  assert.doesNotMatch(previa, new RegExp(MARCA_BAJA.replaceAll('%', '%')), 'la marca se reemplaza para la vista');
  assert.equal((await nav.pedir('/admin/campanas/vista-previa', { method: 'POST', body: new URLSearchParams({ asunto: 'x' }) })).status, 403, 'sin CSRF no');

  // Sacar el adjunto borra el archivo.
  const { id: adjuntoId } = await db.prepare('SELECT id FROM campana_adjuntos WHERE campana_id = ?').get(id);
  await nav.enviar(`/admin/campanas/${id}/adjuntos/${adjuntoId}/borrar`, {}, { desde: `/admin/campanas/${id}` });
  assert.ok(!existsSync(path.join(dirSubidas, String(tiendaId), 'campanas', archivo)));

  // Otra tienda no ve ni toca la campaña.
  const otra = await tienda('cm-redactar-otra');
  assert.equal((await otra.nav.pedir(`/admin/campanas/${id}`)).status, 404);
  assert.match(await (await otra.nav.pedir('/admin/campanas')).text(), /Todavía no armaste campañas/);
});

test('probar y enviar: la prueba no cuenta, el envío va de a lotes, se cierra la campaña y no se repite', async () => {
  const { nav, tiendaId, slug } = await tienda('cm-enviar');
  const id = (await (await nav.enviarArchivos('/admin/campanas', { ...CAMPOS, adjuntos: pdf() }, { desde: '/admin/campanas/nueva' })).headers.get('location')).split('/').pop();
  const editor = `/admin/campanas/${id}`;
  avisos.length = 0;

  await nav.enviar(`${editor}/prueba`, { email: 'yo@ejemplo.com' }, { desde: editor });
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].evento, 'campana');
  assert.equal(avisos[0].campana.prueba, true);
  assert.match(avisos[0].asunto, /^\[Prueba\] Ofertas de la semana$/);
  assert.deepEqual(avisos[0].destinatarios.map((d) => d.email), ['yo@ejemplo.com']);
  assert.match(avisos[0].adjuntos[0].url, new RegExp(`/subidas/${tiendaId}/campanas/[0-9a-f]{12}-lista-de-precios\\.pdf$`));
  assert.match((await nav.pedir(editor)).headers.get('content-type'), /html/);

  // Sin suscriptores no se puede enviar.
  avisos.length = 0;
  await nav.enviar(`${editor}/enviar`, { confirmo: '1' }, { desde: editor });
  assert.equal(avisos.length, 0);
  assert.match(await (await nav.pedir(editor)).text(), /Todavía no tenés suscriptores/);

  for (let n = 0; n < LOTE + 5; n++) await suscribir(db, tiendaId, { email: `cliente${n}@ejemplo.com`, origen: 'tienda' });
  await suscribir(db, tiendaId, { email: 'baja@ejemplo.com', origen: 'tienda' });
  await darDeBaja(db, tiendaId, { id: (await db.prepare("SELECT id FROM suscriptores WHERE email = 'baja@ejemplo.com'").get()).id });

  // Sin confirmar no sale.
  await nav.enviar(`${editor}/enviar`, {}, { desde: editor });
  assert.equal(avisos.length, 0);

  // Un envío que se corta a la mitad: el primer lote sale, el segundo falla.
  let llamadas = 0;
  const original = n8n.listeners('request')[0];
  n8n.removeAllListeners('request');
  n8n.on('request', (req, res) => { if (++llamadas === 2) falla = true; original(req, res); });
  await nav.enviar(`${editor}/enviar`, { confirmo: '1' }, { desde: editor });
  falla = false;
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].destinatarios.length, LOTE);
  assert.match(await (await nav.pedir(editor)).text(), /se cortó después de 25 mails/);
  assert.equal((await db.prepare("SELECT estado FROM campanas WHERE id = ?").get(id)).estado, 'borrador');

  // Al reintentar sigue por los que faltan, sin repetir a nadie.
  n8n.removeAllListeners('request');
  n8n.on('request', original);
  await nav.enviar(`${editor}/enviar`, { confirmo: '1' }, { desde: editor });
  const recibieron = avisos.slice(1).flatMap((a) => a.destinatarios.map((d) => d.email));
  assert.equal(recibieron.length, 5);
  assert.ok(!recibieron.includes('baja@ejemplo.com'));
  const todos = avisos.flatMap((a) => a.destinatarios.map((d) => d.email));
  assert.equal(new Set(todos).size, todos.length, 'nadie recibe dos veces');
  const primero = avisos[0].destinatarios[0];
  assert.match(primero.baja, new RegExp(`^http://${slug}\\.localhost(:\\d+)?/baja/[\\w-]{20,}$`));
  assert.ok(avisos[0].html.includes(MARCA_BAJA), 'el link de baja de cada uno lo pone n8n');

  // Enviada: queda de registro, ya no se cambia ni se borra ni se manda de nuevo.
  const enviada = await (await nav.pedir(editor)).text();
  assert.match(enviada, /Ya la enviamos/);
  assert.match(enviada, /Salió a <strong>30 personas<\/strong>/);
  const cantidad = avisos.length;
  await nav.enviar(`${editor}/enviar`, { confirmo: '1' }, { desde: editor });
  await nav.enviarArchivos(editor, { ...CAMPOS, asunto: 'Otro asunto' }, { desde: editor });
  await nav.enviar(`${editor}/borrar`, {}, { desde: editor });
  assert.equal(avisos.length, cantidad);
  assert.equal((await db.prepare('SELECT asunto FROM campanas WHERE id = ?').get(id)).asunto, CAMPOS.asunto);
});

test('las respuestas de la campaña van a la casilla de la tienda si la tiene activa, y si no a su email de contacto', async () => {
  const { nav, tiendaId } = await tienda('cm-casilla');
  await actualizarAjustes(db, tiendaId, { emailContacto: 'contacto@mitienda.com' });
  const id = (await (await nav.enviarArchivos('/admin/campanas', CAMPOS, { desde: '/admin/campanas/nueva' })).headers.get('location')).split('/').pop();
  const editor = `/admin/campanas/${id}`;
  const probar = async () => {
    avisos.length = 0;
    await nav.enviar(`${editor}/prueba`, { email: 'yo@ejemplo.com' }, { desde: editor });
    return avisos[0];
  };
  assert.equal((await probar()).tienda.email, 'contacto@mitienda.com', 'sin casilla');
  await db.prepare("INSERT INTO casillas (tienda_id, usuario, dominio, estado) VALUES (?, 'cmcasilla', 'vezzadev.com', 'pendiente')").run(tiendaId);
  assert.equal((await probar()).tienda.email, 'contacto@mitienda.com', 'con la casilla todavía sin crear');
  await db.prepare("UPDATE casillas SET estado = 'activa' WHERE tienda_id = ?").run(tiendaId);
  const conCasilla = await probar();
  assert.equal(conCasilla.tienda.email, 'cmcasilla@vezzadev.com');
  assert.match(conCasilla.html, /mailto:cmcasilla@vezzadev\.com/, 'y es el contacto que muestra el mail');
});

test('borrar un borrador borra sus archivos', async () => {
  const { nav, tiendaId } = await tienda('cm-borrar');
  const id = (await (await nav.enviarArchivos('/admin/campanas', { ...CAMPOS, adjuntos: pdf() }, { desde: '/admin/campanas/nueva' })).headers.get('location')).split('/').pop();
  const { archivo } = await db.prepare('SELECT archivo FROM campana_adjuntos WHERE campana_id = ?').get(id);
  await nav.enviar(`/admin/campanas/${id}/borrar`, {}, { desde: `/admin/campanas/${id}` });
  assert.equal((await db.prepare('SELECT count(*) AS n FROM campanas WHERE tienda_id = ?').get(tiendaId)).n, 0);
  assert.ok(!existsSync(path.join(dirSubidas, String(tiendaId), 'campanas', archivo)));
});

test('el mail escapa lo que escribe la tienda y tiene baja, botón y contacto', () => {
  const { html, text } = armarMail(
    { asunto: '<img src=x onerror=alert(1)>', mensaje: 'Línea 1\nLínea 2\n\nOtro párrafo & más', botonTexto: 'Ver', botonUrl: '' },
    { nombre: 'Mi "Tienda"', url: 'https://mitienda.vezza.shop', email: 'hola@mitienda.com', whatsapp: '' },
  );
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /Línea 1<br>Línea 2/);
  assert.match(html, /href="https:\/\/mitienda\.vezza\.shop"[^>]*>Ver</, 'sin enlace, el botón lleva a la tienda');
  assert.match(html, /href="%%BAJA%%"/);
  assert.match(text, /Para dejar de recibirlas: %%BAJA%%/);
});

// ---------- El flujo de n8n ----------

const leer = (nombre) => readFileSync(path.join(import.meta.dirname, '..', 'n8n', nombre), 'utf8');
const validar = (body) => new Function('$input', leer('campanas-pedido.js'))({ first: () => ({ json: { body } }) })[0].json;
const BUENO = () => ({
  evento: 'campana', campana: { id: 7, prueba: false }, asunto: 'Ofertas', html: '<p>hola</p><a href="%%BAJA%%">baja</a>', text: 'hola %%BAJA%%',
  tienda: { nombre: 'Mi Tienda', url: 'https://mi.vezza.shop', email: 'hola@mitienda.com' },
  adjuntos: [{ url: 'https://mi.vezza.shop/subidas/3/campanas/abc123def456-lista.pdf', nombre: 'lista.pdf' }],
  destinatarios: [{ email: 'Ana@Ejemplo.com', baja: 'https://mi.vezza.shop/baja/tokentokentoken1234' }],
});

test('n8n · Validar el pedido: acepta un aviso bueno y rechaza lo raro', () => {
  const ok = validar(BUENO());
  assert.equal(ok.valido, true, ok.errores.join());
  assert.equal(ok.desde, 'Mi Tienda <info@vezza.shop>');
  assert.equal(ok.responderA, 'hola@mitienda.com');
  assert.equal(ok.destinatarios[0].email, 'ana@ejemplo.com');

  const malo = (cambio) => validar({ ...BUENO(), ...cambio });
  assert.ok(malo({ evento: 'otro' }).errores.includes('evento'));
  assert.ok(malo({ asunto: 'x' }).errores.includes('asunto'));
  assert.ok(malo({ destinatarios: [] }).errores.includes('destinatarios'));
  assert.ok(malo({ destinatarios: Array.from({ length: 26 }, (_, n) => ({ email: `a${n}@e.com`, baja: 'https://x.com/baja/t' })) }).errores.includes('destinatarios'));
  assert.ok(malo({ destinatarios: [{ email: 'no-mail', baja: 'https://x.com/b' }] }).errores.includes('destinatario'));
  assert.ok(malo({ destinatarios: [{ email: 'a@e.com', baja: 'javascript:alert(1)' }] }).errores.includes('destinatario'));
  assert.ok(malo({ adjuntos: [{ url: 'https://otro.com/malware.pdf', nombre: 'x.pdf' }] }).errores.includes('adjunto'), 'solo /subidas/<n>/campanas/');
  assert.ok(malo({ adjuntos: [{ url: 'http://mi.vezza.shop/subidas/3/campanas/a-b.pdf', nombre: 'x.pdf' }] }).errores.includes('adjunto'), 'solo https');
  assert.ok(malo({ adjuntos: Array(4).fill(BUENO().adjuntos[0]) }).errores.includes('adjuntos'));
  assert.ok(malo({ html: '' }).errores.includes('html'));
  // Un salto de línea en el nombre de la tienda o en el asunto no puede meter encabezados.
  const inyectado = malo({ asunto: 'Ofertas\r\nBcc: robo@x.com', tienda: { ...BUENO().tienda, nombre: 'Mi\r\nBcc: x@y.com <z>' } });
  assert.ok(!inyectado.asunto.includes('\n') && !inyectado.desde.includes('\n') && !inyectado.desde.includes('Bcc: x@y.com <z>'));
  assert.equal(validar({}).valido, false);
});

test('n8n · Armar un mail por destinatario: un item por destinatario, con su baja y los adjuntos bajados una sola vez', async () => {
  const pedido = validar({ ...BUENO(), destinatarios: [
    { email: 'a@ejemplo.com', baja: 'https://mi.vezza.shop/baja/aaaaaaaaaaaaaaaa?x=$&y=1' },
    { email: 'b@ejemplo.com', baja: 'https://mi.vezza.shop/baja/bbbbbbbbbbbbbbbb' },
  ] });
  const bajadas = [];
  const esto = { helpers: {
    httpRequest: async ({ url }) => { bajadas.push(url); return new Uint8Array([37, 80, 68, 70]).buffer; },
    prepareBinaryData: async (buffer, nombre, mime) => ({ data: buffer.toString('base64'), fileName: nombre, mimeType: mime }),
  } };
  const correr = (codigo, datos) => new (Object.getPrototypeOf(async function () {}).constructor)('$', codigo).call(esto, () => ({ first: () => ({ json: datos }) }));
  const items = await correr(leer('campanas-armar.js'), pedido);
  assert.equal(items.length, 2);
  assert.equal(bajadas.length, 1, 'el adjunto se baja una vez, no una por destinatario');
  assert.equal(items[0].json.para, 'a@ejemplo.com');
  assert.ok(items[0].json.html.includes('href="https://mi.vezza.shop/baja/aaaaaaaaaaaaaaaa?x=$&amp;y=1"'), 'su link, con $& intacto y escapado en el html');
  assert.ok(items[0].json.text.includes('hola https://mi.vezza.shop/baja/aaaaaaaaaaaaaaaa?x=$&y=1'));
  assert.ok(items[1].json.html.includes('/baja/bbbbbbbbbbbbbbbb'));
  assert.equal(items[0].json.adjuntos, 'adjunto0');
  assert.equal(items[0].binary.adjunto0.mimeType, 'application/pdf');
  assert.equal(items[0].json.desde, 'Mi Tienda <info@vezza.shop>');
  // Si el adjunto no baja, no se manda nada.
  esto.helpers.httpRequest = async () => { throw new Error('404'); };
  await assert.rejects(correr(leer('campanas-armar.js'), pedido), /404/);
});

test('el flujo de n8n del repo está al día, usa el código de los nodos y manda de a uno con pausa', () => {
  assert.equal(readFileSync(ARCHIVO_DEL_FLUJO, 'utf8'), textoDelFlujo(), 'corré: node scripts/armar-flujo-campanas.js');
  const flujo = flujoDesdeElRepo();
  const nodo = (nombre) => flujo.nodes.find((n) => n.name === nombre);
  assert.equal(nodo('Validar el pedido').parameters.jsCode, leer('campanas-pedido.js'));
  assert.equal(nodo('Armar un mail por destinatario').parameters.jsCode, leer('campanas-armar.js'));
  assert.equal(nodo('Pedido de VEZZA Shop').parameters.path, 'vezza-shop-campanas');
  assert.equal(nodo('Pedido de VEZZA Shop').parameters.authentication, 'headerAuth');
  assert.equal(nodo('Uno por uno').parameters.batchSize, 1);
  assert.equal(nodo('Enviar mail (Hostinger)').onError, 'continueRegularOutput');
  assert.ok(nodo('Pausa'));
  assert.equal(flujo.settings.saveDataSuccessExecution, 'none', 'no guarda las ejecuciones con los mails de los suscriptores');
  assert.equal(typeof armarFlujo, 'function');
});

test('config: N8N_CAMPANAS_URL y su secreto', () => {
  const url = 'https://n8n.ejemplo.com/webhook/vezza-shop-campanas';
  const config = (env) => leerConfig({ SECRETO_SESION: 'secreto-de-prueba-de-al-menos-32-caracteres', ...env });
  assert.deepEqual(config({ N8N_CAMPANAS_URL: url, N8N_WEBHOOK_SECRET: ' compartido ' }).campanas, { url, secreto: 'compartido' });
  assert.deepEqual(config({ N8N_CAMPANAS_URL: url, N8N_CAMPANAS_SECRET: 'propio', N8N_WEBHOOK_SECRET: 'compartido' }).campanas, { url, secreto: 'propio' });
  assert.equal(config({}).campanas, null);
});

test('eliminar un cliente borra también sus suscriptores, campañas y archivos adjuntos', async () => {
  const { nav, tiendaId, slug } = await tienda('cm-eliminar');
  await suscribir(db, tiendaId, { email: 'a@ejemplo.com', origen: 'tienda' });
  const id = (await (await nav.enviarArchivos('/admin/campanas', { ...CAMPOS, adjuntos: pdf() }, { desde: '/admin/campanas/nueva' })).headers.get('location')).split('/').pop();
  await nav.enviar(`/admin/campanas/${id}/enviar`, { confirmo: '1' }, { desde: `/admin/campanas/${id}` });
  assert.equal((await db.prepare('SELECT count(*) AS n FROM campana_envios WHERE campana_id = ?').get(id)).n, 1);
  assert.deepEqual(await eliminarCliente(db, tiendaId, { confirmacion: slug, dirSubidas }), { slug });
  for (const tabla of ['suscriptores', 'campanas']) assert.equal((await db.prepare(`SELECT count(*) AS n FROM ${tabla} WHERE tienda_id = ?`).get(tiendaId)).n, 0);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM campana_adjuntos WHERE campana_id = ?').get(id)).n, 0);
  assert.ok(!existsSync(path.join(dirSubidas, String(tiendaId))));
});
