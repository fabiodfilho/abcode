import { Router } from 'express';
import { loadPythonTrackContent } from '../database/import-python-track.js';
import { noStore } from '../middleware/security.js';
import { isSafeExternalUrl, normalizeSlug, sanitizeText } from '../middleware/validate.js';

const ALLOWED_CHALLENGE_LEVELS = new Set(['muito_facil', 'na_medida', 'pesado_demais']);
const ALLOWED_REPORT_STATUS = new Set(['aberto', 'em_analise', 'resolvido']);

export function createLearningRouter(db, { optionalAuth, requireAuth, requireStaff }) {
  const router = Router();

  // --- Glossário Bilíngue (Português Claro + Libras) ---
  router.get('/glossary', (req, res) => {
    const q = sanitizeText(req.query?.q || '', 60).toLowerCase();
    const rows = q
      ? db
          .prepare(
            `SELECT * FROM glossary_terms
             WHERE LOWER(term) LIKE ? OR LOWER(slug) LIKE ? OR LOWER(definition_plain) LIKE ?
             ORDER BY term ASC`,
          )
          .all(`%${q}%`, `%${q}%`, `%${q}%`)
      : db.prepare('SELECT * FROM glossary_terms ORDER BY term ASC').all();
    return res.json({ terms: rows });
  });

  router.post('/glossary', requireStaff, (req, res) => {
    const term = sanitizeText(req.body?.term, 80);
    const slug = normalizeSlug(req.body?.slug || term);
    const pythonKeyword = sanitizeText(req.body?.python_keyword || '', 40);
    const definitionPlain = sanitizeText(req.body?.definition_plain, 500);
    const exampleCode = typeof req.body?.example_code === 'string' ? req.body.example_code.slice(0, 400) : '';
    const librasUrl = sanitizeText(req.body?.libras_video_url || '', 500);
    const librasStatus =
      sanitizeText(req.body?.libras_status || '', 120) ||
      (librasUrl ? 'Vídeo em Libras disponível' : 'Sinal em gravação pela comunidade');

    if (!term || !slug || !definitionPlain) {
      return res.status(400).json({ error: 'Termo, slug e definição em Português Claro são obrigatórios.' });
    }
    if (librasUrl && !isSafeExternalUrl(librasUrl)) {
      return res.status(400).json({ error: 'URL do vídeo em Libras deve usar HTTPS seguro.' });
    }

    const exists = db.prepare('SELECT id FROM glossary_terms WHERE slug = ?').get(slug);
    if (exists) {
      return res.status(409).json({ error: 'Já existe um termo com este slug no glossário.' });
    }

    const info = db
      .prepare(
        `INSERT INTO glossary_terms (slug, term, python_keyword, definition_plain, example_code, libras_video_url, libras_status)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(slug, term, pythonKeyword, definitionPlain, exampleCode, librasUrl, librasStatus);

    const created = db.prepare('SELECT * FROM glossary_terms WHERE id = ?').get(Number(info.lastInsertRowid));
    return res.status(201).json({ term: created });
  });

  router.put('/glossary/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de termo inválido.' });
    }
    const existing = db.prepare('SELECT * FROM glossary_terms WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Termo não encontrado.' });
    }

    const term = sanitizeText(req.body?.term, 80) || existing.term;
    const definitionPlain = sanitizeText(req.body?.definition_plain, 500) || existing.definition_plain;
    const exampleCode =
      typeof req.body?.example_code === 'string' ? req.body.example_code.slice(0, 400) : existing.example_code;
    const librasUrl =
      req.body?.libras_video_url !== undefined
        ? sanitizeText(req.body.libras_video_url, 500)
        : existing.libras_video_url;
    const librasStatus =
      req.body?.libras_status !== undefined
        ? sanitizeText(req.body.libras_status, 120)
        : librasUrl
          ? 'Vídeo em Libras disponível'
          : 'Sinal em gravação pela comunidade';

    if (librasUrl && !isSafeExternalUrl(librasUrl)) {
      return res.status(400).json({ error: 'URL do vídeo em Libras deve usar HTTPS seguro.' });
    }

    db.prepare(
      `UPDATE glossary_terms
       SET term = ?, definition_plain = ?, example_code = ?, libras_video_url = ?, libras_status = ?, updated_at = datetime('now')
       WHERE id = ?`,
    ).run(term, definitionPlain, exampleCode, librasUrl, librasStatus, id);

    const updated = db.prepare('SELECT * FROM glossary_terms WHERE id = ?').get(id);
    return res.json({ term: updated });
  });

  router.delete('/glossary/:id', requireStaff, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID de termo inválido.' });
    }
    db.prepare('DELETE FROM glossary_terms WHERE id = ?').run(id);
    return res.json({ ok: true });
  });

  // --- Desafios "Já sei este módulo" (M1-M4) ---
  router.get('/module-validations', (_req, res) => {
    const { moduleValidations } = loadPythonTrackContent();
    return res.json({ validations: moduleValidations });
  });

  // --- Storytelling da Semana (marca capítulo como lido) ---
  router.post('/week-story', requireAuth, noStore, (req, res) => {
    const courseSlug = sanitizeText(req.body?.course_slug || 'python', 64).toLowerCase();
    const weekNumber = Number.parseInt(String(req.body?.week_number), 10);
    if (!Number.isInteger(weekNumber) || weekNumber < 1 || weekNumber > 12) {
      return res.status(400).json({ error: 'Número de semana inválido.' });
    }
    db.prepare(
      `INSERT OR IGNORE INTO week_story_reads (user_id, course_slug, week_number)
       VALUES (?, ?, ?)`,
    ).run(req.user.id, courseSlug, weekNumber);
    return res.json({ ok: true, week_number: weekNumber });
  });

  // --- Quiz Avaliativo ao final de cada Semana (sem penalidade ao refazer) ---
  router.post('/week-quiz', requireAuth, noStore, (req, res) => {
    const courseSlug = sanitizeText(req.body?.course_slug || 'python', 64).toLowerCase();
    const weekNumber = Number.parseInt(String(req.body?.week_number), 10);
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};

    const { weeks } = loadPythonTrackContent();
    const week = weeks.find((w) => w.week_number === weekNumber);
    if (!week || !week.quiz) {
      return res.status(404).json({ error: 'Quiz da semana não encontrado.' });
    }

    const questions = week.quiz.questions || [];
    let score = 0;
    for (const q of questions) {
      const chosenId = String(answers[q.id] || '');
      const correctOpt = (q.options || []).find((o) => o.correct);
      if (correctOpt && chosenId === correctOpt.id) {
        score += 1;
      }
    }

    const total = questions.length || 1;
    const percent = Math.round((score / total) * 100);
    const passed = percent >= (week.quiz.passing_percent || 60) ? 1 : 0;
    const stars = percent >= 95 ? 3 : percent >= 75 ? 2 : passed ? 1 : 0;
    const points = week.quiz.mastery_points || 40;
    const compKey = week.quiz.competency || 'logica_fluxo';

    const saveTx = db.transaction(() => {
      const existing = db
        .prepare('SELECT passed, stars, percent FROM week_quiz_attempts WHERE user_id = ? AND course_slug = ? AND week_number = ?')
        .get(req.user.id, courseSlug, weekNumber);

      const firstPass = passed === 1 && (!existing || existing.passed === 0);

      db.prepare(
        `INSERT INTO week_quiz_attempts (user_id, course_slug, week_number, score, total_questions, percent, passed, stars, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, course_slug, week_number) DO UPDATE SET
           score = MAX(week_quiz_attempts.score, excluded.score),
           total_questions = excluded.total_questions,
           percent = MAX(week_quiz_attempts.percent, excluded.percent),
           passed = MAX(week_quiz_attempts.passed, excluded.passed),
           stars = MAX(week_quiz_attempts.stars, excluded.stars),
           completed_at = datetime('now')`,
      ).run(req.user.id, courseSlug, weekNumber, score, total, percent, passed, stars);

      if (firstPass) {
        db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(points, req.user.id);
        db.prepare(
          `INSERT INTO competency_scores (user_id, competency_key, points, evidences_count, updated_at)
           VALUES (?, ?, ?, 1, datetime('now'))
           ON CONFLICT(user_id, competency_key) DO UPDATE SET
             points = competency_scores.points + excluded.points,
             evidences_count = competency_scores.evidences_count + 1,
             updated_at = datetime('now')`,
        ).run(req.user.id, compKey, points);
      }

      const best = db
        .prepare('SELECT week_number, score, total_questions, percent, passed, stars, completed_at FROM week_quiz_attempts WHERE user_id = ? AND course_slug = ? AND week_number = ?')
        .get(req.user.id, courseSlug, weekNumber);

      return { firstPass, best };
    });

    const { firstPass, best } = saveTx();
    return res.json({
      ok: true,
      attempt: { score, total_questions: total, percent, passed: Boolean(passed), stars },
      best,
      mastery_earned: firstPass ? points : 0,
    });
  });

  // --- Micro-pulso opcional ao concluir unidade ---
  router.post('/pulse', requireAuth, noStore, (req, res) => {
    const lessonId = Number.parseInt(String(req.body?.lesson_id), 10);
    const clarityRating = Number.parseInt(String(req.body?.clarity_rating), 10);
    const challengeLevel = sanitizeText(req.body?.challenge_level, 24);
    const blockerNote = sanitizeText(req.body?.blocker_note || '', 400);

    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({ error: 'Unidade inválida.' });
    }
    if (!Number.isInteger(clarityRating) || clarityRating < 1 || clarityRating > 5) {
      return res.status(400).json({ error: 'Avalie a clareza de 1 a 5.' });
    }
    if (!ALLOWED_CHALLENGE_LEVELS.has(challengeLevel)) {
      return res.status(400).json({ error: 'Selecione um nível de desafio válido.' });
    }

    db.prepare(
      `INSERT INTO unit_pulse_feedback (user_id, lesson_id, clarity_rating, challenge_level, blocker_note)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(req.user.id, lessonId, clarityRating, challengeLevel, blockerNote);

    return res.status(201).json({ ok: true });
  });

  // --- Relato de barreira de acessibilidade (WCAG 3.2.6) ---
  router.post('/accessibility-report', optionalAuth, noStore, (req, res) => {
    const pagePath = sanitizeText(req.body?.page_path || '', 200);
    const unitCode = sanitizeText(req.body?.unit_code || '', 32);
    const description = sanitizeText(req.body?.description || '', 1200);
    const librasUrl = sanitizeText(req.body?.libras_video_url || '', 500);

    if (!description || description.length < 8) {
      return res.status(400).json({ error: 'Descreva a barreira encontrada (mínimo 8 caracteres).' });
    }
    if (librasUrl && !isSafeExternalUrl(librasUrl)) {
      return res.status(400).json({ error: 'Link opcional de vídeo em Libras deve usar HTTPS seguro.' });
    }

    const info = db
      .prepare(
        `INSERT INTO accessibility_reports (user_id, page_path, unit_code, description, libras_video_url)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(req.user?.id ?? null, pagePath, unitCode, description, librasUrl);

    return res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
  });

  // --- Evento agregado anônimo (Ativação D0 em M0/U1.1 sem login ou erro repetido) ---
  router.post('/d0-event', optionalAuth, (req, res) => {
    const eventType = req.body?.event_type === 'repeated_error' ? 'repeated_error' : 'd0_guest_run';
    const unitCode = sanitizeText(req.body?.unit_code || '', 24);
    const detail = sanitizeText(req.body?.detail || '', 64);

    db.prepare('INSERT INTO pedagogical_events (event_type, unit_code, detail) VALUES (?, ?, ?)').run(
      eventType,
      unitCode,
      detail,
    );
    return res.status(201).json({ ok: true });
  });

  // --- Indicadores Pedagógicos (Painel Admin/Professor) ---
  router.get('/admin/metrics', requireStaff, noStore, (_req, res) => {
    const registeredStudents = db.prepare("SELECT COUNT(*) AS total FROM users WHERE role = 'student'").get().total;
    const activeStudents = db
      .prepare(
        `SELECT COUNT(DISTINCT up.user_id) AS total
         FROM user_progress up
         INNER JOIN users u ON u.id = up.user_id
         WHERE u.role = 'student'`,
      )
      .get().total;

    const intentionalStudents = db
      .prepare(
        `SELECT COUNT(DISTINCT lg.user_id) AS total
         FROM learner_goals lg
         INNER JOIN users u ON u.id = lg.user_id
         WHERE u.role = 'student'
           AND EXISTS (
             SELECT 1 FROM user_progress up
             INNER JOIN lessons l ON l.id = up.lesson_id
             WHERE up.user_id = lg.user_id AND l.module_slug = 'm1'
           )`,
      )
      .get().total;

    const d0GuestRuns = db
      .prepare("SELECT COUNT(*) AS total FROM pedagogical_events WHERE event_type = 'd0_guest_run'")
      .get().total;

    // Retenção Semana 2 (PDF §10.1): alunos que concluíram >= 1 unidade e registraram atividade >= 7 dias depois
    const week2Retained = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM (
           SELECT up.user_id,
                  MIN(julianday(up.completed_at)) AS first_day,
                  MAX(julianday(up.completed_at)) AS last_day
           FROM user_progress up
           INNER JOIN users u ON u.id = up.user_id
           WHERE u.role = 'student'
           GROUP BY up.user_id
           HAVING (last_day - first_day) >= 7
         )`,
      )
      .get().total;

    const repeatedErrors = db
      .prepare(
        `SELECT unit_code, detail AS error_type, COUNT(*) AS occurrences
         FROM pedagogical_events
         WHERE event_type = 'repeated_error'
         GROUP BY unit_code, detail
         ORDER BY occurrences DESC
         LIMIT 12`,
      )
      .all();

    const pulseByUnit = db
      .prepare(
        `SELECT l.unit_code, l.title,
                COUNT(f.id) AS responses,
                ROUND(AVG(f.clarity_rating), 2) AS avg_clarity,
                SUM(CASE WHEN f.challenge_level = 'muito_facil' THEN 1 ELSE 0 END) AS muito_facil,
                SUM(CASE WHEN f.challenge_level = 'na_medida' THEN 1 ELSE 0 END) AS na_medida,
                SUM(CASE WHEN f.challenge_level = 'pesado_demais' THEN 1 ELSE 0 END) AS pesado_demais
         FROM unit_pulse_feedback f
         INNER JOIN lessons l ON l.id = f.lesson_id
         GROUP BY f.lesson_id
         ORDER BY responses DESC
         LIMIT 20`,
      )
      .all();

    const accessibilityReports = db
      .prepare(
        `SELECT r.*, u.name AS reporter_name
         FROM accessibility_reports r
         LEFT JOIN users u ON u.id = r.user_id
         ORDER BY r.created_at DESC
         LIMIT 50`,
      )
      .all();

    return res.json({
      funnel: {
        registered: registeredStudents,
        active: activeStudents,
        intentional: intentionalStudents,
      },
      d0_guest_runs: d0GuestRuns,
      week2_retention: {
        retained_students: week2Retained,
        rate_percent: activeStudents > 0 ? Math.round((week2Retained / activeStudents) * 100) : 0,
      },
      repeated_errors: repeatedErrors,
      pulse_by_unit: pulseByUnit,
      accessibility_reports: accessibilityReports,
    });
  });

  router.patch('/admin/accessibility-reports/:id', requireStaff, noStore, (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    const status = sanitizeText(req.body?.status || '', 24);
    if (!Number.isInteger(id) || id <= 0 || !ALLOWED_REPORT_STATUS.has(status)) {
      return res.status(400).json({ error: 'ID ou status inválido.' });
    }
    db.prepare('UPDATE accessibility_reports SET status = ? WHERE id = ?').run(status, id);
    return res.json({ ok: true });
  });

  return router;
}
