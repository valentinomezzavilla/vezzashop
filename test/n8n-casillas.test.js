// El flujo de n8n "VEZZA Shop · Casillas" (crea y cuida las casillas de mail en Hostinger): sus tres nodos Code (n8n/casillas-*.js) probados con los pedidos que de
// verdad arma la plataforma (src/casillas.js), el flujo que se importa (n8n/casillas.json) y el mail con la contraseña provisoria (n8n/validar-y-armar-mail.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { abrirBase } from '../src/db.js';
import { crearTienda } from '../src/tiendas.js';
import { entregarResultado, generarClave, pedirAccion } from '../src/casillas.js';
import { armarFlujo, flujoDesdeElRepo, textoDelFlujo, ARCHIVO_DEL_FLUJO } from '../scripts/armar-flujo-casillas.js';

const leer = (nombre) => readFileSync(path.join(import.meta.dirname, '..', 'n8n', nombre), 'utf8');
const codigoPedido = leer('casillas-pedido.js');
const codigoElegir = leer('casillas-elegir.js');
const codigoRespuesta = leer('casillas-respuesta.js');
const codigoMail = leer('validar-y-armar-mail.js');

const ORDEN = 'ord-123';
// El código del nodo, con el id del pedido de correo ya completado (como lo deja quien lo configura). `ordenId` vacío: tal cual viene del repo.
const conOrden = (codigo, id = ORDEN) => codigo.replace("const ID_DEL_PEDIDO_DE_CORREO = '';", `const ID_DEL_PEDIDO_DE_CORREO = '${id}';`);
const validar = (body, codigo = conOrden(codigoPedido)) => new Function('$input', codigo)({ first: () => ({ json: { body } }) })[0].json;
const correrElegir = (pedido, respuesta) =>
  new Function('$input', '$', codigoElegir)({ first: () => ({ json: respuesta }) }, (nodo) => {
    assert.equal(nodo, 'Validar el pedido');
    return { first: () => ({ json: { pedido } }) };
  })[0].json;
const correrRespuesta = (pedido, respuesta) =>
  new Function('$input', '$', codigoRespuesta)({ first: () => ({ json: respuesta }) }, (nodo) => {
    assert.equal(nodo, 'Validar el pedido');
    return { first: () => ({ json: { pedido } }) };
  })[0].json;
const correrMail = (body) => new Function('$input', codigoMail)({ first: () => ({ json: { body } }) })[0].json;

// El aviso real: lo que le llega a n8n cuando la plataforma pide una acción (viaja como JSON).
const BASE = 'https://panel.ejemplo.com';
const SECRETO = 'secreto-de-prueba-de-al-menos-32-caracteres';
async function avisoReal(accion = 'crear', { slug = 'camisetas' } = {}) {
  const db = await abrirBase(':memory:');
  const { tienda } = await crearTienda(db, { nombre: 'Camisetas', email: 'dueno@ejemplo.com', slug });
  const avisos = [];
  const avisarCasillas = async (evento, cuerpo) => (avisos.push({ evento, ...cuerpo }), true);
  const opciones = { dominio: 'vezzadev.com', urlBase: BASE, secreto: SECRETO, avisarCasillas };
  await pedirAccion(db, { ...opciones, tienda, accion: 'crear' });
  if (accion !== 'crear') {
    await entregarResultado(db, tienda.id, { token: avisos[0].casilla.token, ok: true, buzonId: 'AC77' }, { secreto: SECRETO });
    if (accion === 'reactivar') {
      await pedirAccion(db, { ...opciones, tienda, accion: 'suspender' });
      await entregarResultado(db, tienda.id, { token: avisos.at(-1).casilla.token, ok: true }, { secreto: SECRETO });
    }
    await pedirAccion(db, { ...opciones, tienda, accion });
  }
  return { db, tienda, aviso: JSON.parse(JSON.stringify(avisos.at(-1))) };
}

// ---------- Validar el pedido ----------

test('los tres nodos compilan', () => {
  for (const codigo of [codigoPedido, codigoElegir, codigoRespuesta]) assert.doesNotThrow(() => new Function('$input', '$', codigo));
});

test('el pedido que arma la plataforma pasa la validación, para cada acción', async () => {
  for (const accion of ['crear', 'clave', 'suspender', 'reactivar']) {
    const { aviso } = await avisoReal(accion);
    const { valido, errores, pedido } = validar(aviso);
    assert.equal(valido, true, `${accion}: ${JSON.stringify(errores)}`);
    assert.deepEqual([pedido.accion, pedido.usuario, pedido.dominio, pedido.ordenId, pedido.id], [accion, 'camisetas', 'vezzadev.com', ORDEN, aviso.casilla.id]);
    assert.equal(pedido.token, aviso.casilla.token);
    assert.equal(pedido.respuesta, `${BASE}/webhooks/casillas/${aviso.casilla.id}`);
    assert.equal(pedido.clave, aviso.clave);
    assert.equal(pedido.buzonId, accion === 'crear' ? '' : 'AC77');
  }
});

test('sin completar ID_DEL_PEDIDO_DE_CORREO el flujo avisa claro y no hace nada', async () => {
  const { aviso } = await avisoReal();
  const { valido, errores } = validar(aviso, codigoPedido);
  assert.equal(valido, false);
  assert.deepEqual(errores, ['Falta completar ID_DEL_PEDIDO_DE_CORREO en el nodo "Validar el pedido"']);
});

test('un pedido armado a mano o con datos malos se rechaza, campo por campo', async () => {
  const { aviso } = await avisoReal();
  const con = (cambios) => {
    const copia = JSON.parse(JSON.stringify(aviso));
    for (const [ruta, valor] of Object.entries(cambios)) {
      const partes = ruta.split('.');
      const ultimo = partes.pop();
      const destino = partes.reduce((o, p) => o[p], copia);
      if (valor === undefined) delete destino[ultimo];
      else destino[ultimo] = valor;
    }
    return validar(copia);
  };
  const malos = {
    evento: [{ evento: 'otro' }, ['evento']],
    accion: [{ accion: 'borrar' }, ['accion']],
    'sin id': [{ 'casilla.id': 0 }, ['casilla.id', 'casilla.respuesta']],
    token: [{ 'casilla.token': 'corto' }, ['casilla.token']],
    'usuario con @': [{ usuario: 'a@b.com' }, ['usuario']],
    'usuario en mayúsculas': [{ usuario: 'Camisetas' }, ['usuario']],
    'usuario con espacio': [{ usuario: 'mi tienda' }, ['usuario']],
    'usuario vacío': [{ usuario: '' }, ['usuario']],
    'usuario muy largo': [{ usuario: 'a'.repeat(51) }, ['usuario']],
    'dominio con ruta': [{ dominio: 'vezzadev.com/x' }, ['dominio']],
    'clave corta': [{ clave: 'Ab1!' }, ['clave']],
    'clave sin símbolo': [{ clave: 'Abcdefgh1234' }, ['clave']],
    'clave sin mayúscula': [{ clave: 'abcdefg1!' }, ['clave']],
    'clave con espacio': [{ clave: 'Abcdef 1!xyz' }, ['clave']],
    'clave que no es texto': [{ clave: 12345678 }, ['clave']],
    'id de la casilla con símbolos': [{ buzonId: 'AC/../1' }, ['buzonId']],
  };
  for (const [nombre, [cambios, esperados]] of Object.entries(malos)) {
    const { valido, errores } = con(cambios);
    assert.equal(valido, false, nombre);
    assert.deepEqual(errores, esperados, nombre);
  }
  assert.equal(validar(null).valido, false);
  assert.equal(validar({}).valido, false);
  assert.equal(validar('texto').valido, false);
});

test('la entrega solo puede ir a la plataforma, a /webhooks/casillas/<id> de esa tienda y nunca a una IP o a localhost', async () => {
  const { aviso } = await avisoReal();
  const id = aviso.casilla.id;
  const malas = [
    'http://panel.ejemplo.com/webhooks/casillas/' + id,
    `https://localhost/webhooks/casillas/${id}`,
    `https://127.0.0.1/webhooks/casillas/${id}`,
    `https://169.254.169.254/webhooks/casillas/${id}`,
    `https://[::1]/webhooks/casillas/${id}`,
    `https://panel.ejemplo.com/webhooks/casillas/${id + 1}`,
    `https://panel.ejemplo.com/webhooks/maquetas/${id}`,
    `https://panel.ejemplo.com/webhooks/casillas/${id}/`,
    `https://panel.ejemplo.com/webhooks/casillas/${id}?x=1`,
    `https://panel.ejemplo.com:8443/webhooks/casillas/${id}`,
    `https://usuario:clave@panel.ejemplo.com/webhooks/casillas/${id}`,
    `https://panel.ejemplo.com@evil.com/webhooks/casillas/${id}`,
    ` https://panel.ejemplo.com/webhooks/casillas/${id}`,
  ];
  for (const respuesta of malas) {
    const copia = JSON.parse(JSON.stringify(aviso));
    copia.casilla.respuesta = respuesta;
    const { valido, errores } = validar(copia);
    assert.equal(valido, false, respuesta);
    assert.ok(errores.includes('casilla.respuesta'), respuesta);
  }
  // Con el dominio de la plataforma escrito en el nodo, ningún otro sirve.
  const fijo = (codigo) => codigo.replace("const DOMINIO_DE_LA_PLATAFORMA = '';", "const DOMINIO_DE_LA_PLATAFORMA = 'panel.ejemplo.com';");
  assert.equal(validar(aviso, fijo(conOrden(codigoPedido))).valido, true);
  const otro = JSON.parse(JSON.stringify(aviso));
  otro.casilla.respuesta = `https://otro-panel.com/webhooks/casillas/${id}`;
  assert.deepEqual(validar(otro, fijo(conOrden(codigoPedido))).errores, ['casilla.respuesta']);
  // Y con el dominio de las casillas escrito, no se crean en otro.
  const dominioFijo = (codigo) => codigo.replace("const DOMINIO_DE_LAS_CASILLAS = '';", "const DOMINIO_DE_LAS_CASILLAS = 'vezzadev.com';");
  assert.equal(validar(aviso, dominioFijo(conOrden(codigoPedido))).valido, true);
  assert.deepEqual(validar({ ...aviso, dominio: 'ajeno.com' }, dominioFijo(conOrden(codigoPedido))).errores, ['dominio']);
});

// ---------- Elegir la casilla y armar la respuesta ----------

test('elegir la casilla: la busca por nombre en la lista, sea cual sea la forma en que Hostinger la devuelva', () => {
  const pedido = { usuario: 'camisetas', buzonId: '' };
  const lista = [{ id: 'A1', local_part: 'otra' }, { id: 'B2', local_part: 'camisetas' }, { id: 'C3', email: 'camisetas2@vezzadev.com' }];
  for (const cuerpo of [lista, { data: lista }, { mailboxes: lista }, { items: lista }]) {
    assert.equal(correrElegir(pedido, { statusCode: 200, body: cuerpo }).pedido.buzonId, 'B2');
  }
  assert.equal(correrElegir(pedido, { body: [{ id: 'Z9', email: 'Camisetas@vezzadev.com' }] }).pedido.buzonId, 'Z9', 'también por el email, sin importar mayúsculas');
  assert.equal(correrElegir(pedido, { body: [{ id: 'A1', local_part: 'otra' }] }).pedido.buzonId, '', 'si no está, queda vacío');
  assert.equal(correrElegir(pedido, { body: 'raro' }).pedido.buzonId, '');
  assert.equal(correrElegir(pedido, { body: [{ id: 'a/b?c', local_part: 'camisetas' }] }).pedido.buzonId, 'abc', 'el id va a una URL: sin símbolos');
  assert.equal(correrElegir({ usuario: 'camisetas', buzonId: '', clave: 'x' }, { body: lista }).pedido.clave, 'x', 'conserva el resto del pedido');
});

test('armar la respuesta: lo que se le entrega a la plataforma, sin la contraseña', () => {
  const pedido = { accion: 'crear', respuesta: `${BASE}/webhooks/casillas/3`, token: 'T'.repeat(40), clave: 'Abcdef1!xyz', buzonId: '' };
  const ok = correrRespuesta(pedido, { statusCode: 201, body: { id: 'AC42' } });
  assert.deepEqual(ok, { respuesta: pedido.respuesta, token: pedido.token, ok: true, buzonId: 'AC42', error: '' });
  assert.equal(correrRespuesta(pedido, { statusCode: 200, body: { data: { id: 'AC43' } } }).buzonId, 'AC43');
  assert.equal(correrRespuesta(pedido, { statusCode: 200, body: {} }).buzonId, '', 'sin id en la respuesta: la plataforma lo averigua después');

  const cambio = { ...pedido, accion: 'clave', buzonId: 'AC42' };
  assert.deepEqual(correrRespuesta(cambio, { statusCode: 204, body: '' }), { respuesta: pedido.respuesta, token: pedido.token, ok: true, buzonId: 'AC42', error: '' });

  const mal = correrRespuesta(pedido, { statusCode: 422, body: { message: `La contraseña ${pedido.clave} es muy común\n\n y el cupo\u0000 se agotó ` + 'x'.repeat(300) } });
  assert.equal(mal.ok, false);
  assert.ok(mal.error.startsWith('Hostinger respondió 422: La contraseña *** es muy común y el cupo se agotó'), mal.error);
  assert.ok(!JSON.stringify(mal).includes(pedido.clave), 'la contraseña nunca sale');
  assert.ok(!/[\n\u0000]/.test(mal.error) && mal.error.length < 220);
  assert.match(correrRespuesta(pedido, { statusCode: 500, body: '<html>caído</html>' }).error, /^Hostinger respondió 500: <html>caído<\/html>\.$/);
  assert.match(correrRespuesta({ ...cambio, buzonId: '' }, { statusCode: 404, body: {} }).error, /No encontramos la casilla/);
  assert.equal(correrRespuesta(pedido, { statusCode: undefined, body: undefined }).ok, false);
});

// ---------- El flujo ----------

const flujo = flujoDesdeElRepo();
const nodo = (nombre) => flujo.nodes.find((n) => n.name === nombre);

test('n8n/casillas.json es lo que arma el script con el código del repo (si cambia un nodo, se vuelve a armar)', () => {
  assert.equal(readFileSync(ARCHIVO_DEL_FLUJO, 'utf8'), textoDelFlujo(), 'corré: node scripts/armar-flujo-casillas.js');
  assert.deepEqual(JSON.parse(readFileSync(ARCHIVO_DEL_FLUJO, 'utf8')), flujo);
  assert.equal(nodo('Validar el pedido').parameters.jsCode, codigoPedido);
  assert.equal(nodo('Elegir la casilla').parameters.jsCode, codigoElegir);
  assert.equal(nodo('Armar la respuesta').parameters.jsCode, codigoRespuesta);
  assert.equal(armarFlujo({ validar: 'a', elegir: 'b', respuesta: 'c' }).nodes.length, flujo.nodes.length);
});

test('el flujo: conexiones completas, responde enseguida y cada acción llega a la entrega', () => {
  const nombres = new Set(flujo.nodes.map((n) => n.name));
  assert.equal(nombres.size, flujo.nodes.length, 'sin nombres repetidos');
  assert.equal(new Set(flujo.nodes.map((n) => n.id)).size, flujo.nodes.length, 'ni ids repetidos');
  for (const [origen, { main }] of Object.entries(flujo.connections)) {
    assert.ok(nombres.has(origen), origen);
    for (const destinos of main) for (const { node } of destinos) assert.ok(nombres.has(node), `${origen} → ${node}`);
  }
  // Todo nodo (menos la nota y los que cierran) tiene una salida.
  const conSalida = new Set(Object.keys(flujo.connections));
  for (const n of flujo.nodes) {
    if (['Qué hace este flujo', 'Responder error 400', 'Entregar el resultado'].includes(n.name)) continue;
    assert.ok(conSalida.has(n.name), `${n.name} no lleva a ningún lado`);
  }
  // Se contesta (202) antes de hablar con Hostinger.
  const ruta = (desde) => (flujo.connections[desde]?.main ?? []).flat().map((c) => c.node);
  assert.deepEqual(ruta('Pedido de VEZZA Shop'), ['Validar el pedido']);
  assert.deepEqual(ruta('Responder 202'), ['¿Hay que crearla?']);
  // Desde la respuesta 202 se llega a la entrega por las dos ramas: crear y cambiar la clave.
  const alcanza = (desde, hasta, vistos = new Set()) => (desde === hasta ? true : vistos.has(desde) ? false : (vistos.add(desde), ruta(desde).some((s) => alcanza(s, hasta, vistos))));
  assert.ok(alcanza('Crear casilla', 'Entregar el resultado') && alcanza('Cambiar la clave', 'Entregar el resultado') && alcanza('Buscar la casilla', 'Cambiar la clave'));
  assert.ok(!alcanza('Responder error 400', 'Crear casilla'), 'un pedido inválido no llega a Hostinger');
  assert.deepEqual((flujo.connections['¿Hay que crearla?'].main[0]).map((c) => c.node), ['Crear casilla']);
  assert.deepEqual((flujo.connections['¿Ya tenemos el id?'].main[0]).map((c) => c.node), ['Cambiar la clave'], 'con el id conocido va directo');
  assert.deepEqual((flujo.connections['¿Ya tenemos el id?'].main[1]).map((c) => c.node), ['Buscar la casilla'], 'sin el id, primero lo busca');
});

test('el flujo habla con Hostinger como dice su documentación, y siempre se lee la respuesta aunque falle', () => {
  const crear = nodo('Crear casilla').parameters;
  assert.equal(crear.method, 'POST');
  assert.equal(crear.url, '=https://developers.hostinger.com/api/mail/v1/orders/{{ $json.pedido.ordenId }}/mailboxes');
  assert.equal(crear.jsonBody, '={{ JSON.stringify({ local_part: $json.pedido.usuario, password: $json.pedido.clave }) }}');
  const clave = nodo('Cambiar la clave').parameters;
  assert.equal(clave.method, 'PATCH');
  assert.equal(clave.url, '=https://developers.hostinger.com/api/mail/v1/mailboxes/{{ $json.pedido.buzonId }}/password');
  assert.equal(clave.jsonBody, '={{ JSON.stringify({ password: $json.pedido.clave }) }}');
  const buscar = nodo('Buscar la casilla').parameters;
  assert.deepEqual([buscar.method, buscar.url], ['GET', '=https://developers.hostinger.com/api/mail/v1/orders/{{ $json.pedido.ordenId }}/mailboxes']);
  for (const p of [crear, clave, buscar]) {
    assert.deepEqual([p.authentication, p.genericAuthType], ['genericCredentialType', 'httpHeaderAuth'], 'el token de Hostinger va en una credencial');
    assert.deepEqual(p.options.response.response, { fullResponse: true, neverError: true });
  }
  const entrega = nodo('Entregar el resultado');
  assert.equal(entrega.parameters.url, '={{ $json.respuesta }}');
  assert.equal(entrega.parameters.jsonBody, '={{ JSON.stringify({ token: $json.token, ok: $json.ok, buzonId: $json.buzonId, error: $json.error }) }}');
  assert.deepEqual([entrega.retryOnFail, entrega.maxTries], [true, 3]);
  assert.ok(!entrega.parameters.jsonBody.includes('clave'), 'la contraseña no se devuelve');
});

test('el flujo no guarda sus ejecuciones (llevan una contraseña) y no trae ningún secreto', () => {
  assert.deepEqual(
    [flujo.settings.saveDataSuccessExecution, flujo.settings.saveDataErrorExecution, flujo.settings.saveManualExecutions, flujo.settings.saveExecutionProgress],
    ['none', 'none', false, false],
  );
  assert.equal(flujo.settings.errorWorkflow, 'uvPis6hStR8EmYoX', 'los fallos avisan al flujo de alertas');
  const texto = JSON.stringify(flujo);
  assert.ok(!/Bearer\s+\S{10,}|eyJ[A-Za-z0-9_-]{20,}/.test(texto), 'ningún token');
  // Solo el webhook lleva una credencial (por id y nombre); las de Hostinger las elige quien lo configura.
  const conCredencial = flujo.nodes.filter((n) => n.credentials).map((n) => n.name);
  assert.deepEqual(conCredencial, ['Pedido de VEZZA Shop']);
  assert.equal(nodo('Pedido de VEZZA Shop').parameters.authentication, 'headerAuth');
  assert.equal(nodo('Pedido de VEZZA Shop').parameters.path, 'vezza-shop-casillas');
  assert.match(codigoPedido, /const ID_DEL_PEDIDO_DE_CORREO = '';/, 'el repo no trae el id de ningún pedido real');
});

// ---------- El mail con la contraseña provisoria ----------

test('casilla_clave_provisoria: el aviso real que arma la plataforma se convierte en un mail de VEZZA Shop con la contraseña', async () => {
  const enviados = [];
  const db = await abrirBase(':memory:');
  const { tienda: tienda } = await crearTienda(db, { nombre: 'Camisetas <Ana>', email: 'Dueno@Ejemplo.com', slug: 'camisetas' });
  const avisos = [];
  const opciones = { dominio: 'vezzadev.com', urlBase: BASE, secreto: SECRETO, avisarCasillas: async (e, c) => (avisos.push(c), true) };
  await pedirAccion(db, { ...opciones, tienda: tienda, accion: 'crear' });
  await entregarResultado(db, tienda.id, { token: avisos[0].casilla.token, ok: true, buzonId: 'AC1' }, { secreto: SECRETO });
  await pedirAccion(db, { ...opciones, tienda: tienda, accion: 'clave' });
  await entregarResultado(db, tienda.id, { token: avisos[1].casilla.token, ok: true }, { secreto: SECRETO, urlBase: BASE, avisar: async (evento, datos) => (enviados.push({ evento, ...JSON.parse(JSON.stringify(datos)) }), true) });

  assert.equal(enviados.length, 1);
  const mail = correrMail(enviados[0]);
  assert.equal(mail.valido, true, JSON.stringify(mail.errores));
  assert.equal(mail.destino, 'dueno@ejemplo.com');
  assert.equal(mail.desde, 'VEZZA Shop <info@vezzadev.com>');
  assert.equal(mail.asunto, 'La contraseña provisoria de tu casilla · VEZZA Shop');
  const clave = avisos[1].clave;
  assert.ok(mail.html.includes(clave) && mail.text.includes(`Contraseña provisoria: ${clave}`), 'la contraseña va tal cual, en el HTML y en el texto');
  assert.ok(mail.html.includes('camisetas@vezzadev.com') && mail.text.includes('Tu casilla: camisetas@vezzadev.com'));
  assert.ok(mail.html.includes('href="https://mail.hostinger.com"'));
  assert.ok(mail.html.includes('Camisetas &lt;Ana&gt;') && !mail.html.includes('Camisetas <Ana>'), 'escapa el HTML del nombre de la tienda');
  for (const campo of ['html', 'text', 'asunto']) assert.doesNotMatch(mail[campo], /undefined|\[object Object\]|NaN|\bnull\b/, campo);
});

test('casilla_clave_provisoria al reactivar la tienda dice que la casilla volvió; y un aviso armado a mano con datos malos se rechaza', () => {
  const base = { evento: 'casilla_clave_provisoria', email: 'ana@correo.com', tienda: { nombre: 'Casa Ana' }, casilla: { direccion: 'casa-ana@vezzadev.com' }, clave: generarClave(), urlWebmail: 'https://mail.hostinger.com', urlPanel: `${BASE}/admin/cuenta#casilla`, reactivada: true };
  const volvio = correrMail(base);
  assert.equal(volvio.valido, true);
  assert.equal(volvio.asunto, 'Tu casilla de mail volvió · VEZZA Shop');
  assert.ok(volvio.html.includes('Reactivamos tu tienda Casa Ana'));

  const malos = {
    'sin email': [{ email: '' }, 'email'],
    'dirección rara': [{ casilla: { direccion: 'no-es-un-mail' } }, 'casilla.direccion'],
    'clave corta': [{ clave: 'Ab1!' }, 'clave'],
    'clave con espacios': [{ clave: 'una clave con espacios' }, 'clave'],
    'clave que no es texto': [{ clave: ['a'] }, 'clave'],
    'link que no es https': [{ urlWebmail: 'http://mail.hostinger.com' }, 'urlWebmail'],
    'link con javascript': [{ urlWebmail: 'javascript:alert(1)' }, 'urlWebmail'],
  };
  for (const [nombre, [cambios, campo]] of Object.entries(malos)) {
    const r = correrMail({ ...base, ...cambios });
    assert.equal(r.valido, false, nombre);
    assert.ok(r.errores.includes(campo), `${nombre}: ${r.errores}`);
  }
  // Una contraseña con caracteres de HTML se escapa en el mail pero no se cambia.
  const rara = correrMail({ ...base, clave: 'Ab1!<b>&"xyz' });
  assert.equal(rara.valido, true);
  assert.ok(rara.html.includes('Ab1!&lt;b&gt;&amp;&quot;xyz') && rara.text.includes('Ab1!<b>&"xyz'));
});
