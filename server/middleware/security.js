/**
 * Middlewares de segurança HTTP:
 * - Cabeçalhos de proteção (X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy, HSTS)
 * - Cache-Control: no-store em rotas sensíveis
 * - Proteção CSRF via validação de Origin/Referer em requisições mutáveis autenticadas por cookie
 */

import { config } from '../config/env.js';

export function securityHeaders(req, res, next) {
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

export function csrfOriginGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  // Requisições com Authorization: Bearer (API/CLI) não sofrem CSRF de cookie
  if (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')) {
    return next();
  }

  const origin = req.headers.origin;
  if (!origin) {
    return next();
  }

  const host = req.headers.host;
  if (!host) {
    return next();
  }

  try {
    const parsedOrigin = new URL(origin);
    if (parsedOrigin.host !== host) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
  } catch {
    return res.status(403).json({ error: 'Cabeçalho Origin inválido.' });
  }

  return next();
}
