// Arma el flujo de n8n "VEZZA Shop · Casillas" (n8n/casillas.json) a partir del código de sus tres nodos Code, que viven en el repo:
// n8n/casillas-pedido.js, n8n/casillas-elegir.js y n8n/casillas-respuesta.js. Así el flujo que se importa en n8n y el código que prueban los tests son el mismo.
//
//   node scripts/armar-flujo-casillas.js          escribe n8n/casillas.json
//
// En n8n: Workflows → Import from file → n8n/casillas.json. Después:
//  1. Creá una credencial "Header Auth" llamada "Hostinger API" con Name = Authorization y Value = Bearer <tu token> (el token se crea en hPanel → Perfil → API).
//     Elegila en los tres nodos que hablan con Hostinger (Crear casilla, Buscar la casilla y Cambiar la clave).
//  2. En el nodo "Validar el pedido" completá ID_DEL_PEDIDO_DE_CORREO (el id de tu pedido de Hostinger Email: GET https://developers.hostinger.com/api/mail/v1/orders).
//  3. En el nodo Webhook elegí la credencial Header Auth con el secreto (el mismo valor que N8N_WEBHOOK_SECRET) y activá el flujo.
// Su URL de producción (https://tu-n8n/webhook/vezza-shop-casillas) va en N8N_CASILLAS_URL. Ver "Casilla de mail propia" en el README.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(import.meta.dirname, '..');
const ARCHIVO_DEL_FLUJO = path.join(RAIZ, 'n8n', 'casillas.json');

// El secreto del webhook y el flujo de errores del n8n de VEZZA (solo el id y el nombre, nunca el valor). Si se importa en otro n8n, hay que volver a elegirlos.
const CREDENCIAL_DEL_WEBHOOK = { id: 'HrCioYqdRu6KDiM6', name: 'VEZZA Shop · Secreto del webhook de cuentas' };
const FLUJO_DE_ERRORES = 'uvPis6hStR8EmYoX'; // "VEZZA · Alerta de errores"
const API = 'https://developers.hostinger.com/api/mail/v1';

const id = (n) => `c3f5a7b9-2d4e-4f6a-8b1c-0000000000${String(n).padStart(2, '0')}`;
const sigue = (...nodos) => ({ main: [nodos.map((node) => ({ node, type: 'main', index: 0 }))] });

const NOTA_DEL_FLUJO = [
  '## VEZZA Shop · Casillas',
  'Lo llama VEZZA Shop para crear y cuidar la casilla de mail de cada tienda (por ejemplo camisetas@vezzadev.com) en Hostinger (evento `casilla_pedida`, ver `src/casillas.js` en el repo).',
  '',
  '1. **Pedido de VEZZA Shop**: recibe el pedido. El secreto lo valida el nodo (Header Auth).',
  '2. **Validar el pedido**: revisa todo. Acá se completa `ID_DEL_PEDIDO_DE_CORREO` (una sola vez).',
  '3. **Responder 202**: le contesta enseguida a la plataforma y el resto sigue por su cuenta.',
  '4. **Crear casilla** (acción `crear`) o **Cambiar la clave** (acciones `clave`, `suspender` y `reactivar`: suspender es dejarla con una clave que nadie conoce; reactivar, ponerle una provisoria). Si no se conoce el id de la casilla, **Buscar la casilla** lo averigua.',
  '5. **Armar la respuesta** y **Entregar el resultado**: le cuenta a la plataforma si salió bien, con el token de ese pedido. Si no llega, la plataforma da el pedido por fallido a los 15 minutos.',
  '',
  '**Este flujo no guarda sus ejecuciones** a propósito: el aviso lleva una contraseña. El token de Hostinger va en una credencial, nunca en un nodo.',
  'El código de los tres nodos Code vive en el repo (`n8n/casillas-*.js`) y este flujo se arma con `node scripts/armar-flujo-casillas.js`.',
].join('\n');

const llamadaAHostinger = ({ n, nombre, notas, posicion, metodo, url, cuerpo }) => ({
  id: id(n),
  name: nombre,
  notes: notas,
  type: 'n8n-nodes-base.httpRequest',
  typeVersion: 4.2,
  position: posicion,
  parameters: {
    method: metodo,
    url,
    authentication: 'genericCredentialType',
    genericAuthType: 'httpHeaderAuth',
    ...(cuerpo ? { sendBody: true, contentType: 'json', specifyBody: 'json', jsonBody: cuerpo } : {}),
    // Se quiere el código y el cuerpo de Hostinger también cuando falla: el nodo siguiente los convierte en un mensaje para la plataforma.
    options: { timeout: 20000, response: { response: { fullResponse: true, neverError: true } } },
  },
});

// validar, elegir, respuesta: el código (el texto) de los tres nodos Code. Devuelve el flujo listo para importar en n8n o crear con su API.
export function armarFlujo({ validar, elegir, respuesta }) {
  return {
    name: 'VEZZA Shop · Casillas',
    nodes: [
      { id: id(1), name: 'Qué hace este flujo', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, -360], parameters: { content: NOTA_DEL_FLUJO, height: 320, width: 1300 } },
      {
        id: id(2),
        name: 'Pedido de VEZZA Shop',
        webhookId: 'f4b6d8a1-3c5e-4a7b-9d2f-6a1e8c3b5d70',
        type: 'n8n-nodes-base.webhook',
        typeVersion: 2.1,
        position: [0, 240],
        parameters: { httpMethod: 'POST', path: 'vezza-shop-casillas', authentication: 'headerAuth', responseMode: 'responseNode', options: {} },
        credentials: { httpHeaderAuth: CREDENCIAL_DEL_WEBHOOK },
      },
      {
        id: id(3),
        name: 'Validar el pedido',
        notes: 'Why Code: valida el pedido (ids, token, destino de la entrega, nombre y contraseña) con reglas que con nodos nativos serían más de cuatro. El código vive en el repo: n8n/casillas-pedido.js. Acá se completa ID_DEL_PEDIDO_DE_CORREO.',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [224, 240],
        parameters: { jsCode: validar },
      },
      {
        id: id(4),
        name: '¿Pedido válido?',
        type: 'n8n-nodes-base.if',
        typeVersion: 2.2,
        position: [448, 240],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{ id: 'c1', leftValue: '={{ $json.valido }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
            combinator: 'and',
          },
          options: {},
        },
      },
      { id: id(5), name: 'Responder 202', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.5, position: [672, 140], parameters: { respondWith: 'json', responseBody: '={{ { recibido: true } }}', options: { responseCode: 202 } } },
      {
        id: id(6),
        name: 'Responder error 400',
        type: 'n8n-nodes-base.respondToWebhook',
        typeVersion: 1.5,
        position: [672, 420],
        parameters: { respondWith: 'json', responseBody: '={{ { ok: false, errors: $json.errores } }}', options: { responseCode: 400 } },
      },
      {
        id: id(7),
        name: '¿Hay que crearla?',
        type: 'n8n-nodes-base.if',
        typeVersion: 2.2,
        position: [896, 140],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{ id: 'c2', leftValue: '={{ $json.pedido.accion }}', rightValue: 'crear', operator: { type: 'string', operation: 'equals' } }],
            combinator: 'and',
          },
          options: {},
        },
      },
      llamadaAHostinger({
        n: 8,
        nombre: 'Crear casilla',
        notas: `POST ${API}/orders/{orderId}/mailboxes con local_part (lo de antes de la @) y password. Elegí acá la credencial "Hostinger API". El dominio sale del pedido de correo.`,
        posicion: [1120, 40],
        metodo: 'POST',
        url: `=${API}/orders/{{ $json.pedido.ordenId }}/mailboxes`,
        cuerpo: '={{ JSON.stringify({ local_part: $json.pedido.usuario, password: $json.pedido.clave }) }}',
      }),
      {
        id: id(9),
        name: '¿Ya tenemos el id?',
        type: 'n8n-nodes-base.if',
        typeVersion: 2.2,
        position: [1120, 240],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{ id: 'c3', leftValue: '={{ $json.pedido.buzonId }}', rightValue: '', operator: { type: 'string', operation: 'notEmpty', singleValue: true } }],
            combinator: 'and',
          },
          options: {},
        },
      },
      llamadaAHostinger({
        n: 10,
        nombre: 'Buscar la casilla',
        notas: `GET ${API}/orders/{orderId}/mailboxes: la lista de casillas, para averiguar el id de esta. Elegí acá la credencial "Hostinger API".`,
        posicion: [1344, 340],
        metodo: 'GET',
        url: `=${API}/orders/{{ $json.pedido.ordenId }}/mailboxes`,
      }),
      {
        id: id(11),
        name: 'Elegir la casilla',
        notes: 'Why Code: busca la casilla por su nombre en una lista cuya forma puede variar. El código vive en el repo: n8n/casillas-elegir.js.',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [1568, 340],
        parameters: { jsCode: elegir },
      },
      llamadaAHostinger({
        n: 12,
        nombre: 'Cambiar la clave',
        notas: `PATCH ${API}/mailboxes/{mailboxId}/password. Sirve para el olvido de clave (provisoria), para suspender (una clave que nadie conoce) y para reactivar. Elegí acá la credencial "Hostinger API".`,
        posicion: [1792, 240],
        metodo: 'PATCH',
        url: `=${API}/mailboxes/{{ $json.pedido.buzonId }}/password`,
        cuerpo: '={{ JSON.stringify({ password: $json.pedido.clave }) }}',
      }),
      {
        id: id(13),
        name: 'Armar la respuesta',
        notes: 'Why Code: convierte lo que contestó Hostinger en el resultado para la plataforma (sin la contraseña). El código vive en el repo: n8n/casillas-respuesta.js.',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [2016, 140],
        parameters: { jsCode: respuesta },
      },
      {
        id: id(14),
        name: 'Entregar el resultado',
        notes: 'POST a la plataforma con el token de este pedido. Si falla tres veces, el flujo falla y avisa el flujo de errores; la plataforma da el pedido por fallido a los 15 minutos.',
        type: 'n8n-nodes-base.httpRequest',
        typeVersion: 4.5,
        position: [2240, 140],
        retryOnFail: true,
        maxTries: 3,
        waitBetweenTries: 3000,
        parameters: {
          method: 'POST',
          url: '={{ $json.respuesta }}',
          sendBody: true,
          contentType: 'json',
          specifyBody: 'json',
          jsonBody: '={{ JSON.stringify({ token: $json.token, ok: $json.ok, buzonId: $json.buzonId, error: $json.error }) }}',
          options: { timeout: 20000 },
        },
      },
    ],
    connections: {
      'Pedido de VEZZA Shop': sigue('Validar el pedido'),
      'Validar el pedido': sigue('¿Pedido válido?'),
      '¿Pedido válido?': { main: [[{ node: 'Responder 202', type: 'main', index: 0 }], [{ node: 'Responder error 400', type: 'main', index: 0 }]] },
      'Responder 202': sigue('¿Hay que crearla?'),
      '¿Hay que crearla?': { main: [[{ node: 'Crear casilla', type: 'main', index: 0 }], [{ node: '¿Ya tenemos el id?', type: 'main', index: 0 }]] },
      'Crear casilla': sigue('Armar la respuesta'),
      '¿Ya tenemos el id?': { main: [[{ node: 'Cambiar la clave', type: 'main', index: 0 }], [{ node: 'Buscar la casilla', type: 'main', index: 0 }]] },
      'Buscar la casilla': sigue('Elegir la casilla'),
      'Elegir la casilla': sigue('Cambiar la clave'),
      'Cambiar la clave': sigue('Armar la respuesta'),
      'Armar la respuesta': sigue('Entregar el resultado'),
    },
    // Sin guardar ejecuciones: el aviso lleva una contraseña y n8n la guardaría con el resto de los datos.
    settings: { executionOrder: 'v1', executionTimeout: 120, errorWorkflow: FLUJO_DE_ERRORES, saveDataSuccessExecution: 'none', saveDataErrorExecution: 'none', saveManualExecutions: false, saveExecutionProgress: false },
  };
}

export function flujoDesdeElRepo() {
  const leer = (nombre) => readFileSync(path.join(RAIZ, 'n8n', nombre), 'utf8');
  return armarFlujo({ validar: leer('casillas-pedido.js'), elegir: leer('casillas-elegir.js'), respuesta: leer('casillas-respuesta.js') });
}

export const textoDelFlujo = () => `${JSON.stringify(flujoDesdeElRepo(), null, 2)}\n`;
export { ARCHIVO_DEL_FLUJO };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(ARCHIVO_DEL_FLUJO, textoDelFlujo());
  console.log(`Listo: ${path.relative(process.cwd(), ARCHIVO_DEL_FLUJO)}`);
}
