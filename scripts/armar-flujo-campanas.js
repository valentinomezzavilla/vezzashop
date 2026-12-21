// Arma el flujo de n8n "VEZZA Shop · Campañas" (n8n/campanas.json) a partir del código de sus dos nodos Code, que viven en el repo:
// n8n/campanas-pedido.js y n8n/campanas-armar.js. Así el flujo que se importa en n8n y el código que prueban los tests son el mismo.
//
//   node scripts/armar-flujo-campanas.js     escribe n8n/campanas.json
//
// En n8n: Workflows → Import from file → n8n/campanas.json. Después revisá que "Pedido de VEZZA Shop" tenga la credencial Header Auth con el secreto
// (el mismo valor que N8N_WEBHOOK_SECRET) y "Enviar mail (Hostinger)" la SMTP de info@vezza.shop, y activá el flujo. Su URL de producción
// (https://tu-n8n/webhook/vezza-shop-campanas) va en N8N_CAMPANAS_URL. Ver "Campañas de mail" en CUENTAS.md.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(import.meta.dirname, '..');
const ARCHIVO_DEL_FLUJO = path.join(RAIZ, 'n8n', 'campanas.json');

// Las credenciales y el flujo de errores del n8n de VEZZA (solo el id y el nombre, nunca el valor del secreto). Si se importa en otro n8n,
// hay que volver a elegirlas en cada nodo. Son las mismas del flujo "VEZZA Shop · Mails de cuentas".
const CREDENCIALES = {
  secretoDelWebhook: { id: 'HrCioYqdRu6KDiM6', name: 'VEZZA Shop · Secreto del webhook de cuentas' },
  smtp: { id: 'JjUCJZv3X8aPoEli', name: 'SMTP account' },
};
const FLUJO_DE_ERRORES = 'uvPis6hStR8EmYoX'; // "VEZZA · Alerta de errores"
const PAUSA_ENTRE_MAILS = 2; // segundos: el correo de Hostinger limita cuántos mails salen por minuto

const id = (n) => `d4a1b7c3-6e2f-4d8a-9b50-0000000000${String(n).padStart(2, '0')}`;

const NOTA_DEL_FLUJO = [
  '## VEZZA Shop · Campañas',
  'Lo llama VEZZA Shop cuando una tienda envía una campaña de ofertas a sus suscriptores, o se manda una prueba (evento `campana`, ver `src/campanas.js` en el repo). Cada aviso trae un lote de hasta 25 destinatarios.',
  '',
  '1. **Pedido de VEZZA Shop**: recibe el aviso. El secreto lo valida el nodo (Header Auth).',
  '2. **Validar el pedido**: revisa todo (asunto, mail armado, destinatarios, adjuntos). Los adjuntos solo pueden ser links https de `/subidas/` de la plataforma.',
  '3. **Responder 202**: le contesta enseguida a la plataforma; el resto sigue por su cuenta.',
  '4. **Armar un mail por destinatario**: baja los adjuntos una sola vez y le pone a cada mail su propio link de baja. Si un adjunto no baja, el flujo falla antes de mandar nada.',
  '5. **Uno por uno** → **Enviar mail (Hostinger)** → **Pausa**: manda de a un mail, con una pausa para no pasarse del límite del correo. Si uno falla, sigue con los demás.',
  '6. Al terminar, si algún mail no salió, **Hubo mails que no salieron** hace fallar el flujo y avisa el flujo de errores.',
  '',
  'El código de los dos nodos Code vive en el repo (`n8n/campanas-pedido.js` y `n8n/campanas-armar.js`) y este flujo se arma con `node scripts/armar-flujo-campanas.js`.',
].join('\n');

const sigue = (nodo) => ({ main: [[{ node: nodo, type: 'main', index: 0 }]] });

// pedido, armar: el código (el texto) de los dos nodos Code. Devuelve el flujo listo para importar en n8n o crear con su API.
export function armarFlujo({ pedido, armar }) {
  return {
    name: 'VEZZA Shop · Campañas',
    nodes: [
      {
        id: id(1),
        name: 'Qué hace este flujo',
        type: 'n8n-nodes-base.stickyNote',
        typeVersion: 1,
        position: [0, -380],
        parameters: { content: NOTA_DEL_FLUJO, height: 340, width: 1100 },
      },
      {
        id: id(2),
        name: 'Pedido de VEZZA Shop',
        webhookId: 'f3b8a2d6-9c41-4e7a-8d15-7a0c6e9b2f34',
        type: 'n8n-nodes-base.webhook',
        typeVersion: 2.1,
        position: [0, 176],
        parameters: { httpMethod: 'POST', path: 'vezza-shop-campanas', authentication: 'headerAuth', responseMode: 'responseNode', options: {} },
        credentials: { httpHeaderAuth: CREDENCIALES.secretoDelWebhook },
      },
      {
        id: id(3),
        name: 'Validar el pedido',
        notes: 'Why Code: valida el aviso (destinatarios, adjuntos, links, remitente sin saltos de línea); con nodos nativos serían más de cuatro. El código vive en el repo: n8n/campanas-pedido.js.',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [224, 176],
        parameters: { jsCode: pedido },
      },
      {
        id: id(4),
        name: '¿Pedido válido?',
        type: 'n8n-nodes-base.if',
        typeVersion: 2.2,
        position: [448, 176],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{ id: 'c1', leftValue: '={{ $json.valido }}', rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
            combinator: 'and',
          },
          options: {},
        },
      },
      {
        id: id(5),
        name: 'Responder 202',
        type: 'n8n-nodes-base.respondToWebhook',
        typeVersion: 1.5,
        position: [672, 80],
        parameters: { respondWith: 'json', responseBody: '={{ { recibido: true } }}', options: { responseCode: 202 } },
      },
      {
        id: id(6),
        name: 'Responder error 400',
        type: 'n8n-nodes-base.respondToWebhook',
        typeVersion: 1.5,
        position: [672, 320],
        parameters: { respondWith: 'json', responseBody: '={{ { ok: false, errors: $json.errores } }}', options: { responseCode: 400 } },
      },
      {
        id: id(7),
        name: 'Armar un mail por destinatario',
        notes: 'Why Code: baja los adjuntos una sola vez (this.helpers) y arma un item por destinatario con su link de baja; con nodos nativos habría que bajar cada archivo por cada destinatario. El código vive en el repo: n8n/campanas-armar.js.',
        type: 'n8n-nodes-base.code',
        typeVersion: 2,
        position: [896, 80],
        parameters: { jsCode: armar },
      },
      {
        id: id(8),
        name: 'Uno por uno',
        type: 'n8n-nodes-base.splitInBatches',
        typeVersion: 3,
        position: [1120, 80],
        parameters: { batchSize: 1, options: {} },
      },
      {
        id: id(9),
        name: 'Enviar mail (Hostinger)',
        notes: 'Si un mail falla (después de reintentar) no corta el envío: sigue con el próximo, y "¿Algún mail falló?" avisa al final.',
        type: 'n8n-nodes-base.emailSend',
        typeVersion: 2.1,
        position: [1344, 176],
        retryOnFail: true,
        maxTries: 2,
        waitBetweenTries: 1500,
        onError: 'continueRegularOutput',
        parameters: {
          fromEmail: '={{ $json.desde }}',
          toEmail: '={{ $json.para }}',
          subject: '={{ $json.asunto }}',
          emailFormat: 'both',
          text: '={{ $json.text }}',
          html: '={{ $json.html }}',
          options: { appendAttribution: false, replyTo: '={{ $json.responderA }}', fileAttachments: '={{ $json.adjuntos }}' },
        },
        credentials: { smtp: CREDENCIALES.smtp },
      },
      {
        id: id(10),
        name: 'Pausa',
        type: 'n8n-nodes-base.wait',
        typeVersion: 1.1,
        position: [1568, 176],
        parameters: { amount: PAUSA_ENTRE_MAILS, unit: 'seconds' },
      },
      {
        id: id(11),
        name: '¿Algún mail falló?',
        type: 'n8n-nodes-base.if',
        typeVersion: 2.2,
        position: [1344, -40],
        parameters: {
          conditions: {
            options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
            conditions: [{
              id: 'c2',
              leftValue: '={{ $input.all().filter((i) => i.json.error).length }}',
              rightValue: 0,
              operator: { type: 'number', operation: 'gt' },
            }],
            combinator: 'and',
          },
          options: {},
        },
      },
      {
        id: id(12),
        name: 'Hubo mails que no salieron',
        type: 'n8n-nodes-base.stopAndError',
        typeVersion: 1,
        position: [1568, -40],
        parameters: { errorMessage: '={{ "Campaña " + $("Validar el pedido").first().json.idCampana + ": " + $input.all().filter((i) => i.json.error).length + " mail(s) no salieron" }}' },
      },
    ],
    connections: {
      'Pedido de VEZZA Shop': sigue('Validar el pedido'),
      'Validar el pedido': sigue('¿Pedido válido?'),
      '¿Pedido válido?': { main: [[{ node: 'Responder 202', type: 'main', index: 0 }], [{ node: 'Responder error 400', type: 'main', index: 0 }]] },
      'Responder 202': sigue('Armar un mail por destinatario'),
      'Armar un mail por destinatario': sigue('Uno por uno'),
      // La salida 0 de "Loop Over Items" es "terminó"; la 1, "el próximo".
      'Uno por uno': { main: [[{ node: '¿Algún mail falló?', type: 'main', index: 0 }], [{ node: 'Enviar mail (Hostinger)', type: 'main', index: 0 }]] },
      'Enviar mail (Hostinger)': sigue('Pausa'),
      Pausa: sigue('Uno por uno'),
      '¿Algún mail falló?': { main: [[{ node: 'Hubo mails que no salieron', type: 'main', index: 0 }], []] },
    },
    // Sin guardar las ejecuciones que salen bien: llevan los mails de los suscriptores. Las que fallan se guardan para poder ver qué pasó.
    settings: { executionOrder: 'v1', executionTimeout: 900, errorWorkflow: FLUJO_DE_ERRORES, saveDataSuccessExecution: 'none', saveManualExecutions: false },
  };
}

export function flujoDesdeElRepo() {
  const leer = (nombre) => readFileSync(path.join(RAIZ, 'n8n', nombre), 'utf8');
  return armarFlujo({ pedido: leer('campanas-pedido.js'), armar: leer('campanas-armar.js') });
}

export const textoDelFlujo = () => `${JSON.stringify(flujoDesdeElRepo(), null, 2)}\n`;
export { ARCHIVO_DEL_FLUJO };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(ARCHIVO_DEL_FLUJO, textoDelFlujo());
  console.log(`Listo: ${path.relative(process.cwd(), ARCHIVO_DEL_FLUJO)}`);
}
