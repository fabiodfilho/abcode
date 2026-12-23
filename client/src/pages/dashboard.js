import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { migrateGuestProgressIfPresent } from '../features/guest-progress.js';
import { initHeaderAuth } from '../features/header-auth.js';
import {
  initMotion,
  prefersReducedMotion,
  revealWithin,
  setButtonLoading,
  showFloatingToast,
} from '../features/motion.js';
import { api } from '../services/api.js';

const ALLOWED_THEMES = new Set([
  'mesh-java',
  'mesh-htmlecss',
  'mesh-sql',
  'mesh-python',
  'mesh-javascript',
  'mesh-ruby',
]);

function safeThemeClass(theme) {
  return ALLOWED_THEMES.has(theme) ? theme : 'mesh-python';
}

document.addEventListener('DOMContentLoaded', async () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initMotion();

  const skeletonEl = document.getElementById('dashboard-skeleton');
  const guestEl = document.getElementById('dashboard-guest');
  const errorEl = document.getElementById('dashboard-error');
  const errorMsgEl = document.getElementById('dashboard-error-msg');
  const contentEl = document.getElementById('dashboard-content');
  const retryBtn = document.getElementById('btn-retry-dashboard');

  const returnBanner = document.getElementById('return-without-guilt-banner');
  const returnMsg = document.getElementById('return-without-guilt-msg');
  const returnCta = document.getElementById('return-without-guilt-cta');

  const weeklyGoalSelect = document.getElementById('weekly-goal-select');
  const saveGoalBtn = document.getElementById('btn-save-goal');
  const weeklyGoalStatus = document.getElementById('weekly-goal-status');
  const weeklyGoalBar = document.getElementById('weekly-goal-bar');
  const competencyTableBody = document.getElementById('competency-table-body');
  const portfolioList = document.getElementById('portfolio-list');
  const exportBadgeBtn = document.getElementById('btn-export-verifiable-badge');
  let latestDashboardData = null;

  function showOnly(target) {
    [skeletonEl, guestEl, errorEl, contentEl].forEach((el) => {
      if (!el) return;
      const isTarget = el === target;
      el.hidden = !isTarget;
      el.classList.toggle('hidden', !isTarget);
    });
    if (target === contentEl) {
      contentEl.classList.add('flex');
    } else {
      contentEl?.classList.remove('flex');
    }
    if (target === skeletonEl) {
      skeletonEl.classList.add('flex');
    } else {
      skeletonEl?.classList.remove('flex');
    }
  }

  function renderWeeklyGoalUI(goal) {
    const target = goal?.weekly_sessions_target ?? 3;
    const done = goal?.weekly_sessions_done ?? 0;
    const pct = Math.min(100, Math.round((done / Math.max(1, target)) * 100));
    if (weeklyGoalSelect) {
      weeklyGoalSelect.value = String(target);
    }
    if (weeklyGoalStatus) {
      weeklyGoalStatus.textContent = `${done} de ${target} ${target === 1 ? 'sessão concluída' : 'sessões concluídas'} nos últimos 7 dias (${pct}%)`;
    }
    if (weeklyGoalBar) {
      weeklyGoalBar.style.width = `${pct}%`;
    }
  }

  function renderCompetencyMap(competencies = []) {
    if (!competencyTableBody) return;
    competencyTableBody.textContent = '';

    for (const comp of competencies) {
      const tr = document.createElement('tr');
      tr.className = 'border-b border-line/75 last:border-b-0 contrast:border-hc-line';

      const tdName = document.createElement('td');
      tdName.className = 'px-4 py-3.5 align-top';
      const title = document.createElement('p');
      title.className = 'font-semibold text-ink contrast:text-hc-ink';
      title.textContent = comp.label;
      const desc = document.createElement('p');
      desc.className = 'mt-0.5 text-[12px] text-sub contrast:text-hc-sub';
      desc.textContent = comp.description;
      tdName.append(title, desc);

      const tdTier = document.createElement('td');
      tdTier.className = 'px-4 py-3.5 align-top';
      const tierBadge = document.createElement('span');
      tierBadge.className =
        'inline-flex rounded-full bg-aura-lilac/85 px-2.5 py-0.5 text-[11.5px] font-semibold text-ink';
      tierBadge.textContent = comp.tier;
      tdTier.append(tierBadge);

      const tdProgress = document.createElement('td');
      tdProgress.className = 'min-w-[180px] px-4 py-3.5 align-top';
      const ptsLabel = document.createElement('p');
      ptsLabel.className = 'text-[12px] font-medium text-ink contrast:text-hc-ink';
      ptsLabel.textContent = `${comp.points} pts · ${comp.percent}% no patamar`;
      const track = document.createElement('div');
      track.className = 'mt-1.5 h-2 w-full overflow-hidden rounded-full bg-line contrast:bg-hc-line';
      const fill = document.createElement('div');
      fill.className = 'ab-progress-bar h-full rounded-full bg-ink contrast:bg-hc-ink';
      fill.style.width = `${comp.percent}%`;
      track.append(fill);
      tdProgress.append(ptsLabel, track);

      const tdEv = document.createElement('td');
      tdEv.className = 'px-4 py-3.5 align-top text-[13px] font-medium text-ink contrast:text-hc-ink';
      tdEv.textContent = `${comp.evidences_count} ${comp.evidences_count === 1 ? 'evidência' : 'evidências'}`;

      tr.append(tdName, tdTier, tdProgress, tdEv);
      competencyTableBody.append(tr);
    }
  }

  function renderPortfolio(items = []) {
    if (!portfolioList) return;
    portfolioList.textContent = '';

    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className =
        'rounded-2xl border border-dashed border-line bg-canvas p-5 text-[13.5px] text-sub contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-sub';
      empty.textContent =
        'Ainda não há soluções salvas no seu Portfólio Vivo. Conclua seu primeiro Desafio Make na trilha de Python para vê-lo aqui!';
      portfolioList.append(empty);
      return;
    }

    for (const item of items) {
      const details = document.createElement('details');
      details.className =
        'rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';

      const summary = document.createElement('summary');
      summary.className =
        'flex cursor-pointer flex-wrap items-center justify-between gap-2 text-[14px] font-semibold text-ink contrast:text-hc-ink';
      summary.textContent = `${item.unit_code || 'Projeto'} · ${item.lesson_title}${item.selected_make_option ? ` (${item.selected_make_option})` : ''}`;

      const body = document.createElement('div');
      body.className = 'mt-3 border-t border-line pt-3 contrast:border-hc-line';

      const topRow = document.createElement('div');
      topRow.className = 'mb-2 flex items-center justify-between gap-2';
      const meta = document.createElement('span');
      meta.className = 'text-[12px] text-sub contrast:text-hc-sub';
      meta.textContent = `Trilha: ${item.course_title}`;

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className =
        'btn-tactile min-h-[34px] cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      copyBtn.textContent = 'Copiar código';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(item.best_code || '');
          copyBtn.textContent = 'Copiado ✓';
          window.setTimeout(() => {
            copyBtn.textContent = 'Copiar código';
          }, 1600);
        } catch {
          showFloatingToast('Não foi possível copiar o código.', { type: 'error' });
        }
      });

      topRow.append(meta, copyBtn);

      const pre = document.createElement('pre');
      pre.setAttribute('lang', 'en');
      pre.className = 'overflow-x-auto rounded-xl bg-[#111111] p-4 font-mono text-[12.5px] leading-[1.55] text-[#f7f6f2]';
      pre.textContent = item.best_code;

      body.append(topRow, pre);
      details.append(summary, body);
      portfolioList.append(details);
    }
  }

  let latestGoalState = null;

  async function loadDashboard() {
    showOnly(skeletonEl);
    try {
      await migrateGuestProgressIfPresent();
      const data = await api.progress.get();
      latestDashboardData = data;

      document.getElementById('dash-greeting').textContent = `Olá, ${data.user.name}!`;
      document.getElementById('kpi-xp').textContent = `${data.summary.mastery_points ?? data.summary.xp} pts`;
      document.getElementById('kpi-lessons').textContent = String(data.summary.completed_lessons);
      document.getElementById('kpi-started').textContent = String(data.summary.courses_started);
      document.getElementById('kpi-completed').textContent = String(
        (data.portfolio_items?.length || 0) + (data.module_validations?.length || 0),
      );

      if (data.user.role === 'admin' || data.user.role === 'instructor') {
        const adminLink = document.getElementById('dash-admin-link');
        const adminLabel = document.getElementById('dash-admin-label');
        if (adminLabel) {
          adminLabel.textContent = data.user.role === 'admin' ? 'Abrir Painel Admin' : 'Abrir Painel do Professor';
        }
        adminLink.hidden = false;
        adminLink.classList.remove('hidden');
        adminLink.classList.add('inline-flex');
      }

      // Banner "Voltar sem Culpa" após 7+ dias de pausa
      latestGoalState = data.learner_goal || null;
      renderWeeklyGoalUI(latestGoalState);

      if (returnBanner && data.learner_goal?.show_return_without_guilt) {
        returnBanner.hidden = false;
        returnBanner.classList.remove('hidden');
        returnBanner.classList.add('flex');
        if (returnMsg) {
          returnMsg.textContent = `Passaram-se ${data.learner_goal.days_since_last_session} dias desde sua última sessão — e está tudo bem! Nenhuma conquista foi perdida. Retome no seu ritmo com uma unidade curta.`;
        }
        if (returnCta && data.continue_course) {
          returnCta.href = data.continue_course.next_lesson_id
            ? `/aula?curso=${encodeURIComponent(data.continue_course.slug)}&aula=${data.continue_course.next_lesson_id}`
            : `/aula?curso=${encodeURIComponent(data.continue_course.slug)}`;
        }
      }

      renderCompetencyMap(data.competency_map || []);
      renderPortfolio(data.portfolio_items || []);

      if (data.continue_course) {
        const cont = data.continue_course;
        const card = document.getElementById('continue-card');
        card.hidden = false;
        card.classList.remove('hidden');
        document.getElementById('continue-mesh').className =
          `${safeThemeClass(cont.theme_color)} flex h-full flex-col justify-between gap-6 rounded-[18px] p-7 text-white sm:flex-row sm:items-center`;
        document.getElementById('continue-title').textContent = cont.title;
        document.getElementById('continue-subtitle').textContent = cont.next_lesson_title
          ? `Próxima unidade: ${cont.next_lesson_title} (${cont.percent}% concluído)`
          : `${cont.percent}% concluído`;
        document.getElementById('continue-link').href = cont.next_lesson_id
          ? `/aula?curso=${encodeURIComponent(cont.slug)}&aula=${cont.next_lesson_id}`
          : `/aula?curso=${encodeURIComponent(cont.slug)}`;
      }

      const grid = document.getElementById('dash-courses-grid');
      grid.textContent = '';

      const reduced = prefersReducedMotion();
      const pendingBars = [];

      data.courses.forEach((course, idx) => {
        const card = document.createElement('a');
        card.href = course.next_lesson_id
          ? `/aula?curso=${encodeURIComponent(course.slug)}&aula=${course.next_lesson_id}`
          : `/aula?curso=${encodeURIComponent(course.slug)}`;
        card.setAttribute('data-reveal', '');
        card.setAttribute('data-reveal-index', String(idx));
        card.className = 'editorial-card editorial-card-lift group flex flex-col overflow-hidden p-3';

        const cover = document.createElement('div');
        cover.className = 'mesh-cover-wrap flex h-32 flex-col justify-between rounded-[15px] p-4 text-white';

        const coverBg = document.createElement('div');
        coverBg.className = `mesh-cover-bg ${safeThemeClass(course.theme_color)}`;
        coverBg.setAttribute('aria-hidden', 'true');

        const topRow = document.createElement('div');
        topRow.className = 'mesh-cover-content flex items-center justify-between text-[11px] font-semibold';
        const levelPill = document.createElement('span');
        levelPill.className = 'rounded-full bg-white/25 px-2.5 py-0.5 uppercase backdrop-blur-md';
        levelPill.textContent = course.level;
        const pctPill = document.createElement('span');
        pctPill.className = 'rounded-full bg-black/25 px-2.5 py-0.5 backdrop-blur-md';
        pctPill.textContent = `${course.percent}%`;
        topRow.append(levelPill, pctPill);

        const title = document.createElement('h3');
        title.className = 'mesh-cover-content text-[22px] font-semibold tracking-[-0.02em]';
        title.textContent = course.title;

        cover.append(coverBg, topRow, title);

        const body = document.createElement('div');
        body.className = 'px-2.5 pt-4 pb-2';

        const meta = document.createElement('div');
        meta.className = 'flex items-center justify-between text-[12.5px] text-sub contrast:text-hc-sub';
        meta.textContent = `${course.completed_lessons} de ${course.total_lessons} unidades concluídas`;

        const barTrack = document.createElement('div');
        barTrack.className = 'mt-2.5 h-2 w-full overflow-hidden rounded-full bg-line contrast:bg-hc-line';
        const barFill = document.createElement('div');
        barFill.className = 'ab-progress-bar h-full rounded-full bg-linear-to-r from-[#22c55e] via-[#84cc16] to-[#38bdf8]';
        barFill.style.width = reduced ? `${course.percent}%` : '0%';
        pendingBars.push({ el: barFill, target: `${course.percent}%` });
        barTrack.append(barFill);

        const cta = document.createElement('span');
        cta.className =
          'mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-ink contrast:text-hc-ink';
        cta.append(document.createTextNode(course.completed_lessons > 0 ? 'Continuar trilha ' : 'Iniciar trilha '));
        const arrow = document.createElement('span');
        arrow.className = 'motion-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';
        cta.append(arrow);

        body.append(meta, barTrack, cta);
        card.append(cover, body);
        grid.append(card);
      });

      showOnly(contentEl);
      revealWithin(contentEl);

      if (!reduced && pendingBars.length > 0) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            pendingBars.forEach(({ el, target }) => {
              el.style.width = target;
            });
          });
        });
      }
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        showOnly(guestEl);
      } else {
        if (errorMsgEl) {
          errorMsgEl.textContent = err?.message || 'Erro interno ao carregar seu progresso.';
        }
        showOnly(errorEl);
      }
    }
  }

  exportBadgeBtn?.addEventListener('click', async () => {
    if (!latestDashboardData) {
      return;
    }
    const { user, summary, competency_map: comps = [], portfolio_items: items = [] } = latestDashboardData;
    const lines = [
      `# Selo Verificável de Competências — ABCode (Trilha Python)`,
      `**Estudante:** ${user.name}`,
      `**Pontos de Maestria verificados:** ${summary.mastery_points ?? summary.xp} pts (${summary.completed_lessons} unidades concluídas com evidência)`,
      '',
      '## Mapa das 6 Competências',
      ...comps.map((c) => `- **${c.label}**: ${c.tier} (${c.points} pts · ${c.evidences_count} evidência(s))`),
      '',
      '## Evidências no Portfólio Vivo',
      ...(items.length > 0
        ? items.map((p) => `- ${p.unit_code || 'Projeto'} · ${p.lesson_title} (${p.course_title})`)
        : ['- Em andamento']),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showFloatingToast('Selo Verificável copiado em Markdown para currículo/LinkedIn/GitHub!', { type: 'success' });
    } catch {
      showFloatingToast('Não foi possível copiar automaticamente.', { type: 'error' });
    }
  });

  saveGoalBtn?.addEventListener('click', async () => {
    const nextTarget = Number.parseInt(weeklyGoalSelect?.value || '3', 10);
    setButtonLoading(saveGoalBtn, true, 'Salvando...');
    try {
      await api.progress.updateGoal(nextTarget);
      if (latestGoalState) {
        latestGoalState.weekly_sessions_target = nextTarget;
        renderWeeklyGoalUI(latestGoalState);
      }
      showFloatingToast(`Meta semanal atualizada para ${nextTarget} sessões/semana!`, { type: 'success' });
    } catch (err) {
      showFloatingToast(err?.message || 'Erro ao salvar meta semanal.', { type: 'error' });
    } finally {
      setButtonLoading(saveGoalBtn, false);
    }
  });

  retryBtn?.addEventListener('click', async () => {
    setButtonLoading(retryBtn, true, 'Carregando...');
    try {
      await loadDashboard();
    } finally {
      setButtonLoading(retryBtn, false);
    }
  });
  await loadDashboard();
});
