import { getCourse } from '../data/courses.js';
import { courseProgressService as defaultProgressService } from '../services/course-progress.js';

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
    { value: course.dados.horasConteudo, label: 'Horas de conteúdo', chip: 'bg-[#fef08a] text-[#713f12]', tag: 'Duração' },
    {
      value: course.dados.projetos,
      label: 'Projetos para o seu portfólio',
      chip: 'bg-[#e0f2fe] text-[#075985]',
      tag: 'Prática',
    },
    { value: course.dados.desafios, label: 'Desafios de código', chip: 'bg-[#dcfce7] text-[#166534]', tag: 'Evolução' },
  ];

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'editorial-card flex flex-col justify-between p-6 hover:-translate-y-0.5';

    const tagEl = document.createElement('span');
    tagEl.className = `inline-block w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${item.chip} contrast:bg-hc-canvas contrast:text-hc-ink`;
    tagEl.textContent = item.tag;

    const numberEl = document.createElement('div');
    numberEl.className = 'mt-4 text-[44px] leading-none font-medium tracking-[-0.04em] text-ink contrast:text-hc-ink';
    numberEl.textContent = item.value;

    const labelEl = document.createElement('div');
    labelEl.className = 'mt-2 text-[14px] text-sub contrast:text-hc-sub';
    labelEl.textContent = item.label;

    card.append(tagEl, numberEl, labelEl);
    grid.append(card);
  }

  container.append(grid);
}

function renderModules(container, course, { progress, notify, delayMs }) {
  container.textContent = '';

  const list = document.createElement('ul');
  list.className = 'divide-y divide-line contrast:divide-hc-line';

  course.modulos.forEach((modulo, index) => {
    const item = document.createElement('li');
    item.className = 'flex items-start justify-between gap-4 py-4 first:pt-0 last:pb-0';

    const left = document.createElement('div');
    left.className = 'flex items-start gap-3.5';

    const numberBadge = document.createElement('span');
    numberBadge.className =
      'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#fef08a] text-[11px] font-semibold text-[#713f12] contrast:bg-hc-canvas contrast:text-hc-ink';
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
      checkbox.className = 'mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-line accent-ink';
      checkbox.setAttribute('aria-label', `Marcar módulo ${modulo.titulo} como concluído`);
      checkbox.addEventListener('change', () => {
        const { completed } = progress.toggleModule(course.titulo, index);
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
  notify = (message) => window.alert(message),
  delayMs = 1500,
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
