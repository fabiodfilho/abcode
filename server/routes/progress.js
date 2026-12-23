import { Router } from 'express';
import { config } from '../config/env.js';
import { COMPETENCY_KEYS } from '../database/import-python-track.js';
import { noStore } from '../middleware/security.js';
import { sanitizeText } from '../middleware/validate.js';

const COMPETENCY_META = Object.freeze({
  leitura_rastreamento: {
    label: 'Leitura e Rastreamento',
    description: 'Prever saídas, rastrear variáveis em tabela e ler tracebacks com autonomia.',
  },
  logica_fluxo: {
    label: 'Lógica e Fluxo',
    description: 'Decisões com if/elif/else, operadores lógicos e laços for/while seguros.',
  },
  depuracao_testes: {
    label: 'Depuração e Testes',
    description: 'Diagnosticar bugs em 4 passos e validar fronteiras com assert.',
  },
  estruturas_dados: {
    label: 'Estruturas de Dados',
    description: 'Strings, listas, tuplas, dicionários e manipulação sem efeitos colaterais.',
  },
  arquitetura_projetos: {
    label: 'Arquitetura de Projetos',
    description: 'Decompor problemas em funções puras e entregar microprojetos modulares.',
  },
  colaboracao_aberta: {
    label: 'Colaboração Aberta',
    description: 'Documentação clara, acessibilidade nativa e contribuição comunitária.',
  },
});

export function computeCompetencyTier(points) {
  if (points >= 220) {
    return { tier: 'Mentor', next_threshold: 220, percent: 100 };
  }
  if (points >= 120) {
    return { tier: 'Autônomo', next_threshold: 220, percent: Math.round(((points - 120) / 100) * 100) };
  }
  if (points >= 50) {
    return { tier: 'Praticante', next_threshold: 120, percent: Math.round(((points - 50) / 70) * 100) };
  }
  return { tier: 'Iniciado', next_threshold: 50, percent: Math.min(100, Math.round((points / 50) * 100)) };
}

function parseUnitPayload(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return null;
  }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function createProgressRouter(db, { requireAuth }) {
  const router = Router();
  router.use(noStore);

  function creditCompetencies(userId, competencies, points) {
    const keys = Array.isArray(competencies) && competencies.length > 0 ? competencies : ['logica_fluxo'];
    const perComp = Math.max(10, Math.round(points / keys.length));
    const upsert = db.prepare(
      `INSERT INTO competency_scores (user_id, competency_key, points, evidences_count, updated_at)
       VALUES (?, ?, ?, 1, datetime('now'))
       ON CONFLICT(user_id, competency_key) DO UPDATE SET
         points = competency_scores.points + excluded.points,
         evidences_count = competency_scores.evidences_count + 1,
         updated_at = datetime('now')`,
    );
    for (const key of keys) {
      if (COMPETENCY_META[key]) {
        upsert.run(userId, key, perComp);
      }
    }
  }

  function touchLearnerSession(userId) {
    db.prepare(
      `INSERT INTO learner_goals (user_id, weekly_sessions_target, last_session_at, updated_at)
       VALUES (?, 3, datetime('now'), datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         last_session_at = datetime('now'),
         updated_at = datetime('now')`,
    ).run(userId);
  }

  router.get('/', requireAuth, (req, res) => {
    const user = db.prepare('SELECT id, name, email, role, xp FROM users WHERE id = ?').get(req.user.id);
    const courses = db.prepare('SELECT * FROM courses WHERE is_published = 1 ORDER BY id ASC').all();
    const completedRows = db
      .prepare('SELECT lesson_id, completed_at FROM user_progress WHERE user_id = ? ORDER BY completed_at DESC')
      .all(req.user.id);
    const completedSet = new Set(completedRows.map((row) => row.lesson_id));

    const lessonsByCourseStmt = db.prepare(
      'SELECT id, title, unit_code, module_slug, lesson_order FROM lessons WHERE course_id = ? AND is_published = 1 ORDER BY module_order ASC, lesson_order ASC, id ASC',
    );

    const coursesProgress = courses.map((course) => {
      const lessons = lessonsByCourseStmt.all(course.id);
      const totalLessons = lessons.length;
      const completedLessons = lessons.filter((l) => completedSet.has(l.id)).length;
      const percent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const nextLesson = lessons.find((l) => !completedSet.has(l.id)) ?? lessons[lessons.length - 1] ?? null;

      return {
        id: course.id,
        slug: course.slug,
        title: course.title,
        level: course.level,
        theme_color: course.theme_color,
        total_lessons: totalLessons,
        completed_lessons: completedLessons,
        percent,
        next_lesson_id: nextLesson?.id ?? null,
        next_lesson_title: nextLesson?.title ?? null,
      };
    });

    const continueCourse =
      coursesProgress.find((c) => c.completed_lessons > 0 && c.percent < 100) ??
      coursesProgress.find((c) => c.slug === 'python' && c.total_lessons > 0) ??
      coursesProgress.find((c) => c.total_lessons > 0) ??
      null;

    // Mapa das 6 competências (tabela/barras lineares)
    const scoreRows = db.prepare('SELECT competency_key, points, evidences_count FROM competency_scores WHERE user_id = ?').all(req.user.id);
    const scoreMap = new Map(scoreRows.map((r) => [r.competency_key, r]));
    const competencyMap = COMPETENCY_KEYS.map((key) => {
      const rec = scoreMap.get(key) || { points: 0, evidences_count: 0 };
      const tierInfo = computeCompetencyTier(rec.points);
      return {
        key,
        label: COMPETENCY_META[key].label,
        description: COMPETENCY_META[key].description,
        points: rec.points,
        evidences_count: rec.evidences_count,
        ...tierInfo,
      };
    });

    // Meta semanal + detecção de retorno após 7+ dias ("Voltar sem Culpa")
    const goalRow = db.prepare('SELECT weekly_sessions_target, last_session_at, updated_at FROM learner_goals WHERE user_id = ?').get(req.user.id);
    const lastSessionRaw = goalRow?.last_session_at || completedRows[0]?.completed_at || null;
    let daysSinceLastSession = 0;
    if (lastSessionRaw) {
      const parsedMs = Date.parse(lastSessionRaw.includes('T') ? lastSessionRaw : `${lastSessionRaw.replace(' ', 'T')}Z`);
      if (Number.isFinite(parsedMs)) {
        daysSinceLastSession = Math.max(0, Math.floor((Date.now() - parsedMs) / (1000 * 60 * 60 * 24)));
      }
    }

    // Sessões realizadas nos últimos 7 dias (evidências concluídas)
    const weeklyDone = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM user_progress
         WHERE user_id = ? AND completed_at >= datetime('now', '-7 days')`,
      )
      .get(req.user.id).total;

    // Portfólio Vivo (desafios Make concluídos com código salvo + validações de módulo)
    const portfolioSteps = db
      .prepare(
        `SELECT sp.lesson_id, sp.selected_make_option, sp.best_code, sp.completed_at,
                l.unit_code, l.title AS lesson_title, c.slug AS course_slug, c.title AS course_title
         FROM lesson_step_progress sp
         INNER JOIN lessons l ON l.id = sp.lesson_id
         INNER JOIN courses c ON c.id = l.course_id
         WHERE sp.user_id = ? AND sp.make_done = 1 AND TRIM(sp.best_code) != ''
         ORDER BY sp.updated_at DESC
         LIMIT 20`,
      )
      .all(req.user.id);

    const moduleValidations = db
      .prepare('SELECT course_slug, module_slug, validation_type, code_snapshot, completed_at FROM module_validations WHERE user_id = ? ORDER BY completed_at DESC')
      .all(req.user.id);

    return res.json({
      user,
      summary: {
        xp: user.xp,
        mastery_points: competencyMap.reduce((acc, item) => acc + item.points, 0) || user.xp,
        completed_lessons: completedSet.size,
        courses_started: coursesProgress.filter((c) => c.completed_lessons > 0).length,
        courses_completed: coursesProgress.filter((c) => c.total_lessons > 0 && c.percent === 100).length,
      },
      competency_map: competencyMap,
      learner_goal: {
        weekly_sessions_target: goalRow?.weekly_sessions_target ?? 3,
        weekly_sessions_done: weeklyDone,
        last_session_at: lastSessionRaw,
        days_since_last_session: daysSinceLastSession,
        show_return_without_guilt: Boolean(lastSessionRaw && daysSinceLastSession >= 7),
      },
      portfolio_items: portfolioSteps,
      module_validations: moduleValidations,
      continue_course: continueCourse,
      courses: coursesProgress,
    });
  });

  // Atualiza meta semanal editável sem penalidade
  router.put('/goal', requireAuth, (req, res) => {
    const target = Number.parseInt(String(req.body?.weekly_sessions_target), 10);
    if (!Number.isInteger(target) || target < 1 || target > 7) {
      return res.status(400).json({ error: 'Escolha uma meta semanal entre 1 e 7 sessões.' });
    }
    db.prepare(
      `INSERT INTO learner_goals (user_id, weekly_sessions_target, last_session_at, updated_at)
       VALUES (?, ?, datetime('now'), datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET
         weekly_sessions_target = excluded.weekly_sessions_target,
         updated_at = datetime('now')`,
    ).run(req.user.id, target);

    return res.json({ ok: true, weekly_sessions_target: target });
  });

  // Registra validação rápida ("Já sei este módulo") ou microprojeto
  router.post('/module-validation', requireAuth, (req, res) => {
    const courseSlug = sanitizeText(req.body?.course_slug || 'python', 64).toLowerCase();
    const moduleSlug = sanitizeText(req.body?.module_slug, 32).toLowerCase();
    const validationType = req.body?.validation_type === 'microproject' ? 'microproject' : 'fast_track';
    const codeSnapshot = typeof req.body?.code_snapshot === 'string' ? req.body.code_snapshot.slice(0, 12000) : '';
    const competency = sanitizeText(req.body?.competency || 'logica_fluxo', 40);
    const points = Math.min(60, Math.max(10, Number.parseInt(String(req.body?.mastery_points ?? 40), 10) || 40));

    if (!moduleSlug || !/^m[0-7]$/.test(moduleSlug)) {
      return res.status(400).json({ error: 'Módulo inválido para validação.' });
    }

    const tx = db.transaction(() => {
      const insert = db
        .prepare(
          `INSERT OR IGNORE INTO module_validations (user_id, course_slug, module_slug, validation_type, code_snapshot)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(req.user.id, courseSlug, moduleSlug, validationType, codeSnapshot);

      const newlyValidated = insert.changes > 0;
      if (newlyValidated) {
        creditCompetencies(req.user.id, [competency], points);
        db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(points, req.user.id);
      }
      touchLearnerSession(req.user.id);
      return newlyValidated;
    });

    const newlyValidated = tx();
    return res.json({ ok: true, newly_validated: newlyValidated, mastery_earned: newlyValidated ? points : 0 });
  });

  // Migra progresso local de visitante (M0 e U1.1) após criar conta ou entrar
  router.post('/migrate-guest', requireAuth, (req, res) => {
    const entries = Array.isArray(req.body?.entries) ? req.body.entries.slice(0, 10) : [];
    if (entries.length === 0) {
      return res.json({ ok: true, migrated_count: 0 });
    }

    const migrateTx = db.transaction(() => {
      let migrated = 0;
      for (const entry of entries) {
        const unitCode = sanitizeText(entry?.unit_code, 20);
        if (!unitCode) {
          continue;
        }
        const lesson = db
          .prepare('SELECT id, allow_guest, payload_json FROM lessons WHERE unit_code = ? AND allow_guest = 1')
          .get(unitCode);
        if (!lesson) {
          continue;
        }

        const predictDone = entry.predict_done ? 1 : 0;
        const runDone = entry.run_done ? 1 : 0;
        const investigateDone = entry.investigate_done ? 1 : 0;
        const modifyDone = entry.modify_done ? 1 : 0;
        const parsonsDone = entry.parsons_done ? 1 : 0;
        const makeDone = entry.make_done ? 1 : 0;
        const bestCode = typeof entry.best_code === 'string' ? entry.best_code.slice(0, 12000) : '';
        const selectedOpt = sanitizeText(entry.selected_make_option || '', 64);

        db.prepare(
          `INSERT INTO lesson_step_progress (
             user_id, lesson_id, predict_done, run_done, investigate_done, modify_done,
             parsons_done, make_done, selected_make_option, best_code, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
           ON CONFLICT(user_id, lesson_id) DO UPDATE SET
             predict_done = MAX(predict_done, excluded.predict_done),
             run_done = MAX(run_done, excluded.run_done),
             investigate_done = MAX(investigate_done, excluded.investigate_done),
             modify_done = MAX(modify_done, excluded.modify_done),
             parsons_done = MAX(parsons_done, excluded.parsons_done),
             make_done = MAX(make_done, excluded.make_done),
             selected_make_option = COALESCE(NULLIF(excluded.selected_make_option, ''), selected_make_option),
             best_code = COALESCE(NULLIF(excluded.best_code, ''), best_code),
             updated_at = datetime('now')`,
        ).run(
          req.user.id,
          lesson.id,
          predictDone,
          runDone,
          investigateDone,
          modifyDone,
          parsonsDone,
          makeDone,
          selectedOpt,
          bestCode,
        );

        const meetsEvidence = predictDone === 1 && (modifyDone === 1 || parsonsDone === 1) && makeDone === 1;
        if (meetsEvidence) {
          const ins = db
            .prepare('INSERT OR IGNORE INTO user_progress (user_id, lesson_id) VALUES (?, ?)')
            .run(req.user.id, lesson.id);
          if (ins.changes > 0) {
            const payload = parseUnitPayload(lesson.payload_json);
            const points = payload?.mastery_points || 25;
            creditCompetencies(req.user.id, payload?.competencies, points);
            db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(points, req.user.id);
          }
        }
        migrated += 1;
      }
      if (migrated > 0) {
        touchLearnerSession(req.user.id);
      }
      return migrated;
    });

    const migratedCount = migrateTx();
    return res.json({ ok: true, migrated_count: migratedCount });
  });

  // Salva evidência parcial de uma etapa (PRIMM, Parsons, Make, tentativas, dicas, erros repetidos)
  router.post('/:lessonId/step', requireAuth, (req, res) => {
    const lessonId = Number.parseInt(req.params.lessonId, 10);
    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }

    const lesson = db.prepare('SELECT id, unit_code, is_published FROM lessons WHERE id = ?').get(lessonId);
    if (!lesson) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }

    const existing = db
      .prepare('SELECT * FROM lesson_step_progress WHERE user_id = ? AND lesson_id = ?')
      .get(req.user.id, lessonId);

    const predictDone = req.body?.predict_done ? 1 : existing?.predict_done || 0;
    const predictChoice =
      req.body?.predict_choice !== undefined
        ? sanitizeText(req.body.predict_choice, 32)
        : existing?.predict_choice || '';
    const runDone = req.body?.run_done ? 1 : existing?.run_done || 0;
    const investigateDone = req.body?.investigate_done ? 1 : existing?.investigate_done || 0;
    const modifyDone = req.body?.modify_done ? 1 : existing?.modify_done || 0;
    const parsonsDone = req.body?.parsons_done ? 1 : existing?.parsons_done || 0;
    const makeDone = req.body?.make_done ? 1 : existing?.make_done || 0;
    const selectedMakeOption =
      req.body?.selected_make_option !== undefined
        ? sanitizeText(req.body.selected_make_option, 64)
        : existing?.selected_make_option || '';
    const bestCode =
      typeof req.body?.best_code === 'string' && req.body.best_code.trim()
        ? req.body.best_code.slice(0, 12000)
        : existing?.best_code || '';
    const attemptsCount = (existing?.attempts_count || 0) + (req.body?.increment_attempt ? 1 : 0);
    const hintsUsed = Math.max(
      existing?.hints_used || 0,
      Number.parseInt(String(req.body?.hints_used ?? existing?.hints_used ?? 0), 10) || 0,
    );

    const errorType = sanitizeText(req.body?.error_type || '', 48);
    let consecutiveErrorType = existing?.consecutive_error_type || '';
    let consecutiveErrorCount = existing?.consecutive_error_count || 0;

    if (req.body?.clear_error) {
      consecutiveErrorType = '';
      consecutiveErrorCount = 0;
    } else if (errorType) {
      if (errorType === consecutiveErrorType) {
        consecutiveErrorCount += 1;
      } else {
        consecutiveErrorType = errorType;
        consecutiveErrorCount = 1;
      }
      if (consecutiveErrorCount === 4) {
        db.prepare("INSERT INTO pedagogical_events (event_type, unit_code, detail) VALUES ('repeated_error', ?, ?)").run(
          lesson.unit_code || String(lesson.id),
          errorType,
        );
      }
    }

    db.prepare(
      `INSERT INTO lesson_step_progress (
         user_id, lesson_id, predict_done, predict_choice, run_done, investigate_done,
         modify_done, parsons_done, make_done, selected_make_option, best_code,
         attempts_count, hints_used, consecutive_error_type, consecutive_error_count, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
       ON CONFLICT(user_id, lesson_id) DO UPDATE SET
         predict_done = excluded.predict_done,
         predict_choice = excluded.predict_choice,
         run_done = excluded.run_done,
         investigate_done = excluded.investigate_done,
         modify_done = excluded.modify_done,
         parsons_done = excluded.parsons_done,
         make_done = excluded.make_done,
         selected_make_option = excluded.selected_make_option,
         best_code = excluded.best_code,
         attempts_count = excluded.attempts_count,
         hints_used = excluded.hints_used,
         consecutive_error_type = excluded.consecutive_error_type,
         consecutive_error_count = excluded.consecutive_error_count,
         updated_at = datetime('now')`,
    ).run(
      req.user.id,
      lessonId,
      predictDone,
      predictChoice,
      runDone,
      investigateDone,
      modifyDone,
      parsonsDone,
      makeDone,
      selectedMakeOption,
      bestCode,
      attemptsCount,
      hintsUsed,
      consecutiveErrorType,
      consecutiveErrorCount,
    );

    touchLearnerSession(req.user.id);
    const updated = db
      .prepare('SELECT * FROM lesson_step_progress WHERE user_id = ? AND lesson_id = ?')
      .get(req.user.id, lessonId);

    return res.json({ ok: true, step_progress: updated });
  });

  // Conclui unidade (com regra estrita por evidência para aulas interativas PRIMM)
  router.post('/:lessonId', requireAuth, (req, res) => {
    const lessonId = Number.parseInt(req.params.lessonId, 10);
    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }

    const lesson = db
      .prepare(
        `SELECT l.id, l.course_id, l.title, l.lesson_type, l.unit_code, l.payload_json,
                l.is_published, c.is_published AS course_published, c.instructor_id
         FROM lessons l
         INNER JOIN courses c ON c.id = l.course_id
         WHERE l.id = ?`,
      )
      .get(lessonId);
    if (!lesson) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }

    const canAccessHidden =
      req.user.role === 'admin' || (req.user.role === 'instructor' && lesson.instructor_id === req.user.id);
    if ((!lesson.is_published || !lesson.course_published) && !canAccessHidden) {
      return res.status(403).json({ error: 'Esta aula pertence a um curso não publicado.' });
    }

    const payload = parseUnitPayload(lesson.payload_json);

    if (lesson.lesson_type === 'interactive_primm') {
      const savedStep = db
        .prepare('SELECT * FROM lesson_step_progress WHERE user_id = ? AND lesson_id = ?')
        .get(req.user.id, lessonId);
      const ev = req.body?.evidence || {};
      const predictOk = Boolean(savedStep?.predict_done || ev.predict_done);
      const practiceOk = Boolean(savedStep?.modify_done || savedStep?.parsons_done || ev.modify_done || ev.parsons_done);
      const makeOk = Boolean(savedStep?.make_done || ev.make_done);

      const missing = [];
      if (!predictOk) missing.push('predict');
      if (!practiceOk) missing.push('modify_or_parsons');
      if (!makeOk) missing.push('make');

      if (missing.length > 0) {
        return res.status(422).json({
          error:
            'Conclua as evidências práticas antes de finalizar a unidade: registre sua previsão PRIMM, complete Modificar ou Parsons e passe nos testes do Desafio Make.',
          missing_evidence: missing,
        });
      }
    }

    const rewardPoints =
      lesson.lesson_type === 'interactive_primm' ? payload?.mastery_points || 30 : config.xpPerLesson;

    const completeTx = db.transaction(() => {
      const insert = db
        .prepare('INSERT OR IGNORE INTO user_progress (user_id, lesson_id) VALUES (?, ?)')
        .run(req.user.id, lessonId);

      const newlyCompleted = insert.changes > 0;
      if (newlyCompleted) {
        db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(rewardPoints, req.user.id);
        if (lesson.lesson_type === 'interactive_primm') {
          creditCompetencies(req.user.id, payload?.competencies, rewardPoints);
          db.prepare(
            `UPDATE lesson_step_progress SET completed_at = datetime('now'), updated_at = datetime('now')
             WHERE user_id = ? AND lesson_id = ?`,
          ).run(req.user.id, lessonId);
        }
      }
      touchLearnerSession(req.user.id);

      const updatedUser = db.prepare('SELECT id, name, email, role, xp FROM users WHERE id = ?').get(req.user.id);
      const totalLessons = db
        .prepare('SELECT COUNT(*) AS total FROM lessons WHERE course_id = ? AND is_published = 1')
        .get(lesson.course_id).total;
      const completedLessons = db
        .prepare(
          `SELECT COUNT(*) AS total
           FROM user_progress up
           INNER JOIN lessons l ON l.id = up.lesson_id
           WHERE up.user_id = ? AND l.course_id = ? AND l.is_published = 1`,
        )
        .get(req.user.id, lesson.course_id).total;

      return {
        newlyCompleted,
        xpEarned: newlyCompleted ? rewardPoints : 0,
        userXp: updatedUser.xp,
        courseProgress: {
          course_id: lesson.course_id,
          completed_lessons: completedLessons,
          total_lessons: totalLessons,
          percent: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
        },
      };
    });

    const result = completeTx();
    return res.json({
      ok: true,
      already_completed: !result.newlyCompleted,
      xp_earned: result.xpEarned,
      mastery_earned: result.xpEarned,
      total_xp: result.userXp,
      course_progress: result.courseProgress,
    });
  });

  return router;
}
