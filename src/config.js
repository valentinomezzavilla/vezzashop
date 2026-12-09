import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const RAIZ = path.resolve(import.meta.dirname, '..');

// El .env vive fuera del repo. Se busca en este orden:
//  1. la ruta de la variable ARCHIVO_ENV
//  2. ~/.config/plataforma-tiendas/.env
//  3. .env en la raíz del proyecto (ignorado por git)
export function cargarEnv() {
  if (process.env.ARCHIVO_ENV && !existsSync(process.env.ARCHIVO_ENV)) {
    throw new Error(`ARCHIVO_ENV apunta a ${process.env.ARCHIVO_ENV}, pero ese archivo no existe`);
  }
  const candidatos = [
    process.env.ARCHIVO_ENV,
    path.join(homedir(), '.config', 'plataforma-tiendas', '.env'),
    path.join(RAIZ, '.env'),
  ].filter(Boolean);
  const archivo = candidatos.find((ruta) => existsSync(ruta)) ?? null;
  if (archivo) process.loadEnvFile(archivo);
  return archivo;
}

// PostgreSQL: DATABASE_URL (postgres://usuario:clave@host:5432/base). En producción es obligatoria.
// Sin ella, en tu compu se usa PGlite (un Postgres que corre dentro de Node) guardado en ./data/pglite.
function leerUrlBase(env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  if (env.NODE_ENV === 'production') {
    throw new Error('Falta DATABASE_URL (la conexión a PostgreSQL). Mirá .env.example y el README.');
  }
  return `pglite:${path.join(RAIZ, 'data', 'pglite')}`;
}

export function leerConfig(env = process.env) {
  if (!env.SECRETO_SESION || env.SECRETO_SESION.length < 32) {
    throw new Error('Falta SECRETO_SESION (mínimo 32 caracteres). Mirá .env.example y el README.');
  }
  return {
    puerto: Number(env.PUERTO ?? 3000),
    produccion: env.NODE_ENV === 'production',
    secretoSesion: env.SECRETO_SESION,
    // El panel se ve en `dominio`; las tiendas, en <slug>.<dominioTiendas>, que por defecto es el mismo `dominio`.
    dominio: (env.DOMINIO || 'localhost').trim().toLowerCase(),
    dominioTiendas: (env.DOMINIO_TIENDAS || env.DOMINIO || 'localhost').trim().toLowerCase(),
    urlBase: leerUrlBase(env),
    dirImportaciones: env.DIR_IMPORTACIONES ?? path.join(RAIZ, 'data', 'importaciones'),
    dirSubidas: env.DIR_SUBIDAS ?? path.join(RAIZ, 'data', 'subidas'),
    // Cómo contactarte, para los avisos que ven los clientes (tienda suspendida, tope del plan): por ejemplo "WhatsApp 351 123 4567".
    contactoPlataforma: (env.CONTACTO_PLATAFORMA ?? '').trim(),
    mercadopago: leerMercadoPago(env),
    mercadopagoTiendas: leerMercadoPagoTiendas(env),
    // Página con los términos y condiciones del servicio: si se configura, el alta pide aceptarlos.
    urlTerminos: (env.URL_TERMINOS ?? '').trim(),
    // La IP pública del servidor, para los dominios propios sin www (un registro A). Opcional: sin ella, se compara con las direcciones del panel.
    ipServidor: (env.IP_SERVIDOR ?? '').trim(),
    n8n: leerN8n(env),
    maquetas: leerMaquetas(env),
    campanas: leerCampanas(env),
    casillas: leerCasillas(env),
  };
}

// Cobro de las suscripciones a los planes con Mercado Pago. Sin MP_ACCESS_TOKEN la función queda apagada: la landing sigue
// mandando por WhatsApp y el resto de la plataforma funciona igual. Devuelve null o { accessToken, webhookSecret, apiUrl }.
function leerMercadoPago(env) {
  const accessToken = (env.MP_ACCESS_TOKEN ?? '').trim();
  if (!accessToken) return null;
  const webhookSecret = (env.MP_WEBHOOK_SECRET ?? '').trim();
  if (!webhookSecret) {
    throw new Error('Falta MP_WEBHOOK_SECRET (la clave secreta de los webhooks de Mercado Pago). Sin ella no se pueden validar los avisos de pago. Mirá .env.example.');
  }
  return { accessToken, webhookSecret, apiUrl: (env.MP_API_URL || 'https://api.mercadopago.com').trim().replace(/\/+$/, '') };
}

// Mercado Pago dentro de cada tienda: cada una conecta SU cuenta de Mercado Pago y el comprador le paga a ella. Pegar el Access Token a mano
// siempre se puede; el botón "Conectar con Mercado Pago" (OAuth) solo aparece si cargás MP_CLIENT_ID y MP_CLIENT_SECRET, que son los de tu
// aplicación en Mercado Pago Developers. Devuelve siempre un objeto: { oauth, clientId, clientSecret, apiUrl, authUrl }.
function leerMercadoPagoTiendas(env) {
  const clientId = (env.MP_CLIENT_ID ?? '').trim();
  const clientSecret = (env.MP_CLIENT_SECRET ?? '').trim();
  if (Boolean(clientId) !== Boolean(clientSecret)) {
    throw new Error('Para el botón "Conectar con Mercado Pago" hacen falta MP_CLIENT_ID y MP_CLIENT_SECRET (las dos). Mirá .env.example.');
  }
  return {
    oauth: Boolean(clientId),
    clientId,
    clientSecret,
    apiUrl: (env.MP_API_URL || 'https://api.mercadopago.com').trim().replace(/\/+$/, ''),
    authUrl: (env.MP_AUTH_URL || 'https://auth.mercadopago.com.ar').trim().replace(/\/+$/, ''),
  };
}

// Una dirección que se carga por variable de entorno puede llegar con espacios, con las comillas del archivo .env (Docker y Coolify las dejan como
// parte del valor) o con "NOMBRE=" pegado adelante: se limpia todo eso. Si lo que queda no es una dirección http(s), se avisa en el log con lo que
// llegó (para poder corregirlo) y se la ignora: la función queda apagada en vez de fallar en cada aviso con un "Failed to parse URL".
// Devuelve la dirección, o '' si no hay o no sirve.
function leerDireccion(env, nombre) {
  let valor = String(env[nombre] ?? '').trim();
  valor = valor.replace(new RegExp(`^${nombre}\\s*=\\s*`), '').trim();
  valor = valor.replace(/^(["'])([\s\S]*)\1$/, '$2').trim();
  if (!valor) return '';
  try {
    const { protocol } = new URL(valor);
    if (protocol === 'https:' || protocol === 'http:') return valor;
  } catch {
    // no es una dirección: se avisa abajo
  }
  console.error(
    `${nombre} no es una dirección válida y se ignora (valor recibido: ${JSON.stringify(valor.slice(0, 80))}). ` +
      'Tiene que empezar con https:// (por ejemplo https://tu-n8n/webhook/...), sin comillas ni espacios.',
  );
  return '';
}

// Los mails de la plataforma (alta de cuenta, pago recibido) los manda un flujo de n8n al que se le avisa por webhook.
// Sin N8N_WEBHOOK_URL no se manda ningún mail. Devuelve null o { url, secreto }.
function leerN8n(env) {
  const url = leerDireccion(env, 'N8N_WEBHOOK_URL');
  return url ? { url, secreto: (env.N8N_WEBHOOK_SECRET ?? '').trim() } : null;
}

// Las maquetas web (src/maquetas.js, una función de los planes) las genera otro flujo de n8n, con su propio webhook: N8N_MAQUETAS_URL.
// Usa el mismo secreto que los mails (N8N_WEBHOOK_SECRET) salvo que se defina N8N_MAQUETAS_SECRET. Sin la URL, el kit de marca se puede
// completar pero no se puede pedir la maqueta. Devuelve null o { url, secreto }.
function leerMaquetas(env) {
  const url = leerDireccion(env, 'N8N_MAQUETAS_URL');
  return url ? { url, secreto: (env.N8N_MAQUETAS_SECRET ?? env.N8N_WEBHOOK_SECRET ?? '').trim() } : null;
}

// Las campañas de mail de las tiendas (src/campanas.js) las envía otro flujo de n8n, con su propio webhook: N8N_CAMPANAS_URL.
// Usa el mismo secreto que los mails (N8N_WEBHOOK_SECRET) salvo que se defina N8N_CAMPANAS_SECRET. Sin la URL, las campañas se pueden
// redactar pero no enviar. Devuelve null o { url, secreto }.
function leerCampanas(env) {
  const url = leerDireccion(env, 'N8N_CAMPANAS_URL');
  return url ? { url, secreto: (env.N8N_CAMPANAS_SECRET ?? env.N8N_WEBHOOK_SECRET ?? '').trim() } : null;
}

// Las casillas de mail de las tiendas (src/casillas.js, una función de los planes) las crea otro flujo de n8n en Hostinger, con su propio webhook:
// N8N_CASILLAS_URL. Usa el mismo secreto que los mails (N8N_WEBHOOK_SECRET) salvo que se defina N8N_CASILLAS_SECRET. `dominio` es el de las
// direcciones (CASILLAS_DOMINIO, por defecto vezzadev.com: tienen que ser un dominio que tenga Hostinger Email). Sin la URL, no se crean casillas.
// Devuelve null o { url, secreto, dominio }.
function leerCasillas(env) {
  const url = leerDireccion(env, 'N8N_CASILLAS_URL');
  if (!url) return null;
  const dominio = (env.CASILLAS_DOMINIO ?? '').trim().toLowerCase() || 'vezzadev.com';
  return { url, secreto: (env.N8N_CASILLAS_SECRET ?? env.N8N_WEBHOOK_SECRET ?? '').trim(), dominio };
}
