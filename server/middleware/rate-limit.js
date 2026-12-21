/**
 * Limitador de taxa em memória (sliding window) sem dependências externas.
 * Protege autenticação contra força bruta e API contra abuso.
 */

export function createRateLimiter({ windowMs, max, message, enabled = true, maxKeys = 10_000 } = {}) {
  const buckets = new Map();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((ts) => now - ts < windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }, Math.max(windowMs, 60_000));
  cleanup.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    if (!enabled) {
      return next();
    }

    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const now = Date.now();
    const existing = buckets.get(ip) || [];
    const recent = existing.filter((ts) => now - ts < windowMs);

    if (recent.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error: message || 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.',
      });
    }

    if (!buckets.has(ip) && buckets.size >= maxKeys) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) {
        buckets.delete(oldestKey);
      }
    }

    recent.push(now);
    buckets.set(ip, recent);
    return next();
  };
}
