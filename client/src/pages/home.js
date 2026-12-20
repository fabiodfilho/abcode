import { initAccessibility } from '../features/accessibility.js';
import { initDotMatrixHands } from '../features/dot-matrix-hands.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import { api } from '../services/api.js';

const ALLOWED_THEMES = new Set([
  'mesh-java',
  'mesh-htmlecss',
  'mesh-sql',
  'mesh-python',
  'mesh-javascript',
  'mesh-ruby',
]);

async function syncHomeCoursesFromApi() {
  const section = document.getElementById('table-cursos');
  const grid = section?.querySelector('.grid');
  const badge = section?.querySelector('.bg-aura-yellow');
  if (!grid) {
    return;
  }

  try {
    const { courses } = await api.courses.list();
    if (!Array.isArray(courses)) {
      return;
    }

    if (badge) {
      badge.textContent = `${courses.length} ${courses.length === 1 ? 'formação aberta' : 'formações abertas'}`;
    }

    grid.textContent = '';

    for (const course of courses) {
      const theme = ALLOWED_THEMES.has(course.theme_color) ? course.theme_color : 'mesh-python';
      const card = document.createElement('a');
      card.href = `/aula?curso=${encodeURIComponent(course.slug)}`;
      card.className = 'editorial-card group flex flex-col overflow-hidden p-3 hover:-translate-y-1';

      const cover = document.createElement('div');
      cover.className = `${theme} relative flex h-44 flex-col justify-between rounded-[16px] p-5 text-white`;

      const topRow = document.createElement('div');
      topRow.className = 'flex items-center justify-between';

      const levelPill = document.createElement('span');
      levelPill.className =
        'rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase backdrop-blur-md';
      levelPill.textContent = course.level;

      const countPill = document.createElement('span');
      countPill.className = 'rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md';
      countPill.textContent = `${course.lessons_count ?? 0} ${(course.lessons_count ?? 0) === 1 ? 'aula' : 'aulas'}`;

      topRow.append(levelPill, countPill);

      const headerInfo = document.createElement('div');
      const h3 = document.createElement('h3');
      h3.className = 'text-[26px] leading-tight font-semibold tracking-[-0.025em] drop-shadow-xs';
      h3.textContent = course.title;

      const sub = document.createElement('p');
      sub.className = 'text-[12.5px] text-white/90';
      sub.textContent = course.instructor_name ? `Prof. ${course.instructor_name}` : 'Trilha ABCode';

      headerInfo.append(h3, sub);
      cover.append(topRow, headerInfo);

      const body = document.createElement('div');
      body.className = 'flex flex-1 flex-col justify-between px-3 pt-4 pb-2';

      const desc = document.createElement('p');
      desc.className = 'text-[14px] leading-[1.55] text-sub contrast:text-hc-sub';
      desc.textContent = course.description;

      const cta = document.createElement('span');
      cta.className =
        'mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink transition-transform duration-200 group-hover:translate-x-1 contrast:text-hc-ink';
      cta.textContent = 'Explorar trilha →';

      body.append(desc, cta);
      card.append(cover, body);
      grid.append(card);
    }
  } catch {
    // Mantém o HTML estático como fallback caso a API não esteja ativa
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initDotMatrixHands();
  syncHomeCoursesFromApi();
});
