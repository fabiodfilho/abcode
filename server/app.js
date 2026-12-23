import cookieParser from 'cookie-parser';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { config } from './config/env.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rate-limit.js';
import { csrfOriginGuard, securityHeaders } from './middleware/security.js';
import { createAuthRouter } from './routes/auth.js';
import { createCoursesRouter } from './routes/courses.js';
import { createLearningRouter } from './routes/learning.js';
import { createLessonsRouter } from './routes/lessons.js';
import { createProgressRouter } from './routes/progress.js';
import { createUsersRouter } from './routes/users.js';

export function createApp(
  db,
  {
    staticDir = resolve(process.cwd(), 'dist'),
    enableRateLimit = !config.disableRateLimit,
    authRateLimitMax = 15,
  } = {},
) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(securityHeaders);
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  const apiRateLimiter = createRateLimiter({
    windowMs: 60_000,
    max: 240,
    enabled: enableRateLimit,
  });

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60_000,
    max: authRateLimitMax,
    message: 'Muitas tentativas de autenticação. Aguarde alguns minutos e tente novamente.',
    enabled: enableRateLimit,
  });

  const authMiddleware = createAuthMiddleware(db);

  app.get('/api/health', (_req, res) => {
    try {
      db.prepare('SELECT 1').get();
      return res.json({ status: 'ok', database: 'connected' });
    } catch {
      return res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  app.use('/api', apiRateLimiter, csrfOriginGuard);
  app.use('/api/auth', createAuthRouter(db, { ...authMiddleware, authRateLimiter }));
  app.use('/api/users', createUsersRouter(db, authMiddleware));
  app.use('/api/courses', createCoursesRouter(db, authMiddleware));
  app.use('/api/lessons', createLessonsRouter(db, authMiddleware));
  app.use('/api/progress', createProgressRouter(db, authMiddleware));
  app.use('/api/learning', createLearningRouter(db, authMiddleware));

  if (staticDir && existsSync(staticDir)) {
    const cleanRoutes = {
      '/': 'home.html',
      '/como-funciona': 'how-it-works.html',
      '/aula': 'aula.html',
      '/dashboard': 'dashboard.html',
      '/admin': 'admin.html',
    };

    for (const [route, file] of Object.entries(cleanRoutes)) {
      app.get(route, (_req, res) => {
        res.sendFile(file, { root: staticDir });
      });
    }

    app.use(express.static(staticDir));
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint da API não encontrado.' });
  });

  app.use((err, req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'JSON inválido no corpo da requisição.' });
    }
    console.error(`[server] ${req.method} ${req.originalUrl}`, err?.stack || err);
    const payload = { error: 'Erro interno do servidor.' };
    if (config.nodeEnv !== 'production' && err?.message) {
      payload.details = err.message;
    }
    return res.status(500).json(payload);
  });

  return app;
}
