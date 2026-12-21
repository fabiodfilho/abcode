import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { config } from '../config/env.js';
import { noStore } from '../middleware/security.js';
import { ALLOWED_ROLES, EMAIL_REGEX, parseBooleanFlag, sanitizeText } from '../middleware/validate.js';

export function createUsersRouter(db, { requireAdmin }) {
  const router = Router();
  router.use(noStore, requireAdmin);

  const findPublicById = db.prepare(
    'SELECT id, name, email, role, xp, bio, specialty, is_active, created_at FROM users WHERE id = ?',
  );

  router.get('/', (req, res) => {
    const roleFilter = sanitizeText(req.query?.role, 24).toLowerCase();
    const search = sanitizeText(req.query?.q, 120).toLowerCase();

    const conditions = [];
    const params = [];

    if (roleFilter && ALLOWED_ROLES.has(roleFilter)) {
      conditions.push('u.role = ?');
      params.push(roleFilter);
    }

    if (search) {
      const escapedSearch = search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
      conditions.push(
        "(LOWER(u.name) LIKE ? ESCAPE '\\' OR LOWER(u.email) LIKE ? ESCAPE '\\' OR LOWER(u.specialty) LIKE ? ESCAPE '\\')",
      );
      const pattern = `%${escapedSearch}%`;
      params.push(pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const users = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.xp, u.bio, u.specialty, u.is_active, u.created_at,
                COUNT(c.id) AS courses_count,
                GROUP_CONCAT(c.title, ', ') AS courses_titles
         FROM users u
         LEFT JOIN courses c ON c.instructor_id = u.id
         ${whereClause}
         GROUP BY u.id
         ORDER BY u.id ASC`,
      )
      .all(...params);

    return res.json({ users });
  });

  router.post('/', async (req, res) => {
    try {
      const name = sanitizeText(req.body?.name, 80);
      const email = sanitizeText(req.body?.email, 254).toLowerCase();
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = sanitizeText(req.body?.role, 24).toLowerCase() || 'student';
      const specialty = sanitizeText(req.body?.specialty, 120);
      const bio = sanitizeText(req.body?.bio, 600);
      const isActive = parseBooleanFlag(req.body?.is_active, 1);

      if (!name || !EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Nome e e-mail válidos são obrigatórios.' });
      }
      if (password.length < 8 || password.length > 128) {
        return res.status(400).json({ error: 'A senha inicial deve ter entre 8 e 128 caracteres.' });
      }
      if (!ALLOWED_ROLES.has(role)) {
        return res.status(400).json({ error: 'Perfil inválido. Use admin, instructor ou student.' });
      }

      const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (exists) {
        return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
      }

      const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
      const info = db
        .prepare(
          `INSERT INTO users (name, email, password_hash, role, xp, bio, specialty, is_active)
           VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
        )
        .run(name, email, passwordHash, role, bio, specialty, isActive);

      const created = findPublicById.get(Number(info.lastInsertRowid));
      return res.status(201).json({ user: created });
    } catch (err) {
      if (err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || String(err?.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Já existe um usuário com este e-mail.' });
      }
      console.error('[users/create]', err);
      return res.status(500).json({ error: 'Não foi possível criar o usuário.' });
    }
  });

  router.patch('/:id', async (req, res) => {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'ID de usuário inválido.' });
      }

      const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
      if (!existing) {
        return res.status(404).json({ error: 'Usuário não encontrado.' });
      }

      const name = req.body?.name !== undefined ? sanitizeText(req.body.name, 80) : existing.name;
      const email =
        req.body?.email !== undefined ? sanitizeText(req.body.email, 254).toLowerCase() : existing.email;
      const role =
        req.body?.role !== undefined ? sanitizeText(req.body.role, 24).toLowerCase() : existing.role;
      const specialty = req.body?.specialty !== undefined ? sanitizeText(req.body.specialty, 120) : existing.specialty;
      const bio = req.body?.bio !== undefined ? sanitizeText(req.body.bio, 600) : existing.bio;
      const isActive =
        req.body?.is_active !== undefined ? parseBooleanFlag(req.body.is_active, existing.is_active) : existing.is_active;

      if (!name || !EMAIL_REGEX.test(email)) {
        return res.status(400).json({ error: 'Nome e e-mail válidos são obrigatórios.' });
      }
      if (!ALLOWED_ROLES.has(role)) {
        return res.status(400).json({ error: 'Perfil inválido. Use admin, instructor ou student.' });
      }
      if (id === req.user.id && (role !== 'admin' || isActive === 0)) {
        return res.status(400).json({ error: 'Você não pode rebaixar ou desativar sua própria conta de administrador.' });
      }

      const duplicate = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, id);
      if (duplicate) {
        return res.status(409).json({ error: 'Já existe outro usuário com este e-mail.' });
      }

      let passwordHash = existing.password_hash;
      if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
        if (req.body.password.length < 8 || req.body.password.length > 128) {
          return res.status(400).json({ error: 'A nova senha deve ter entre 8 e 128 caracteres.' });
        }
        passwordHash = await bcrypt.hash(req.body.password, config.bcryptRounds);
      }

      db.prepare(
        `UPDATE users
         SET name = ?, email = ?, password_hash = ?, role = ?, bio = ?, specialty = ?, is_active = ?
         WHERE id = ?`,
      ).run(name, email, passwordHash, role, bio, specialty, isActive, id);

      const updated = findPublicById.get(id);
      return res.json({ user: updated });
    } catch (err) {
      console.error('[users/update]', err);
      return res.status(500).json({ error: 'Não foi possível atualizar o usuário.' });
    }
  });

  router.delete('/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de usuário inválido.' });
    }
    if (id === req.user.id) {
      return res.status(400).json({ error: 'Você não pode excluir sua própria conta logada.' });
    }

    const info = db.prepare('DELETE FROM users WHERE id = ?').run(id);
    if (info.changes === 0) {
      return res.status(404).json({ error: 'Usuário não encontrado.' });
    }
    return res.json({ ok: true });
  });

  return router;
}
