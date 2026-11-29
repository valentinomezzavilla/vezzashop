// Protección CSRF: cada formulario manda un token que tiene que coincidir con el de la sesión.
import { randomBytes, timingSafeEqual } from 'node:crypto';

export function tokenCsrf(req) {
  req.session.csrf ??= randomBytes(24).toString('base64url');
  return req.session.csrf;
}

const tokenValido = (req) => {
  const esperado = req.session?.csrf;
  const enviado = req.body?._csrf;
  return (
    typeof esperado === 'string' &&
    typeof enviado === 'string' &&
    esperado.length === enviado.length &&
    timingSafeEqual(Buffer.from(esperado), Buffer.from(enviado))
  );
};

export function verificarCsrf(req, res, next) {
  if (!tokenValido(req)) {
    return res.status(403).render('error', {
      titulo: 'La página venció',
      mensaje: 'Volvé a cargar la página e intentá de nuevo.',
    });
  }
  next();
}

// Lo mismo para los pedidos que hace el JavaScript de una página (fetch) y esperan JSON: en vez de una página de error, un { error }.
export function verificarCsrfJson(req, res, next) {
  if (!tokenValido(req)) return res.status(403).json({ error: 'La página venció. Volvé a cargarla e intentá de nuevo.' });
  next();
}
