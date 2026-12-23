// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { createDatabase } from '../../server/database/connection.js';
import { importPythonTrack, loadPythonTrackContent, validateUnitSchema } from '../../server/database/import-python-track.js';
import { seedDatabase } from '../../server/database/seed.js';

let db;
let server;
let baseUrl;

async function req(path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

beforeAll(async () => {
  db = createDatabase(':memory:');
  seedDatabase(db);
  const app = createApp(db, { staticDir: '', enableRateLimit: false });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('Currículo Declarativo Python (M0–M7), 8 Semanas de Storytelling e Quizzes', () => {
  it('valida as 28 unidades completas (M0–M7), 8 semanas com storytelling e 40 questões avaliativas', () => {
    const content = loadPythonTrackContent();
    const publishedUnits = content.units.filter((u) => u.phase === 1 && u.is_published !== false);
    expect(publishedUnits).toHaveLength(28);
    expect(content.glossary.length).toBeGreaterThanOrEqual(25);
    expect(content.moduleValidations).toHaveLength(4);
    expect(content.weeks).toHaveLength(8);

    for (const u of publishedUnits) {
      expect(validateUnitSchema(u, u.unit_code).ok).toBe(true);
    }

    let totalQuizQuestions = 0;
    const allWeekUnitCodes = [];
    for (const week of content.weeks) {
      expect(week.storytelling?.scenes?.length).toBeGreaterThanOrEqual(3);
      expect(week.quiz?.questions).toHaveLength(5);
      allWeekUnitCodes.push(...(week.unit_codes || []));
      for (const q of week.quiz.questions) {
        totalQuizQuestions += 1;
        expect(q.options).toHaveLength(4);
        const correctOpts = q.options.filter((o) => o.correct === true);
        expect(correctOpts).toHaveLength(1);
        for (const opt of q.options) {
          expect(typeof opt.explanation).toBe('string');
          expect(opt.explanation.length).toBeGreaterThan(10);
        }
      }
    }
    expect(totalQuizQuestions).toBe(40);
    expect(allWeekUnitCodes).toHaveLength(28);

    // Unidade-modelo obrigatória U2.3 (Seção 7 do documento pedagógico)
    const u23 = publishedUnits.find((u) => u.unit_code === 'U2.3');
    expect(u23).toBeTruthy();
    expect(u23.estimated_minutes).toBe(30);
    expect(u23.mastery_points).toBe(30);
    expect(u23.spaced_warmup[0].prompt).toContain('int(input');
    expect(u23.worked_example.trace_table.rows).toHaveLength(4);
    expect(u23.primm.modify.tests).toHaveLength(4);
    expect(u23.primm.modify.tests.some((t) => t.expected === 'Gratuito (60+)')).toBe(true);
    expect(
      u23.parsons.blocks.some(
        (b) => b.distractor && b.code.includes('else velocidade >= 50:') && b.feedback.includes('Dica de sintaxe'),
      ),
    ).toBe(true);
    expect(u23.make_challenge.options).toHaveLength(3);
    expect(u23.make_challenge.options[0].tests.filter((t) => t.visible !== false)).toHaveLength(4);
    expect(u23.make_challenge.hints).toHaveLength(3);

    // Unidade U0.1 com nota Deslauriers + sondagem diagnóstica sem nota
    const u01 = publishedUnits.find((u) => u.unit_code === 'U0.1');
    expect(u01.active_learning_note).toContain('Deslauriers');
    expect(u01.diagnostic_onboarding.keyboard_microtasks).toHaveLength(3);
  });

  it('re-importar a trilha é idempotente e preserva progresso existente', () => {
    const first = importPythonTrack(db);
    const second = importPythonTrack(db);
    expect(first.importedUnits).toBe(28);
    expect(second.importedUnits).toBe(28);
    expect(second.importedTerms).toBeGreaterThanOrEqual(25);
  });
});

describe('Evidência Obrigatória, Acesso Guest M0/U1.1, Migração e Métricas Admin', () => {
  it('libera M0 e U1.1 para visitante e bloqueia conclusão vazia (422) até cumprir evidências', async () => {
    const guestCourse = await req('/api/courses/python');
    expect(guestCourse.status).toBe(200);
    expect(guestCourse.data.guest_mode).toBe(true);
    expect(guestCourse.data.weeks).toHaveLength(8);
    expect(guestCourse.data.lessons).toHaveLength(28);

    const openCodes = guestCourse.data.lessons.filter((l) => !l.locked_for_guest).map((l) => l.unit_code);
    expect(openCodes).toEqual(['U0.1', 'U0.2', 'U1.1']);

    // Evento anônimo D0
    const d0 = await req('/api/learning/d0-event', {
      method: 'POST',
      body: { event_type: 'd0_guest_run', unit_code: 'U0.2' },
    });
    expect(d0.status).toBe(201);

    // Cadastro de novo aluno
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Lucas Prática', email: 'lucas.pratica@abcode.com.br', password: 'Password@123' },
    });
    expect(reg.status).toBe(201);
    const token = reg.data.token;

    // Migração segura do progresso local de visitante (só aceita unidades allow_guest = 1)
    const migrate = await req('/api/progress/migrate-guest', {
      method: 'POST',
      token,
      body: {
        entries: [
          {
            unit_code: 'U1.1',
            predict_done: 1,
            parsons_done: 1,
            make_done: 1,
            selected_make_option: 'cracha',
            best_code: 'def gerar_cracha(nome, linguagem):\n    return f"Olá, {nome}! Bem-vindo ao curso de {linguagem}."',
          },
          {
            // Unidade que NÃO é guest — deve ser ignorada silenciosamente
            unit_code: 'U2.3',
            predict_done: 1,
            parsons_done: 1,
            make_done: 1,
          },
        ],
      },
    });
    expect(migrate.status).toBe(200);
    expect(migrate.data.migrated_count).toBe(1);

    // Busca U2.3 autenticada
    const py = await req('/api/courses/python', { token });
    const u23 = py.data.lessons.find((l) => l.unit_code === 'U2.3');
    expect(u23).toBeTruthy();

    // Tentar concluir U2.3 por clique passivo sem evidências retorna 422
    const blocked = await req(`/api/progress/${u23.id}`, { method: 'POST', token });
    expect(blocked.status).toBe(422);
    expect(blocked.data.missing_evidence).toEqual(['predict', 'modify_or_parsons', 'make']);

    // Salva evidências reais nas etapas + 4 erros consecutivos para testar alerta pedagógico
    for (let i = 0; i < 4; i += 1) {
      await req(`/api/progress/${u23.id}/step`, {
        method: 'POST',
        token,
        body: { error_type: 'IndentationError', increment_attempt: true },
      });
    }

    const stepSave = await req(`/api/progress/${u23.id}/step`, {
      method: 'POST',
      token,
      body: {
        predict_done: true,
        predict_choice: 'a',
        parsons_done: true,
        make_done: true,
        selected_make_option: 'wcag_contraste',
        best_code: 'def classificar_contraste(razao):\n    return "AAA"',
        clear_error: true,
      },
    });
    expect(stepSave.status).toBe(200);

    // Agora a conclusão por evidência passa (200) e credita +30 Maestria
    const completed = await req(`/api/progress/${u23.id}`, { method: 'POST', token });
    expect(completed.status).toBe(200);
    expect(completed.data.mastery_earned).toBe(30);

    // Atualiza meta semanal + envia micro-pulso + relato de barreira
    expect((await req('/api/progress/goal', { method: 'PUT', token, body: { weekly_sessions_target: 4 } })).status).toBe(
      200,
    );
    expect(
      (
        await req('/api/learning/pulse', {
          method: 'POST',
          token,
          body: { lesson_id: u23.id, clarity_rating: 5, challenge_level: 'na_medida' },
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await req('/api/learning/accessibility-report', {
          method: 'POST',
          body: { page_path: '/aula?curso=python', unit_code: 'U2.3', description: 'Teste de relato acessível no rodapé' },
        })
      ).status,
    ).toBe(201);

    // Storytelling e Quiz Avaliativo da Semana 1 (sem penalidade ao refazer)
    const storyMark = await req('/api/learning/week-story', {
      method: 'POST',
      token,
      body: { course_slug: 'python', week_number: 1 },
    });
    expect(storyMark.status).toBe(200);
    expect(storyMark.data.ok).toBe(true);
    expect(storyMark.data.week_number).toBe(1);

    const week1 = py.data.weeks.find((w) => w.week_number === 1);
    const wrongAnswers = {};
    const perfectAnswers = {};
    for (const q of week1.quiz.questions) {
      const rightOpt = q.options.find((o) => o.correct);
      const wrongOpt = q.options.find((o) => !o.correct);
      wrongAnswers[q.id] = wrongOpt.id;
      perfectAnswers[q.id] = rightOpt.id;
    }

    const failedQuiz = await req('/api/learning/week-quiz', {
      method: 'POST',
      token,
      body: { course_slug: 'python', week_number: 1, answers: wrongAnswers },
    });
    expect(failedQuiz.status).toBe(200);
    expect(failedQuiz.data.attempt.passed).toBe(false);
    expect(failedQuiz.data.mastery_earned).toBe(0);

    const passedQuiz = await req('/api/learning/week-quiz', {
      method: 'POST',
      token,
      body: { course_slug: 'python', week_number: 1, answers: perfectAnswers },
    });
    expect(passedQuiz.status).toBe(200);
    expect(passedQuiz.data.attempt.passed).toBe(true);
    expect(passedQuiz.data.attempt.stars).toBe(3);
    expect(passedQuiz.data.mastery_earned).toBe(week1.quiz.mastery_points || 40);

    // Refazer com nota menor preserva a melhor pontuação (100% / 3 estrelas) sem duplicar Maestria
    const retakeLower = await req('/api/learning/week-quiz', {
      method: 'POST',
      token,
      body: { course_slug: 'python', week_number: 1, answers: wrongAnswers },
    });
    expect(retakeLower.status).toBe(200);
    expect(retakeLower.data.mastery_earned).toBe(0);
    expect(retakeLower.data.best.percent).toBe(100);
    expect(retakeLower.data.best.stars).toBe(3);

    const pyAfterQuiz = await req('/api/courses/python', { token });
    const week1After = pyAfterQuiz.data.weeks.find((w) => w.week_number === 1);
    expect(week1After.story_read).toBe(true);
    expect(week1After.quiz_result.percent).toBe(100);
    expect(week1After.quiz_result.stars).toBe(3);

    // Dashboard retorna Mapa de 6 Competências, Meta Semanal e Portfólio Vivo
    const dash = await req('/api/progress', { token });
    expect(dash.status).toBe(200);
    expect(dash.data.competency_map).toHaveLength(6);
    expect(dash.data.learner_goal.weekly_sessions_target).toBe(4);
    expect(dash.data.portfolio_items.length).toBeGreaterThanOrEqual(2);

    // Admin enxerga funil com 3 denominadores, D0, erros repetidos >= 4, pulso e relatos
    const adminLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@abcode.com.br', password: 'Admin@123' },
    });
    const metrics = await req('/api/learning/admin/metrics', { token: adminLogin.data.token });
    expect(metrics.status).toBe(200);
    expect(metrics.data.funnel.registered).toBeGreaterThanOrEqual(1);
    expect(metrics.data.funnel.active).toBeGreaterThanOrEqual(1);
    expect(metrics.data.d0_guest_runs).toBeGreaterThanOrEqual(1);
    expect(metrics.data.week2_retention).toBeDefined();
    expect(metrics.data.repeated_errors.some((e) => e.error_type === 'IndentationError')).toBe(true);
    expect(metrics.data.pulse_by_unit.some((p) => p.unit_code === 'U2.3')).toBe(true);
    expect(metrics.data.accessibility_reports.length).toBeGreaterThanOrEqual(1);
  });
});
