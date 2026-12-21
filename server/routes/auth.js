import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { config } from '../config/env.js';
import { clearAuthCookie, setAuthCookie, signAuthToken } from '../middleware/auth.js';
import { noStore } from '../middleware/security.js';
import { EMAIL_REGEX, sanitizeText } from '../middleware/validate.js';

const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8u1l1aG7x0P9B6C1d6Q1p5G6y1l5q2';

export function createAuthRouter(db, { requireAuth, authRateLimiter }) {
  const router = Router();
  router.use(noStore);

  const findByEmail = db.prepare(
    'SELECT id, name, email, password_hash, role, xp, bio, specialty, is_active, created_at FROM users WHERE email = ?',
  );
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role, xp, bio, specialty, is_active) VALUES (?, ?, ?, ?, 0, ?, ?, 1)',
  );
  const findPublicById = db.prepare(
    'SELECT id, name, email, role, xp, bio, specialty, is_active, created_at FROM users WHERE id = ?',
  );

  router.post('/register', authRateLimiter, async (req, res) => {
    try {
      const rawEmail = sanitizeText(req.body?.email, 254).toLowerCase();
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const rawName = sanitizeText(req.body?.name, 80);
      const remember = req.body?.remember !== false;

      if (!EMAIL_REGEX.test(rawEmail)) {
        return res.status(400).json({ error: 'Por favor, informe um e-mail válido.' });
      }
      if (rawPassword.length < 8 || rawPassword.length > 128) {
        return res.status(400).json({ error: 'A senha deve ter entre 8 e 128 caracteres.' });
      }

      const existing = findByEmail.get(rawEmail);
      if (existing) {
        return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
      }

      const displayName = rawName || rawEmail.split('@')[0];
      const passwordHash = await bcrypt.hash(rawPassword, config.bcryptRounds);
      const info = insertUser.run(displayName, rawEmail, passwordHash, 'student', '', '');
      const user = findPublicById.get(Number(info.lastInsertRowid));

      const token = signAuthToken(user);
      setAuthCookie(res, token, remember, req);

      return res.status(201).json({ user, token });
    } catch (err) {
      if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || String(err?.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
      }
      console.error('[auth/register]', err);
      return res.status(500).json({ error: 'Não foi possível concluir o cadastro.' });
    }
  });

  router.post('/login', authRateLimiter, async (req, res) => {
    try {
      const rawEmail = sanitizeText(req.body?.email, 254).toLowerCase();
      const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
      const remember = req.body?.remember !== false;

      if (!EMAIL_REGEX.test(rawEmail) || !rawPassword || rawPassword.length > 128) {
        return res.status(400).json({ error: 'Informe e-mail e senha válidos.' });
      }

      const found = findByEmail.get(rawEmail);
      const hashToCompare = found ? found.password_hash : DUMMY_HASH;
      const valid = await bcrypt.compare(rawPassword, hashToCompare);

      if (!found || !valid) {
        return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
      }

      if (!found.is_active) {
        return res.status(403).json({ error: 'Esta conta está desativada. Entre em contato com um administrador.' });
      }

      const user = {
        id: found.id,
        name: found.name,
        email: found.email,
        role: found.role,
        xp: found.xp,
        bio: found.bio,
        specialty: found.specialty,
        is_active: found.is_active,
        created_at: found.created_at,
      };
      const token = signAuthToken(user);
      setAuthCookie(res, token, remember, req);

      return res.json({ user, token });
    } catch (err) {
      console.error('[auth/login]', err);
      return res.status(500).json({ error: 'Não foi possível realizar o login.' });
    }
  });

  router.post('/logout', (req, res) => {
    clearAuthCookie(res, req);
    return res.json({ ok: true, message: 'Sessão encerrada com sucesso.' });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}
