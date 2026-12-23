import { Router } from 'express';
import { loadPythonTrackContent } from '../database/import-python-track.js';
import {
  ALLOWED_LEVELS,
  ALLOWED_THEMES,
  SLUG_REGEX,
  isSafeMediaUrl,
  normalizeSlug,
  parseBooleanFlag,
  parseResourcesJson,
  sanitizeText,
} from '../middleware/validate.js';

export function createCoursesRouter(db, { optionalAuth, requireStaff }) {
  const router = Router();

  function validateInstructorId(instructorId) {
    if (instructorId === null || instructorId === undefined || instructorId === '') {
      return { ok: true, id: null };
    }
    const parsed = Number.parseInt(String(instructorId), 10);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      return { ok: false, error: 'Professor responsável inválido.' };
    }
    const user = db.prepare("SELECT id FROM users WHERE id = ? AND role IN ('instructor', 'admin')").get(parsed);
    if (!user) {
      return { ok: false, error: 'Professor responsável não encontrado.' };
    }
    return { ok: true, id: parsed };
  }

  function canManageCourse(user, course) {
    if (!user) {
      return false;
    }
    if (user.role === 'admin') {
      return true;
    }
    return user.role === 'instructor' && course.instructor_id === user.id;
  }

  router.get('/', optionalAuth, (req, res) => {
    const wantHidden = req.query?.includeHidden === 'true';
    const isStaff = req.user && (req.user.role === 'admin' || req.user.role === 'instructor');

    let whereClause = 'WHERE c.is_published = 1';
    const params = [];

    if (wantHidden && isStaff) {
      if (req.user.role === 'admin') {
        whereClause = '';
      } else {
        whereClause = 'WHERE c.instructor_id = ?';
        params.push(req.user.id);
      }
    }

    const lessonCountExpr =
      wantHidden && isStaff
        ? 'COUNT(l.id)'
        : 'SUM(CASE WHEN l.is_published = 1 THEN 1 ELSE 0 END)';

    const rows = db
      .prepare(
        `SELECT c.*,
                u.name AS instructor_name,
                u.specialty AS instructor_specialty,
                COALESCE(${lessonCountExpr}, 0) AS lessons_count
         FROM courses c
         LEFT JOIN users u ON u.id = c.instructor_id
         LEFT JOIN lessons l ON l.course_id = c.id
         ${whereClause}
         GROUP BY c.id
         ORDER BY c.id ASC`,
      )
      .all(...params);

    return res.json({ courses: rows });
  });

  function safeParsePayload(raw) {
    if (typeof raw !== 'string' || !raw.trim()) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  router.get('/:slug', optionalAuth, (req, res) => {
    const slug = sanitizeText(req.params.slug, 64).toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Slug de curso inválido.' });
    }

    const course = db
      .prepare(
        `SELECT c.*,
                u.name AS instructor_name,
                u.specialty AS instructor_specialty,
                u.bio AS instructor_bio
         FROM courses c
         LEFT JOIN users u ON u.id = c.instructor_id
         WHERE c.slug = ?`,
      )
      .get(slug);

    if (!course) {
      if (!req.user) {
        return res.status(401).json({ error: 'Faça login para acessar esta trilha.' });
      }
      return res.status(404).json({ error: 'Curso não encontrado.' });
    }

    const staffCanPreview = canManageCourse(req.user, course);
    if (!course.is_published && !staffCanPreview) {
      if (!req.user) {
        return res.status(401).json({ error: 'Faça login para acessar esta trilha.' });
      }
      return res.status(403).json({ error: 'Este curso não está publicado no momento.' });
    }

    const includeDraftLessons = req.query?.includeHidden === 'true' && staffCanPreview;
    const allCourseLessons = db
      .prepare(
        `SELECT * FROM lessons
         WHERE course_id = ?
         ORDER BY module_order ASC, lesson_order ASC, id ASC`,
      )
      .all(course.id);

    const lessons = includeDraftLessons
      ? allCourseLessons
      : allCourseLessons.filter((l) => l.is_published === 1);

    const hasGuestUnits = lessons.some((l) => l.allow_guest === 1);
    if (!req.user && !hasGuestUnits) {
      return res.status(401).json({ error: 'Faça login para acessar a sala de aula deste curso.' });
    }

    let completedSet = new Set();
    const stepProgressMap = new Map();
    let moduleValidations = [];
    const storyReadSet = new Set();
    const quizResultMap = new Map();

    if (req.user) {
      const done = db
        .prepare(
          `SELECT up.lesson_id
           FROM user_progress up
           INNER JOIN lessons l ON l.id = up.lesson_id
           WHERE up.user_id = ? AND l.course_id = ?`,
        )
        .all(req.user.id, course.id);
      completedSet = new Set(done.map((row) => row.lesson_id));

      const steps = db
        .prepare(
          `SELECT sp.*
           FROM lesson_step_progress sp
           INNER JOIN lessons l ON l.id = sp.lesson_id
           WHERE sp.user_id = ? AND l.course_id = ?`,
        )
        .all(req.user.id, course.id);
      for (const s of steps) {
        stepProgressMap.set(s.lesson_id, s);
      }

      moduleValidations = db
        .prepare('SELECT module_slug, validation_type, completed_at FROM module_validations WHERE user_id = ? AND course_slug = ?')
        .all(req.user.id, course.slug);

      const readStories = db
        .prepare('SELECT week_number FROM week_story_reads WHERE user_id = ? AND course_slug = ?')
        .all(req.user.id, course.slug);
      for (const r of readStories) {
        storyReadSet.add(r.week_number);
      }

      const quizRows = db
        .prepare('SELECT week_number, score, total_questions, percent, passed, stars, completed_at FROM week_quiz_attempts WHERE user_id = ? AND course_slug = ?')
        .all(req.user.id, course.slug);
      for (const q of quizRows) {
        quizResultMap.set(q.week_number, q);
      }
    }

    const guestMode = !req.user;
    const enrichedLessons = lessons.map((lesson) => {
      const lockedForGuest = guestMode && lesson.allow_guest !== 1;
      const parsedPayload = lockedForGuest ? null : safeParsePayload(lesson.payload_json);
      return {
        id: lesson.id,
        course_id: lesson.course_id,
        title: lesson.title,
        lesson_order: lesson.lesson_order,
        video_url: lockedForGuest ? '' : lesson.video_url,
        content: lockedForGuest ? '' : lesson.content,
        code_example: lockedForGuest ? '' : lesson.code_example,
        transcript: lockedForGuest ? '' : lesson.transcript,
        audio_url: lesson.audio_url,
        is_published: lesson.is_published,
        lesson_type: lesson.lesson_type || 'legacy',
        module_slug: lesson.module_slug || '',
        module_order: lesson.module_order ?? 0,
        unit_code: lesson.unit_code || '',
        estimated_minutes: lesson.estimated_minutes ?? 20,
        allow_guest: lesson.allow_guest ?? 0,
        locked_for_guest: lockedForGuest,
        payload: parsedPayload,
        resources: lockedForGuest ? [] : parseResourcesJson(lesson.resources_json),
        completed: completedSet.has(lesson.id),
        step_progress: stepProgressMap.get(lesson.id) || null,
      };
    });

    const phase2Blueprints = allCourseLessons
      .filter((l) => l.is_published === 0 && l.lesson_type === 'interactive_primm' && l.module_order >= 5)
      .map((l) => {
        const parsed = safeParsePayload(l.payload_json);
        return {
          id: l.id,
          unit_code: l.unit_code,
          module_slug: l.module_slug,
          module_title: parsed?.module_title || `Módulo ${l.module_order}`,
          title: l.title,
          estimated_minutes: l.estimated_minutes,
          feed_up: parsed?.feed_up || '',
        };
      });

    const completedCount = enrichedLessons.filter((l) => l.completed).length;
    const progressPercent = lessons.length > 0 ? Math.round((completedCount / lessons.length) * 100) : 0;

    const weeks =
      course.slug === 'python'
        ? loadPythonTrackContent().weeks.map((week) => ({
            ...week,
            story_read: storyReadSet.has(week.week_number),
            quiz_result: quizResultMap.get(week.week_number) || null,
          }))
        : [];

    return res.json({
      guest_mode: guestMode,
      course: {
        ...course,
        lessons_count: lessons.length,
        completed_count: completedCount,
        progress_percent: progressPercent,
      },
      lessons: enrichedLessons,
      weeks,
      module_validations: moduleValidations,
      phase2_blueprints: phase2Blueprints,
    });
  });

  router.post('/', requireStaff, (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const slug = normalizeSlug(req.body?.slug || title);
    const description = sanitizeText(req.body?.description, 1000);
    const level = sanitizeText(req.body?.level, 40) || 'Iniciante';
    const themeColor = sanitizeText(req.body?.theme_color, 40) || 'mesh-python';
    const rawAudio = sanitizeText(req.body?.audio_url, 500);
    const audioUrl = rawAudio || null;
    const isPublished = parseBooleanFlag(req.body?.is_published, 1);

    let instructorId = req.user.id;
    if (req.user.role === 'admin' && req.body?.instructor_id !== undefined) {
      const check = validateInstructorId(req.body.instructor_id);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      instructorId = check.id;
    }

    if (!title || !slug || !SLUG_REGEX.test(slug) || !description) {
      return res.status(400).json({ error: 'Título, slug válido e descrição são obrigatórios.' });
    }
    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Nível inválido. Use Iniciante, Intermediário ou Avançado.' });
    }
    if (!ALLOWED_THEMES.has(themeColor)) {
      return res.status(400).json({ error: 'Tema visual inválido.' });
    }
    if (audioUrl && !isSafeMediaUrl(audioUrl)) {
      return res.status(400).json({ error: 'URL de áudio inválida. Use HTTPS ou caminho /audio/...' });
    }

    const exists = db.prepare('SELECT id FROM courses WHERE slug = ?').get(slug);
    if (exists) {
      return res.status(409).json({ error: 'Já existe um curso com este slug.' });
    }

    const info = db
      .prepare(
        `INSERT INTO courses (slug, title, description, level, theme_color, audio_url, is_published, instructor_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(slug, title, description, level, themeColor, audioUrl, isPublished, instructorId);

    const created = db
      .prepare(
        `SELECT c.*, u.name AS instructor_name
         FROM courses c
         LEFT JOIN users u ON u.id = c.instructor_id
         WHERE c.id = ?`,
      )
      .get(Number(info.lastInsertRowid));
    return res.status(201).json({ course: created });
  });

  router.put('/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID do curso inválido.' });
    }

    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Curso não encontrado.' });
    }
    if (!canManageCourse(req.user, existing)) {
      return res.status(403).json({ error: 'Você só pode editar cursos vinculados ao seu perfil.' });
    }

    const title = sanitizeText(req.body?.title, 120) || existing.title;
    const slug = req.body?.slug ? normalizeSlug(req.body.slug) : existing.slug;
    const description = sanitizeText(req.body?.description, 1000) || existing.description;
    const level = sanitizeText(req.body?.level, 40) || existing.level;
    const themeColor = sanitizeText(req.body?.theme_color, 40) || existing.theme_color;
    const audioUrl =
      req.body?.audio_url !== undefined ? sanitizeText(req.body.audio_url, 500) || null : existing.audio_url;
    const isPublished =
      req.body?.is_published !== undefined
        ? parseBooleanFlag(req.body.is_published, existing.is_published)
        : existing.is_published;

    let instructorId = existing.instructor_id;
    if (req.user.role === 'admin' && req.body?.instructor_id !== undefined) {
      const check = validateInstructorId(req.body.instructor_id);
      if (!check.ok) {
        return res.status(400).json({ error: check.error });
      }
      instructorId = check.id;
    }

    if (!SLUG_REGEX.test(slug)) {
      return res.status(400).json({ error: 'Slug inválido.' });
    }
    if (!ALLOWED_LEVELS.has(level)) {
      return res.status(400).json({ error: 'Nível inválido.' });
    }
    if (!ALLOWED_THEMES.has(themeColor)) {
      return res.status(400).json({ error: 'Tema visual inválido.' });
    }
    if (audioUrl && !isSafeMediaUrl(audioUrl)) {
      return res.status(400).json({ error: 'URL de áudio inválida. Use HTTPS ou caminho /audio/...' });
    }

    const duplicate = db.prepare('SELECT id FROM courses WHERE slug = ? AND id != ?').get(slug, id);
    if (duplicate) {
      return res.status(409).json({ error: 'Já existe outro curso com este slug.' });
    }

    db.prepare(
      `UPDATE courses
       SET slug = ?, title = ?, description = ?, level = ?, theme_color = ?, audio_url = ?, is_published = ?, instructor_id = ?
       WHERE id = ?`,
    ).run(slug, title, description, level, themeColor, audioUrl, isPublished, instructorId, id);

    const updated = db
      .prepare(
        `SELECT c.*, u.name AS instructor_name
         FROM courses c
         LEFT JOIN users u ON u.id = c.instructor_id
         WHERE c.id = ?`,
      )
      .get(id);
    return res.json({ course: updated });
  });

  router.patch('/:id/visibility', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID do curso inválido.' });
    }

    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Curso não encontrado.' });
    }
    if (!canManageCourse(req.user, existing)) {
      return res.status(403).json({ error: 'Você só pode alterar a visibilidade de seus próprios cursos.' });
    }

    const nextVisibility =
      req.body?.is_published !== undefined
        ? parseBooleanFlag(req.body.is_published, existing.is_published)
        : existing.is_published
          ? 0
          : 1;

    db.prepare('UPDATE courses SET is_published = ? WHERE id = ?').run(nextVisibility, id);
    const updated = db
      .prepare(
        `SELECT c.*, u.name AS instructor_name
         FROM courses c
         LEFT JOIN users u ON u.id = c.instructor_id
         WHERE c.id = ?`,
      )
      .get(id);

    return res.json({ course: updated });
  });

  router.delete('/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID do curso inválido.' });
    }
    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Curso não encontrado.' });
    }
    if (!canManageCourse(req.user, existing)) {
      return res.status(403).json({ error: 'Você só pode excluir cursos vinculados ao seu perfil.' });
    }

    db.prepare('DELETE FROM courses WHERE id = ?').run(id);
    return res.json({ ok: true });
  });

  return router;
}
