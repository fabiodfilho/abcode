/**
 * Middlewares de segurança HTTP:
 * - Cabeçalhos de proteção (CSP com frame-ancestors, X-Content-Type-Options, X-Frame-Options,
 *   Referrer-Policy, Permissions-Policy, COOP, HSTS)
 * - Cache-Control: no-store em rotas sensíveis
 * - Proteção CSRF via validação de Sec-Fetch-Site, Origin e Referer em requisições mutáveis
 */

import { config } from '../config/env.js';

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://vlibras.gov.br https://cdn.jsdelivr.net 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://vlibras.gov.br https://cdn.jsdelivr.net",
  "font-src 'self' data: https://fonts.gstatic.com https://vlibras.gov.br https://cdn.jsdelivr.net",
  "img-src 'self' data: blob: https://images.higgs.ai https://vlibras.gov.br",
  "media-src 'self' blob: https:",
  "frame-src https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://vlibras.gov.br",
  "connect-src 'self' ws: wss: https://images.higgs.ai https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net",
  "worker-src 'self' blob:",
  "form-action 'self' https://formsubmit.co",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'self'",
].join('; ');

export function securityHeaders(req, res, next) {
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');

  if (config.nodeEnv === 'production' && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  return next();
}

export function noStore(_req, res, next) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  return next();
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function matchesHost(rawUrl, expectedHost) {
  try {
    return new URL(rawUrl).host === expectedHost;
  } catch {
    return false;
  }
}

export function csrfOriginGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  // Requisições com Authorization: Bearer (API/CLI) não sofrem CSRF de cookie
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return next();
  }

  const fetchSite = req.headers['sec-fetch-site'];
  if (typeof fetchSite === 'string' && fetchSite.toLowerCase() === 'cross-site') {
    return res.status(403).json({ error: 'Requisição cross-site não permitida.' });
  }

  const host = req.headers.host;
  if (!host) {
    return res.status(400).json({ error: 'Cabeçalho Host ausente.' });
  }

  const origin = req.headers.origin;
  if (origin) {
    if (!matchesHost(origin, host)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    return next();
  }

  const referer = req.headers.referer;
  if (referer) {
    if (!matchesHost(referer, host)) {
      return res.status(403).json({ error: 'Origem da requisição (Referer) não permitida.' });
    }
    return next();
  }

  // Se a requisição mutável depende de cookie de sessão sem Origin/Referer, bloqueia CSRF
  if (req.cookies?.[config.cookieName]) {
    return res.status(403).json({ error: 'Cabeçalho Origin ou Referer obrigatório para sessões autenticadas por cookie.' });
  }

  return next();
}
