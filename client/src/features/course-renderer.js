import { getCourse } from '../data/courses.js';
import { courseProgressService as defaultProgressService } from '../services/course-progress.js';
import { revealWithin, showFloatingToast } from './motion.js';

function renderDescription(container, lines) {
  container.textContent = '';
  lines.forEach((line, index) => {
    container.append(document.createTextNode(line));
    if (index < lines.length - 1) {
      container.append(document.createTextNode(' '));
    }
  });
}

function renderStats(container, course) {
  container.textContent = '';

  const grid = document.createElement('div');
  grid.className = 'grid grid-cols-1 gap-4 sm:grid-cols-3';

  const items = [
    { value: course.dados.horasConteudo, label: 'Horas de conteúdo', chip: 'Carga horária', tint: 'bg-aura-sky/75' },
    {
      value: course.dados.projetos,
      label: 'Projetos para o seu portfólio',
      chip: 'Prática',
      tint: 'bg-aura-yellow/85',
    },
    { value: course.dados.desafios, label: 'Desafios de código', chip: 'Exercícios', tint: 'bg-aura-lilac/80' },
  ];

  items.forEach((item, idx) => {
    const card = document.createElement('div');
    card.setAttribute('data-reveal', '');
    card.setAttribute('data-reveal-index', String(idx));
    card.className = 'editorial-card editorial-card-lift flex flex-col justify-between p-6';

    const top = document.createElement('div');
    top.className = 'flex items-center justify-between gap-2';

    const numberEl = document.createElement('div');
    numberEl.className = 'text-[42px] leading-none font-semibold tracking-[-0.04em] text-ink contrast:text-hc-ink';
    numberEl.textContent = item.value;

    const chipEl = document.createElement('span');
    chipEl.className = `rounded-full ${item.tint} px-2.5 py-1 text-[11px] font-semibold tracking-[0.03em] text-ink uppercase contrast:bg-hc-canvas contrast:text-hc-ink`;
    chipEl.textContent = item.chip;

    top.append(numberEl, chipEl);

    const labelEl = document.createElement('div');
    labelEl.className = 'mt-3 text-[14px] text-sub contrast:text-hc-sub';
    labelEl.textContent = item.label;

    card.append(top, labelEl);
    grid.append(card);
  });

  container.append(grid);
  revealWithin(grid);
}

function renderModules(container, course, { progress, notify, delayMs }) {
  container.textContent = '';

  const total = course.modulos.length;

  // Cabeçalho de progresso vivo (estilo Dafi)
  const progressBox = document.createElement('div');
  progressBox.className = 'mb-6 rounded-2xl bg-canvas p-4 contrast:bg-hc-canvas';

  const progressRow = document.createElement('div');
  progressRow.className = 'flex items-center justify-between text-[13px]';

  const progressLabel = document.createElement('span');
  progressLabel.className = 'font-medium text-ink contrast:text-hc-ink';

  const progressPct = document.createElement('span');
  progressPct.className = 'rounded-full bg-aura-mint px-2.5 py-0.5 text-[12px] font-semibold text-[#166534] contrast:bg-hc-surface contrast:text-hc-ink';

  progressRow.append(progressLabel, progressPct);

  const track = document.createElement('div');
  track.className = 'mt-2.5 h-2 w-full overflow-hidden rounded-full bg-line contrast:bg-hc-line';

  const bar = document.createElement('div');
  bar.className = 'ab-progress-bar h-full rounded-full bg-linear-to-r from-[#22c55e] via-[#84cc16] to-[#38bdf8]';
  track.append(bar);

  progressBox.append(progressRow, track);
  container.append(progressBox);

  function updateProgressSummary() {
    const done = progress.getCompletedModules(course.titulo).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progressLabel.textContent = `Seu progresso · ${done} de ${total} módulos`;
    progressPct.textContent = `${pct}%`;
    bar.style.width = `${pct}%`;
  }

  updateProgressSummary();

  const list = document.createElement('ul');
  list.className = 'divide-y divide-line contrast:divide-hc-line';

  const badgeColors = [
    'bg-aura-sky/80',
    'bg-aura-yellow/90',
    'bg-aura-lilac/85',
    'bg-aura-peach/85',
    'bg-aura-mint/85',
    'bg-aura-rose/85',
    'bg-aura-sky/80',
  ];

  course.modulos.forEach((modulo, index) => {
    const item = document.createElement('li');
    item.className = 'flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0';

    const left = document.createElement('div');
    left.className = 'flex items-start gap-3.5';

    const numberBadge = document.createElement('span');
    numberBadge.className = `mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${badgeColors[index % badgeColors.length]} text-[11px] font-semibold text-ink contrast:bg-hc-canvas contrast:text-hc-ink`;
    numberBadge.textContent = String(index + 1).padStart(2, '0');

    const textWrap = document.createElement('div');
    const titleLabel = document.createElement('label');
    titleLabel.htmlFor = `modulo-${index}`;
    titleLabel.className =
      'block cursor-pointer text-[15px] leading-[1.35] font-medium tracking-[-0.01em] text-ink transition-colors hover:text-sub contrast:text-hc-ink';
    titleLabel.textContent = modulo.titulo;

    const activitySpan = document.createElement('span');
    activitySpan.className = 'mt-1 block text-[13px] text-sub contrast:text-hc-sub';
    activitySpan.textContent = `${modulo.atividades} atividades`;

    textWrap.append(titleLabel, activitySpan);
    left.append(numberBadge, textWrap);
    item.append(left);

    if (course.interactiveModules) {
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.id = `modulo-${index}`;
      checkbox.checked = progress.isModuleCompleted(course.titulo, index);
      checkbox.className = 'mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-[#16a34a]';
      checkbox.setAttribute('aria-label', `Marcar módulo ${modulo.titulo} como concluído`);
      checkbox.addEventListener('change', () => {
        const { completed } = progress.toggleModule(course.titulo, index);
        updateProgressSummary();
        if (completed) {
          if (delayMs > 0) {
            window.setTimeout(() => notify(`Você concluiu o módulo: ${modulo.titulo}`), delayMs);
          } else {
            notify(`Você concluiu o módulo: ${modulo.titulo}`);
          }
        }
      });
      item.append(checkbox);
    }

    list.append(item);
  });

  container.append(list);
}

/**
 * Renderiza os dados, módulos e interações de uma página de curso usando
 * exclusivamente APIs seguras do DOM (sem `innerHTML`).
 */
export function initCoursePage({
  doc = document,
  search = window.location.search,
  progress = defaultProgressService,
  notify = (message) => showFloatingToast(message, { type: 'success', doc }),
  delayMs = 400,
} = {}) {
  const root = doc.querySelector('[data-course]');
  if (!root) {
    return null;
  }

  const params = new URLSearchParams(search);
  const requestedSlug = params.get('curso') || root.getAttribute('data-course') || 'python';
  const course = getCourse(requestedSlug) ?? getCourse(root.getAttribute('data-course'));
  if (!course) {
    return null;
  }

  const descriptionEl = root.querySelector('#descricao-curso');
  const statsEl = root.querySelector('#dados-curso');
  const modulesEl = root.querySelector('#modulos-curso');

  if (descriptionEl) {
    renderDescription(descriptionEl, course.descricao);
  }
  if (statsEl) {
    renderStats(statsEl, course);
  }
  if (modulesEl) {
    renderModules(modulesEl, course, { progress, notify, delayMs });
  }

  return course;
}
