import { initAccessibility } from '../features/accessibility.js';
import { initDotMatrixHands } from '../features/dot-matrix-hands.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import {
  formatInstructorLabel,
  highlightAccessibilityDock,
  initMotion,
  replayAnimation,
  revealWithin,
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

const UPCOMING_TRACKS = [
  {
    slug: 'java',
    title: 'Java',
    tag: 'Back-end',
    accent: 'border-t-[#f97316]',
    badgeBg: 'bg-aura-peach/90',
    summary: 'Orientação a objetos, APIs corporativas e Spring Framework.',
  },
  {
    slug: 'htmlecss',
    title: 'HTML & CSS',
    tag: 'Front-end',
    accent: 'border-t-[#ec4899]',
    badgeBg: 'bg-aura-rose/90',
    summary: 'Estrutura semântica, responsividade e interfaces acessíveis.',
  },
  {
    slug: 'sql',
    title: 'SQL',
    tag: 'Dados',
    accent: 'border-t-[#0284c7]',
    badgeBg: 'bg-aura-sky/90',
    summary: 'Modelagem relacional, consultas avançadas e desempenho.',
  },
  {
    slug: 'javascript',
    title: 'JavaScript',
    tag: 'Web moderna',
    accent: 'border-t-[#16a34a]',
    badgeBg: 'bg-aura-mint/90',
    summary: 'DOM, programação assíncrona e aplicações interativas.',
  },
  {
    slug: 'ruby',
    title: 'Ruby',
    tag: 'Expressivo',
    accent: 'border-t-[#e11d48]',
    badgeBg: 'bg-aura-rose/85',
    summary: 'Sintaxe produtiva orientada a objetos com Ruby on Rails.',
  },
  {
    slug: 'python',
    title: 'Python',
    tag: 'Versátil',
    accent: 'border-t-[#7c3aed]',
    badgeBg: 'bg-aura-lilac/90',
    summary: 'Lógica clara, automação e desenvolvimento web com Django.',
  },
];

const A11Y_DEMOS = Object.freeze({
  vlibras: {
    badge: 'VLibras ativo',
    badgeClass: 'bg-aura-lilac',
    text: 'O tradutor oficial VLibras traduz teoria, enunciados e transcrição da aula para Língua Brasileira de Sinais sem sobrepor o bloco de código.',
    dockAction: 'toggle-vlibras',
  },
  audio: {
    badge: 'Audiodescrição & Voz',
    badgeClass: 'bg-aura-sky',
    text: 'Cada trilha pode incluir audiodescrição dedicada em MP3 e leitura em voz alta em português (pt-BR) direto na barra lateral.',
    dockAction: 'read',
  },
  contrast: {
    badge: 'Alto Contraste AAA',
    badgeClass: 'bg-aura-yellow',
    text: 'Alterna instantaneamente toda a plataforma para fundo preto puro, texto branco 21:1 e anel de foco amarelo sem piscada branca entre páginas.',
    dockAction: 'toggle-contrast',
  },
  dyslexia: {
    badge: 'Fonte para Dislexia',
    badgeClass: 'bg-aura-mint',
    text: 'Ajusta espaçamento entre letras, palavras e altura de linha em toda a plataforma para tornar a leitura de teoria e enunciados mais confortável.',
    dockAction: 'toggle-dyslexia',
  },
  transcript: {
    badge: 'Transcrição completa',
    badgeClass: 'bg-aura-peach',
    text: 'Toda videoaula conta com transcrição textual expansível, pesquisável e compatível com leitores de tela e ampliação de fonte até 160%.',
    dockAction: 'increase-font',
  },
});

function buildStandardCourseCard(course, idx) {
  const theme = ALLOWED_THEMES.has(course.theme_color) ? course.theme_color : 'mesh-python';
  const card = document.createElement('a');
  card.href = `/aula?curso=${encodeURIComponent(course.slug)}`;
  card.setAttribute('data-reveal', '');
  card.setAttribute('data-reveal-index', String(idx));
  card.className = 'editorial-card editorial-card-lift group flex flex-col overflow-hidden p-3';

  const cover = document.createElement('div');
  cover.className = 'mesh-cover-wrap flex h-44 flex-col justify-between rounded-[16px] p-5 text-white';

  const coverBg = document.createElement('div');
  coverBg.className = `mesh-cover-bg ${theme}`;
  coverBg.setAttribute('aria-hidden', 'true');

  const topRow = document.createElement('div');
  topRow.className = 'mesh-cover-content flex items-center justify-between';

  const levelPill = document.createElement('span');
  levelPill.className =
    'rounded-full bg-white/25 px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase backdrop-blur-md';
  levelPill.textContent = course.level;

  const countPill = document.createElement('span');
  countPill.className = 'rounded-full bg-black/20 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-md';
  countPill.textContent = `${course.lessons_count ?? 0} ${(course.lessons_count ?? 0) === 1 ? 'aula' : 'aulas'}`;

  topRow.append(levelPill, countPill);

  const headerInfo = document.createElement('div');
  headerInfo.className = 'mesh-cover-content';
  const h3 = document.createElement('h3');
  h3.className = 'text-[26px] leading-tight font-semibold tracking-[-0.025em] drop-shadow-xs';
  h3.textContent = course.title;

  const sub = document.createElement('p');
  sub.className = 'text-[12.5px] text-white/90';
  sub.textContent = course.instructor_name ? formatInstructorLabel(course.instructor_name) : 'Trilha ABCode';

  headerInfo.append(h3, sub);
  cover.append(coverBg, topRow, headerInfo);

  const body = document.createElement('div');
  body.className = 'flex flex-1 flex-col justify-between px-3 pt-4 pb-2';

  const desc = document.createElement('p');
  desc.className = 'text-[14px] leading-[1.55] text-sub contrast:text-hc-sub';
  desc.textContent = course.description;

  const cta = document.createElement('span');
  cta.className = 'mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink contrast:text-hc-ink';
  cta.append(document.createTextNode('Explorar trilha '));
  const arrow = document.createElement('span');
  arrow.className = 'motion-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  cta.append(arrow);

  body.append(desc, cta);
  card.append(cover, body);
  return card;
}

function buildFeaturedCourseCard(course) {
  const theme = ALLOWED_THEMES.has(course.theme_color) ? course.theme_color : 'mesh-python';
  const card = document.createElement('a');
  card.href = `/aula?curso=${encodeURIComponent(course.slug)}`;
  card.setAttribute('data-reveal', '');
  card.className =
    'editorial-card editorial-card-lift group grid grid-cols-1 gap-5 overflow-hidden p-3.5 lg:col-span-3 lg:grid-cols-12';

  const cover = document.createElement('div');
  cover.className =
    'mesh-cover-wrap flex min-h-[220px] flex-col justify-between rounded-[18px] p-6 text-white lg:col-span-5';

  const coverBg = document.createElement('div');
  coverBg.className = `mesh-cover-bg ${theme}`;
  coverBg.setAttribute('aria-hidden', 'true');

  const topRow = document.createElement('div');
  topRow.className = 'mesh-cover-content flex flex-wrap items-center justify-between gap-2';

  const featuredPill = document.createElement('span');
  featuredPill.className =
    'rounded-full bg-white/25 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] uppercase backdrop-blur-md';
  featuredPill.textContent = `Trilha em destaque · ${course.level}`;

  const countPill = document.createElement('span');
  countPill.className = 'rounded-full bg-black/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md';
  countPill.textContent = `${course.lessons_count ?? 0} ${(course.lessons_count ?? 0) === 1 ? 'aula' : 'aulas'}`;

  topRow.append(featuredPill, countPill);

  const headerInfo = document.createElement('div');
  headerInfo.className = 'mesh-cover-content mt-6';
  const h3 = document.createElement('h3');
  h3.className = 'text-[34px] leading-tight font-semibold tracking-[-0.03em] drop-shadow-xs';
  h3.textContent = course.title;

  const sub = document.createElement('p');
  sub.className = 'mt-1 text-[13.5px] text-white/90';
  sub.textContent = course.instructor_name ? formatInstructorLabel(course.instructor_name) : 'Trilha ABCode';

  headerInfo.append(h3, sub);
  cover.append(coverBg, topRow, headerInfo);

  const body = document.createElement('div');
  body.className = 'flex flex-col justify-between px-3 py-3 lg:col-span-7 lg:px-5 lg:py-4';

  const textGroup = document.createElement('div');
  const eyebrow = document.createElement('span');
  eyebrow.className =
    'inline-flex rounded-full bg-aura-mint px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] text-[#14532d] uppercase';
  eyebrow.textContent = 'Matrículas abertas · 100% gratuito';

  const desc = document.createElement('p');
  desc.className = 'mt-3 text-[15.5px] leading-[1.65] text-sub contrast:text-hc-sub';
  desc.textContent = course.description;

  const features = document.createElement('div');
  features.className = 'mt-4 flex flex-wrap gap-2 text-[12px] font-medium text-ink-nav contrast:text-hc-sub';
  for (const label of ['VLibras integrado', 'Transcrição completa', '+50 XP por aula']) {
    const tag = document.createElement('span');
    tag.className =
      'rounded-full border border-line bg-canvas px-3 py-1 contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    tag.textContent = label;
    features.append(tag);
  }
  textGroup.append(eyebrow, desc, features);

  const ctaWrap = document.createElement('div');
  ctaWrap.className = 'mt-6 flex flex-wrap items-center gap-3';
  const ctaPill = document.createElement('span');
  ctaPill.className =
    'btn-pill-primary inline-flex items-center gap-1.5 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
  ctaPill.append(document.createTextNode('Começar trilha agora '));
  const arrow = document.createElement('span');
  arrow.className = 'motion-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  ctaPill.append(arrow);
  ctaWrap.append(ctaPill);

  body.append(textGroup, ctaWrap);
  card.append(cover, body);
  return card;
}

function renderUpcomingTracks(container, publishedSlugs) {
  if (!container) {
    return;
  }
  const upcoming = UPCOMING_TRACKS.filter((item) => !publishedSlugs.has(item.slug)).slice(0, 5);
  if (upcoming.length === 0) {
    container.hidden = true;
    container.classList.add('hidden');
    return;
  }

  container.textContent = '';
  container.hidden = false;
  container.classList.remove('hidden');

  const header = document.createElement('div');
  header.className = 'mb-4 flex flex-wrap items-center justify-between gap-2';

  const heading = document.createElement('h3');
  heading.className = 'text-[15px] font-semibold tracking-[-0.01em] text-ink contrast:text-hc-ink';
  heading.textContent = 'Próximas trilhas em preparação';

  const notifyLink = document.createElement('a');
  notifyLink.href = '/como-funciona#fale-conosco';
  notifyLink.className =
    'inline-flex items-center gap-1 text-[13px] font-medium text-sub transition-colors hover:text-ink contrast:text-hc-sub contrast:hover:text-hc-ink';
  notifyLink.append(document.createTextNode('Receber novidades '));
  const arrow = document.createElement('span');
  arrow.className = 'motion-arrow';
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  notifyLink.append(arrow);

  header.append(heading, notifyLink);

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5';

  upcoming.forEach((item, idx) => {
    const link = document.createElement('a');
    link.href = '/como-funciona';
    link.setAttribute('data-reveal', '');
    link.setAttribute('data-reveal-index', String(idx));
    link.className = `editorial-card editorial-card-lift flex flex-col justify-between border-t-[3px] ${item.accent} p-4`;

    const top = document.createElement('div');
    const row = document.createElement('div');
    row.className = 'flex items-center justify-between gap-2';

    const tag = document.createElement('span');
    tag.className = `rounded-full ${item.badgeBg} px-2 py-0.5 text-[10px] font-semibold text-ink uppercase`;
    tag.textContent = item.tag;

    const soon = document.createElement('span');
    soon.className = 'text-[10.5px] font-medium text-mute contrast:text-hc-sub';
    soon.textContent = 'Em breve';

    row.append(tag, soon);

    const title = document.createElement('h4');
    title.className = 'mt-3 text-[16px] font-semibold tracking-[-0.015em] text-ink contrast:text-hc-ink';
    title.textContent = item.title;

    const summary = document.createElement('p');
    summary.className = 'mt-1 text-[12.5px] leading-[1.45] text-sub contrast:text-hc-sub';
    summary.textContent = item.summary;

    top.append(row, title, summary);
    link.append(top);
    grid.append(link);
  });

  container.append(header, grid);
  revealWithin(container);
}

function syncHeroTrackLinks(publishedSlugs) {
  document.querySelectorAll('[data-hero-track]').forEach((link) => {
    const slug = link.getAttribute('data-hero-track');
    if (slug && publishedSlugs.has(slug)) {
      link.setAttribute('href', `/aula?curso=${encodeURIComponent(slug)}`);
    } else {
      link.setAttribute('href', '/home.html#trilhas');
    }
  });
}

async function syncHomeCoursesFromApi() {
  const grid = document.getElementById('home-courses-grid');
  const badge = document.querySelector('[data-courses-count-badge]');
  const upcomingWrap = document.getElementById('home-upcoming-wrap');
  if (!grid) {
    return;
  }

  try {
    const { courses } = await api.courses.list();
    if (!Array.isArray(courses) || courses.length === 0) {
      return;
    }

    const publishedSlugs = new Set(courses.map((c) => c.slug));
    syncHeroTrackLinks(publishedSlugs);

    if (badge) {
      badge.textContent = `${courses.length} ${courses.length === 1 ? 'formação aberta' : 'formações abertas'}`;
    }

    grid.textContent = '';

    if (courses.length === 1) {
      grid.className = 'grid grid-cols-1 gap-6 lg:grid-cols-3';
      grid.append(buildFeaturedCourseCard(courses[0]));
      renderUpcomingTracks(upcomingWrap, publishedSlugs);
    } else if (courses.length === 2) {
      grid.className = 'grid grid-cols-1 gap-6 sm:grid-cols-2';
      courses.forEach((course, idx) => grid.append(buildStandardCourseCard(course, idx)));
      if (upcomingWrap) {
        upcomingWrap.hidden = true;
        upcomingWrap.classList.add('hidden');
      }
    } else {
      grid.className = 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3';
      courses.forEach((course, idx) => grid.append(buildStandardCourseCard(course, idx)));
      if (upcomingWrap) {
        upcomingWrap.hidden = true;
        upcomingWrap.classList.add('hidden');
      }
    }

    revealWithin(grid);
  } catch {
    // Mantém o HTML estático como fallback caso a API não esteja ativa
  }
}

function initAccessibilityDemoChips() {
  const chips = document.querySelectorAll('[data-a11y-demo]');
  const previewCard = document.getElementById('home-a11y-demo-preview');
  const previewBadge = document.getElementById('home-a11y-demo-badge');
  const previewText = document.getElementById('home-a11y-demo-text');
  if (chips.length === 0 || !previewBadge || !previewText) {
    return;
  }

  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const key = chip.getAttribute('data-a11y-demo');
      const demo = A11Y_DEMOS[key];
      if (!demo) {
        return;
      }

      chips.forEach((btn) => {
        const isSelected = btn === chip;
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.className = isSelected
          ? 'a11y-demo-chip btn-tactile cursor-pointer rounded-full border border-ink/20 bg-ink px-4 py-2 text-[12.5px] font-semibold text-white'
          : 'a11y-demo-chip btn-tactile cursor-pointer rounded-full border border-ink/15 bg-surface/90 px-4 py-2 text-[12.5px] font-semibold text-ink hover:bg-surface';
      });

      previewBadge.textContent = demo.badge;
      previewBadge.className = `inline-flex rounded-full ${demo.badgeClass} px-2.5 py-0.5 text-[10.5px] font-semibold text-ink uppercase`;
      previewText.textContent = demo.text;
      replayAnimation(previewCard, 'ab-lesson-enter');

      highlightAccessibilityDock({ action: demo.dockAction });
    });
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initMotion();
  initDotMatrixHands();
  initAccessibilityDemoChips();
  syncHomeCoursesFromApi();
});
