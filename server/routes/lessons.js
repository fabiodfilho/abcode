import { Router } from 'express';
import {
  SLUG_REGEX,
  isSafeMediaUrl,
  parseBooleanFlag,
  parseResourcesJson,
  sanitizeText,
  validateResources,
} from '../middleware/validate.js';

function hydrateLesson(row) {
  return {
    ...row,
    resources: parseResourcesJson(row.resources_json),
  };
}

export function createLessonsRouter(db, { requireAuth, requireStaff }) {
  const router = Router();

  function canManageCourseId(user, courseId) {
    const course = db.prepare('SELECT id, instructor_id FROM courses WHERE id = ?').get(courseId);
    if (!course) {
      return { found: false, allowed: false };
    }
    if (user.role === 'admin') {
      return { found: true, allowed: true };
    }
    return { found: true, allowed: user.role === 'instructor' && course.instructor_id === user.id };
  }

  router.get('/', requireAuth, (req, res) => {
    const courseId = req.query.courseId ? Number.parseInt(String(req.query.courseId), 10) : null;
    const slug = typeof req.query.slug === 'string' ? sanitizeText(req.query.slug, 64).toLowerCase() : null;
    const includeHidden = req.query?.includeHidden === 'true';
    const isStaff = req.user && (req.user.role === 'admin' || req.user.role === 'instructor');

    const conditions = [];
    const params = [];

    if (courseId && Number.isInteger(courseId) && courseId > 0) {
      conditions.push('l.course_id = ?');
      params.push(courseId);
    }
    if (slug && SLUG_REGEX.test(slug)) {
      conditions.push('c.slug = ?');
      params.push(slug);
    }

    if (includeHidden && isStaff) {
      if (req.user.role === 'instructor') {
        conditions.push('c.instructor_id = ?');
        params.push(req.user.id);
      }
    } else {
      conditions.push('c.is_published = 1');
      conditions.push('l.is_published = 1');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT l.*, c.title AS course_title, c.slug AS course_slug, c.instructor_id AS course_instructor_id
         FROM lessons l
         INNER JOIN courses c ON c.id = l.course_id
         ${whereClause}
         ORDER BY c.id ASC, l.lesson_order ASC, l.id ASC`,
      )
      .all(...params);

    return res.json({ lessons: rows.map(hydrateLesson) });
  });

  router.get('/:id', requireAuth, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }
    const lesson = db
      .prepare(
        `SELECT l.*, c.is_published AS course_published, c.instructor_id AS course_instructor_id
         FROM lessons l
         INNER JOIN courses c ON c.id = l.course_id
         WHERE l.id = ?`,
      )
      .get(id);

    if (!lesson) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }

    const isOwnerOrAdmin =
      req.user.role === 'admin' ||
      (req.user.role === 'instructor' && lesson.course_instructor_id === req.user.id);

    if ((!lesson.is_published || !lesson.course_published) && !isOwnerOrAdmin) {
      return res.status(403).json({ error: 'Esta aula não está publicada no momento.' });
    }

    return res.json({ lesson: hydrateLesson(lesson) });
  });

  router.post('/', requireStaff, (req, res) => {
    const courseId = Number.parseInt(String(req.body?.course_id), 10);
    const title = sanitizeText(req.body?.title, 160);
    const lessonOrder = Number.parseInt(String(req.body?.lesson_order ?? 1), 10);
    const videoUrl = sanitizeText(req.body?.video_url, 500);
    const content = sanitizeText(req.body?.content, 10000);
    const codeExample = typeof req.body?.code_example === 'string' ? req.body.code_example.slice(0, 10000) : '';
    const transcript = sanitizeText(req.body?.transcript, 25000);
    const audioUrl = sanitizeText(req.body?.audio_url, 500) || null;
    const isPublished = parseBooleanFlag(req.body?.is_published, 1);

    if (!Number.isInteger(courseId) || courseId <= 0 || !title || !videoUrl || !content || !transcript) {
      return res
        .status(400)
        .json({ error: 'Curso, título, URL do vídeo, conteúdo e transcrição são obrigatórios.' });
    }
    if (!Number.isInteger(lessonOrder) || lessonOrder < 1 || lessonOrder > 999) {
      return res.status(400).json({ error: 'Ordem da aula inválida (use entre 1 e 999).' });
    }
    if (!isSafeMediaUrl(videoUrl)) {
      return res.status(400).json({ error: 'URL do vídeo inválida. Utilize apenas links HTTPS ou /videos/...' });
    }
    if (audioUrl && !isSafeMediaUrl(audioUrl)) {
      return res.status(400).json({ error: 'URL de áudio inválida. Utilize apenas links HTTPS ou /audio/...' });
    }

    const resourcesCheck = validateResources(req.body?.resources ?? req.body?.resources_json);
    if (!resourcesCheck.ok) {
      return res.status(400).json({ error: resourcesCheck.error });
    }

    const access = canManageCourseId(req.user, courseId);
    if (!access.found) {
      return res.status(404).json({ error: 'Curso selecionado não existe.' });
    }
    if (!access.allowed) {
      return res.status(403).json({ error: 'Você só pode cadastrar aulas nos cursos vinculados ao seu perfil.' });
    }

    const info = db
      .prepare(
        `INSERT INTO lessons (course_id, title, lesson_order, video_url, content, code_example, transcript, audio_url, is_published, resources_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        courseId,
        title,
        lessonOrder,
        videoUrl,
        content,
        codeExample,
        transcript,
        audioUrl,
        isPublished,
        JSON.stringify(resourcesCheck.resources),
      );

    const created = db.prepare('SELECT * FROM lessons WHERE id = ?').get(Number(info.lastInsertRowid));
    return res.status(201).json({ lesson: hydrateLesson(created) });
  });

  router.put('/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }
    const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }

    const existingAccess = canManageCourseId(req.user, existing.course_id);
    if (!existingAccess.allowed) {
      return res.status(403).json({ error: 'Você só pode editar aulas dos cursos vinculados ao seu perfil.' });
    }

    const courseId = req.body?.course_id ? Number.parseInt(String(req.body.course_id), 10) : existing.course_id;
    const targetAccess = canManageCourseId(req.user, courseId);
    if (!targetAccess.found) {
      return res.status(404).json({ error: 'Curso de destino não encontrado.' });
    }
    if (!targetAccess.allowed) {
      return res.status(403).json({ error: 'Você não tem permissão para mover a aula para este curso.' });
    }

    const title = sanitizeText(req.body?.title, 160) || existing.title;
    const lessonOrder =
      req.body?.lesson_order !== undefined
        ? Number.parseInt(String(req.body.lesson_order), 10)
        : existing.lesson_order;
    const videoUrl = sanitizeText(req.body?.video_url, 500) || existing.video_url;
    const content = sanitizeText(req.body?.content, 10000) || existing.content;
    const codeExample =
      typeof req.body?.code_example === 'string' ? req.body.code_example.slice(0, 10000) : existing.code_example;
    const transcript = sanitizeText(req.body?.transcript, 25000) || existing.transcript;
    const audioUrl =
      req.body?.audio_url !== undefined ? sanitizeText(req.body.audio_url, 500) || null : existing.audio_url;
    const isPublished =
      req.body?.is_published !== undefined
        ? parseBooleanFlag(req.body.is_published, existing.is_published)
        : existing.is_published;

    if (!Number.isInteger(lessonOrder) || lessonOrder < 1 || lessonOrder > 999) {
      return res.status(400).json({ error: 'Ordem da aula inválida (use entre 1 e 999).' });
    }
    if (!isSafeMediaUrl(videoUrl)) {
      return res.status(400).json({ error: 'URL do vídeo inválida. Utilize apenas links HTTPS ou /videos/...' });
    }
    if (audioUrl && !isSafeMediaUrl(audioUrl)) {
      return res.status(400).json({ error: 'URL de áudio inválida. Utilize apenas links HTTPS ou /audio/...' });
    }

    let resourcesJson = existing.resources_json || '[]';
    if (req.body?.resources !== undefined || req.body?.resources_json !== undefined) {
      const resourcesCheck = validateResources(req.body?.resources ?? req.body?.resources_json);
      if (!resourcesCheck.ok) {
        return res.status(400).json({ error: resourcesCheck.error });
      }
      resourcesJson = JSON.stringify(resourcesCheck.resources);
    }

    db.prepare(
      `UPDATE lessons
       SET course_id = ?, title = ?, lesson_order = ?, video_url = ?, content = ?, code_example = ?, transcript = ?, audio_url = ?, is_published = ?, resources_json = ?
       WHERE id = ?`,
    ).run(courseId, title, lessonOrder, videoUrl, content, codeExample, transcript, audioUrl, isPublished, resourcesJson, id);

    const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get(id);
    return res.json({ lesson: hydrateLesson(updated) });
  });

  router.delete('/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }
    const existing = db.prepare('SELECT id, course_id FROM lessons WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }
    const access = canManageCourseId(req.user, existing.course_id);
    if (!access.allowed) {
      return res.status(403).json({ error: 'Você só pode excluir aulas dos cursos vinculados ao seu perfil.' });
    }

    db.prepare('DELETE FROM lessons WHERE id = ?').run(id);
    return res.json({ ok: true });
  });

  return router;
}
