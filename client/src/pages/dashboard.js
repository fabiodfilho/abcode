import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import { initMotion, prefersReducedMotion, revealWithin, setButtonLoading } from '../features/motion.js';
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

  async function loadDashboard() {
    showOnly(skeletonEl);
    try {
      const data = await api.progress.get();

      document.getElementById('dash-greeting').textContent = `Olá, ${data.user.name}!`;
      document.getElementById('kpi-xp').textContent = `${data.summary.xp} XP`;
      document.getElementById('kpi-lessons').textContent = String(data.summary.completed_lessons);
      document.getElementById('kpi-started').textContent = String(data.summary.courses_started);
      document.getElementById('kpi-completed').textContent = String(data.summary.courses_completed);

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

      if (data.continue_course) {
        const cont = data.continue_course;
        const card = document.getElementById('continue-card');
        card.hidden = false;
        card.classList.remove('hidden');
        document.getElementById('continue-mesh').className =
          `${safeThemeClass(cont.theme_color)} flex flex-col justify-between gap-6 rounded-[18px] p-7 text-white sm:flex-row sm:items-center`;
        document.getElementById('continue-title').textContent = cont.title;
        document.getElementById('continue-subtitle').textContent = cont.next_lesson_title
          ? `Próxima aula: ${cont.next_lesson_title} (${cont.percent}% concluído)`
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
        meta.textContent = `${course.completed_lessons} de ${course.total_lessons} aulas concluídas`;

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
