import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export function signAuthToken(user) {
  return jwt.sign({ sub: user.id, role: user.role, email: user.email }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });
}

function shouldUseSecureCookie(req) {
  if (config.cookieSecure) {
    return true;
  }
  return Boolean(req && (req.secure || req.headers?.['x-forwarded-proto'] === 'https'));
}

export function setAuthCookie(res, token, remember = true, req = null) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: '/',
    maxAge: remember ? 7 * 24 * 60 * 60 * 1000 : undefined,
  });
}

export function clearAuthCookie(res, req = null) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(req),
    path: '/',
  });
}

export function extractToken(req) {
  const cookieToken = req.cookies?.[config.cookieName];
  if (cookieToken) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function createAuthMiddleware(db) {
  const findUserById = db.prepare(
    'SELECT id, name, email, role, xp, bio, specialty, is_active, created_at FROM users WHERE id = ?',
  );

  function optionalAuth(req, _res, next) {
    const token = extractToken(req);
    if (!token) {
      req.user = null;
      return next();
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      const user = findUserById.get(payload.sub) ?? null;
      req.user = user && user.is_active ? user : null;
    } catch {
      req.user = null;
    }
    return next();
  }

  function requireAuth(req, res, next) {
    optionalAuth(req, res, () => {
      if (!req.user) {
        return res.status(401).json({ error: 'Autenticação necessária. Faça login para continuar.' });
      }
      return next();
    });
  }

  function requireStaff(req, res, next) {
    requireAuth(req, res, () => {
      if (req.user.role !== 'admin' && req.user.role !== 'instructor') {
        return res.status(403).json({ error: 'Acesso restrito a professores e administradores.' });
      }
      return next();
    });
  }

  function requireAdmin(req, res, next) {
    requireAuth(req, res, () => {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Acesso restrito a administradores.' });
      }
      return next();
    });
  }

  return { optionalAuth, requireAuth, requireStaff, requireAdmin };
}
