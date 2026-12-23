import { isDirectModeEnabled, setDirectModeEnabled } from './guest-progress.js';
import { createIcon, formatUnitLabel } from './icons.js';
import { loadGuestWeekState } from './week-quiz.js';

const VIEW_MODE_KEY = 'abcode:trackViewMode';
const SELECTED_WEEK_KEY = 'abcode:selectedWeek';

const ACCENT_PILLS = Object.freeze({
  sky: 'bg-aura-sky/90 text-ink',
  yellow: 'bg-aura-yellow/95 text-ink',
  lilac: 'bg-aura-lilac/90 text-ink',
  mint: 'bg-aura-mint/95 text-[#14532d]',
  peach: 'bg-aura-peach/95 text-ink',
  rose: 'bg-aura-rose/95 text-[#881337]',
});

const WEEK_SHORT_THEMES = Object.freeze({
  1: 'Primeiros Passos',
  2: 'Memória e Dados',
  3: 'Decisões',
  4: 'Repetição',
  5: 'Funções',
  6: 'Estruturas',
  7: 'Exceções',
  8: 'Projeto Final',
});

function getSavedViewMode() {
  try {
    return window.localStorage?.getItem(VIEW_MODE_KEY) === 'list' ? 'list' : 'map';
  } catch {
    return 'map';
  }
}

function saveViewMode(mode) {
  try {
    window.localStorage?.setItem(VIEW_MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

function getSavedWeekNumber() {
  try {
    const val = Number.parseInt(window.localStorage?.getItem(SELECTED_WEEK_KEY) || '', 10);
    return Number.isInteger(val) && val >= 1 && val <= 8 ? val : null;
  } catch {
    return null;
  }
}

function saveWeekNumber(weekNumber) {
  try {
    window.localStorage?.setItem(SELECTED_WEEK_KEY, String(weekNumber));
  } catch {
    /* ignore */
  }
}

function createProgressRingSvg(percent, { size = 40, strokeWidth = 3.5, doc = document } = {}) {
  const ns = 'http://www.w3.org/2000/svg';
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circ - (clamped / 100) * circ;

  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', `0 0 ${size} ${size}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.classList.add('ab-ring-svg', 'shrink-0');

  const bg = doc.createElementNS(ns, 'circle');
  bg.setAttribute('cx', String(size / 2));
  bg.setAttribute('cy', String(size / 2));
  bg.setAttribute('r', String(r));
  bg.setAttribute('fill', 'none');
  bg.setAttribute('stroke', 'currentColor');
  bg.setAttribute('stroke-opacity', '0.16');
  bg.setAttribute('stroke-width', String(strokeWidth));

  const fg = doc.createElementNS(ns, 'circle');
  fg.setAttribute('cx', String(size / 2));
  fg.setAttribute('cy', String(size / 2));
  fg.setAttribute('r', String(r));
  fg.setAttribute('fill', 'none');
  fg.setAttribute('stroke', 'currentColor');
  fg.setAttribute('stroke-width', String(strokeWidth));
  fg.setAttribute('stroke-linecap', 'round');
  fg.setAttribute('stroke-dasharray', String(circ));
  fg.setAttribute('stroke-dashoffset', String(offset));
  fg.setAttribute('transform', `rotate(-90 ${size / 2} ${size / 2})`);

  svg.append(bg, fg);
  return svg;
}

function createStarsRow(count, { size = 12, doc = document } = {}) {
  const wrap = doc.createElement('div');
  wrap.className = 'ab-node-stars flex items-center justify-center gap-0.5';
  wrap.setAttribute('aria-hidden', 'true');
  for (let i = 1; i <= 3; i += 1) {
    const filled = i <= count;
    const icon = createIcon(filled ? 'starFilled' : 'star', {
      size,
      className: filled ? 'text-[#7c3aed] contrast:text-hc-focus' : 'text-line contrast:text-hc-line',
      doc,
    });
    wrap.append(icon);
  }
  return wrap;
}

/**
 * Monta o Mapa de Aprendizagem por Semanas (enxuto, sem emojis, 100% claro para leitores de tela):
 * - Barra limpa de progresso + alternador Mapa/Lista + Modo Direto
 * - Seletor de Semanas (Semana 1 a Semana 8) mostrando 1 semana em foco por padrão (ou todas se o aluno expandir)
 * - Rótulos explícitos ("Unidade 1", "História da Semana 1", "Quiz da Semana 1")
 */
export function renderWeeklyLearningMap({
  container,
  weeks = [],
  lessons = [],
  guestMode = false,
  validatedModules = new Set(),
  onOpenStory,
  onOpenUnit,
  onOpenQuiz,
  onOpenModuleValidation,
  doc = document,
} = {}) {
  if (!container) {
    return;
  }

  let viewMode = getSavedViewMode();
  let showAllWeeks = false;
  const lessonByCode = new Map(lessons.map((l) => [l.unit_code, l]));
  const lessonIdxByCode = new Map(lessons.map((l, idx) => [l.unit_code, idx]));

  function getRecommendedUnit() {
    return lessons.find((l) => !l.completed && !l.locked_for_guest) || lessons[0] || null;
  }

  function findDefaultWeekNumber() {
    const saved = getSavedWeekNumber();
    if (saved && weeks.some((w) => w.week_number === saved)) {
      return saved;
    }
    const rec = getRecommendedUnit();
    if (rec) {
      const w = weeks.find((wk) => (wk.unit_codes || []).includes(rec.unit_code));
      if (w) return w.week_number;
    }
    return weeks[0]?.week_number || 1;
  }

  let activeWeekNumber = findDefaultWeekNumber();

  function mergeGuestWeekProgress(week) {
    if (!guestMode) {
      return { storyRead: Boolean(week.story_read), quizResult: week.quiz_result || null };
    }
    const local = loadGuestWeekState();
    return {
      storyRead: Boolean(week.story_read || local?.stories?.[String(week.week_number)]),
      quizResult: local?.quizzes?.[String(week.week_number)] || week.quiz_result || null,
    };
  }

  function buildWeekSection(week, recommendedUnit, directMode) {
    const weekLessons = (week.unit_codes || []).map((code) => lessonByCode.get(code)).filter(Boolean);
    const { storyRead, quizResult } = mergeGuestWeekProgress(week);

    const weekDoneCount =
      (storyRead ? 1 : 0) + weekLessons.filter((l) => l.completed).length + (quizResult?.passed ? 1 : 0);
    const weekTotalCount = 1 + weekLessons.length + 1;
    const weekPct = Math.round((weekDoneCount / Math.max(1, weekTotalCount)) * 100);
    const isWeekGuestLocked = guestMode && weekLessons.every((l) => l.locked_for_guest);

    const weekLi = doc.createElement('li');
    weekLi.id = `semana-${week.week_number}`;
    weekLi.className = `ab-week-section ab-week-stage-${week.theme_accent || 'sky'} rounded-[26px] border border-line p-4 sm:p-6 contrast:border-2 contrast:border-hc-line`;

    // Cabeçalho enxuto da Semana
    const weekHeader = doc.createElement('div');
    weekHeader.className =
      'editorial-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6';

    const leftHead = doc.createElement('div');
    leftHead.className = 'flex items-start gap-3.5';

    const weekNumberBadge = doc.createElement('div');
    weekNumberBadge.setAttribute('aria-hidden', 'true');
    weekNumberBadge.className = `flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[15px] font-bold ${ACCENT_PILLS[week.theme_accent] || ACCENT_PILLS.sky}`;
    weekNumberBadge.textContent = String(week.week_number);

    const headInfo = doc.createElement('div');
    const wTitle = doc.createElement('h3');
    wTitle.className = 'text-[19px] leading-[1.2] font-semibold tracking-[-0.02em] text-ink contrast:text-hc-ink';
    wTitle.textContent = week.title;

    const subLine = doc.createElement('p');
    subLine.className = 'mt-1 text-[13.5px] text-sub contrast:text-hc-sub';
    subLine.textContent = directMode
      ? week.subtitle
      : `${week.district_name} — ${week.subtitle}`;

    const skillsRow = doc.createElement('div');
    skillsRow.className = 'mt-2.5 flex flex-wrap items-center gap-1.5';
    for (const sk of (week.skills || []).slice(0, 3)) {
      const pill = doc.createElement('span');
      pill.className = `rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ACCENT_PILLS[week.theme_accent] || ACCENT_PILLS.sky}`;
      pill.textContent = sk;
      skillsRow.append(pill);
    }

    headInfo.append(wTitle, subLine, skillsRow);
    leftHead.append(weekNumberBadge, headInfo);

    const rightHead = doc.createElement('div');
    rightHead.className = 'flex flex-wrap items-center gap-3 sm:justify-end';

    const statsText = doc.createElement('div');
    statsText.className = 'text-left sm:text-right';
    const actCount = doc.createElement('p');
    actCount.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
    actCount.textContent = `${weekLessons.length} unidades · ${week.estimated_label}`;
    const pctSub = doc.createElement('p');
    pctSub.className = 'text-[12px] text-sub contrast:text-hc-sub';
    pctSub.textContent = quizResult?.passed ? `Quiz aprovado (${quizResult.percent}%)` : `${weekPct}% concluído`;
    statsText.append(actCount, pctSub);

    const ringWrap = doc.createElement('div');
    ringWrap.className = 'text-[#7c3aed] contrast:text-hc-focus';
    ringWrap.append(createProgressRingSvg(weekPct, { size: 40, strokeWidth: 3.8, doc }));

    rightHead.append(statsText, ringWrap);

    if (/^m[1-4]$/.test(week.module_id)) {
      const fastBtn = doc.createElement('button');
      fastBtn.type = 'button';
      const isValidated = validatedModules.has(week.module_id);
      fastBtn.className =
        'btn-tactile inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1 text-[11.5px] font-semibold text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
      if (isValidated) {
        fastBtn.append(createIcon('check', { size: 13, doc }), doc.createTextNode('Módulo validado'));
      } else {
        fastBtn.textContent = 'Já sei este módulo';
      }
      fastBtn.addEventListener('click', () => onOpenModuleValidation?.(week.module_id));
      rightHead.append(fastBtn);
    }

    weekHeader.append(leftHead, rightHead);
    weekLi.append(weekHeader);

    // Nós padronizados com nomes 100% explícitos para visual e leitor de tela
    const nodes = [
      {
        kind: 'story',
        iconName: 'book',
        badgeText: 'História',
        captionTitle: `História da Semana ${week.week_number}`,
        captionSub: week.storytelling?.opening_title || 'Introdução do capítulo',
        ariaLabel: `História da Semana ${week.week_number}: ${week.storytelling?.opening_title || week.title}. ${
          storyRead ? 'Já lida.' : isWeekGuestLocked ? 'Requer conta gratuita.' : 'Não lida.'
        }`,
        done: storyRead,
        locked: isWeekGuestLocked,
        stars: storyRead ? 3 : 0,
        percent: storyRead ? 100 : 0,
        active: !storyRead && !isWeekGuestLocked && week.week_number === 1,
        onClick: () => onOpenStory?.(week),
      },
      ...weekLessons.map((lesson, idx) => {
        const idxGlobal = lessonIdxByCode.get(lesson.unit_code);
        const unitInfo = formatUnitLabel(lesson.unit_code, { fallbackOrder: idx + 1 });
        const isRec = recommendedUnit && recommendedUnit.unit_code === lesson.unit_code;
        const statusText = lesson.completed
          ? 'Concluída.'
          : lesson.locked_for_guest
            ? 'Requer conta gratuita.'
            : lesson.step_progress?.predict_done
              ? 'Em andamento.'
              : 'Não iniciada.';
        return {
          kind: 'unit',
          unitNumber: unitInfo.unitNumber,
          badgeText: unitInfo.short, // "Unidade 1", "Unidade 2"...
          captionTitle: `${unitInfo.short} — ${lesson.title}`,
          captionSub: `${lesson.estimated_minutes || 30} min`,
          ariaLabel: `${unitInfo.short} da Semana ${week.week_number}: ${lesson.title}. Duração estimada: ${
            lesson.estimated_minutes || 30
          } minutos. ${statusText}`,
          done: Boolean(lesson.completed),
          locked: Boolean(lesson.locked_for_guest),
          stars: lesson.completed ? 3 : lesson.step_progress?.predict_done ? 1 : 0,
          percent: lesson.completed ? 100 : lesson.step_progress?.predict_done ? 45 : 0,
          active: Boolean(isRec),
          onClick: () => {
            if (idxGlobal !== undefined) onOpenUnit?.(idxGlobal);
          },
        };
      }),
      {
        kind: 'quiz',
        iconName: 'trophy',
        badgeText: 'Quiz',
        captionTitle: `Quiz da Semana ${week.week_number}`,
        captionSub: `${week.quiz?.questions?.length || 5} questões`,
        ariaLabel: `Quiz avaliativo da Semana ${week.week_number}: ${week.quiz?.questions?.length || 5} questões. ${
          quizResult?.passed
            ? `Aprovado com ${quizResult.percent}%.`
            : isWeekGuestLocked
              ? 'Requer conta gratuita.'
              : 'Ainda não realizado.'
        }`,
        done: Boolean(quizResult?.passed),
        locked: isWeekGuestLocked,
        stars: quizResult?.stars || 0,
        percent: quizResult?.percent || 0,
        active:
          !quizResult?.passed &&
          !isWeekGuestLocked &&
          weekLessons.length > 0 &&
          weekLessons.every((l) => l.completed),
        onClick: () => onOpenQuiz?.(week),
      },
    ];

    if (viewMode === 'map') {
      const mapBoard = doc.createElement('div');
      mapBoard.className = 'ab-s-trail-board mt-6';

      const rows = [];
      for (let i = 0; i < nodes.length; i += 4) {
        rows.push(nodes.slice(i, i + 4));
      }

      const trailOl = doc.createElement('ol');
      trailOl.className = 'ab-s-trail-rows flex flex-col gap-9 py-2';
      trailOl.setAttribute('aria-label', `Atividades da Semana ${week.week_number}`);

      rows.forEach((rowNodes, rowIdx) => {
        const isReversed = rowIdx % 2 === 1;
        const rowEl = doc.createElement('li');
        rowEl.className = `ab-s-trail-row ${isReversed ? 'ab-s-trail-row-rev' : ''}`;

        const connector = doc.createElement('div');
        connector.className = 'ab-s-trail-line';
        connector.setAttribute('aria-hidden', 'true');
        rowEl.append(connector);

        const nodesWrap = doc.createElement('div');
        nodesWrap.className = `ab-s-trail-nodes ${isReversed ? 'sm:flex-row-reverse' : ''}`;

        rowNodes.forEach((node) => {
          const nodeCard = doc.createElement('div');
          nodeCard.className = 'ab-s-node-wrap flex flex-col items-center text-center';

          // Mostra estrelas SVG apenas quando há progresso (evita ruído visual)
          if (node.stars > 0 && node.kind !== 'story') {
            nodeCard.append(createStarsRow(node.stars, { size: 12, doc }));
          } else {
            const spacer = doc.createElement('div');
            spacer.className = 'h-[12px]';
            spacer.setAttribute('aria-hidden', 'true');
            nodeCard.append(spacer);
          }

          const btn = doc.createElement('button');
          btn.type = 'button';
          btn.setAttribute('aria-label', node.ariaLabel);
          btn.className = `ab-s-node-btn ${
            node.kind === 'story'
              ? 'ab-s-node-story'
              : node.kind === 'quiz'
                ? 'ab-s-node-quiz'
                : 'ab-s-node-unit'
          } ${node.done ? 'is-done' : ''} ${node.active ? 'is-active' : ''} ${node.locked ? 'is-locked' : ''}`;

          const ringOverlay = doc.createElement('span');
          ringOverlay.className = 'ab-s-node-ring';
          ringOverlay.append(createProgressRingSvg(node.percent, { size: 76, strokeWidth: 4.5, doc }));

          const innerDisc = doc.createElement('span');
          innerDisc.className = 'ab-s-node-disc';
          innerDisc.setAttribute('aria-hidden', 'true');
          if (node.locked) {
            innerDisc.append(createIcon('lock', { size: 20, doc }));
          } else if (node.done && node.kind === 'unit') {
            innerDisc.append(createIcon('check', { size: 22, strokeWidth: 2.5, doc }));
          } else if (node.kind === 'story' || node.kind === 'quiz') {
            innerDisc.append(createIcon(node.iconName, { size: 22, doc }));
          } else {
            innerDisc.textContent = String(node.unitNumber);
          }

          const badgePill = doc.createElement('span');
          badgePill.className = 'ab-s-node-subbadge';
          badgePill.setAttribute('aria-hidden', 'true');
          badgePill.textContent = node.badgeText;

          btn.append(ringOverlay, innerDisc, badgePill);
          btn.addEventListener('click', node.onClick);

          const caption = doc.createElement('span');
          caption.setAttribute('aria-hidden', 'true');
          caption.className =
            'mt-3.5 line-clamp-2 max-w-[164px] rounded-xl bg-surface/95 px-2.5 py-1.5 text-[12px] leading-[1.35] font-semibold text-ink shadow-[0_2px_8px_rgba(17,17,17,0.06)] contrast:border contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
          caption.textContent = node.kind === 'unit' ? node.captionTitle.replace(/^Unidade \d+ — /, '') : node.captionTitle;

          nodeCard.append(btn, caption);
          nodesWrap.append(nodeCard);
        });

        rowEl.append(nodesWrap);
        trailOl.append(rowEl);
      });

      mapBoard.append(trailOl);
      weekLi.append(mapBoard);
    } else {
      // MODO LISTA DETALHADA (enxuta, 1 linha limpa por atividade, sem emojis)
      const listCard = doc.createElement('ol');
      listCard.className =
        'editorial-card mt-4 flex flex-col divide-y divide-line overflow-hidden contrast:divide-hc-line';
      listCard.setAttribute('aria-label', `Lista de atividades da Semana ${week.week_number}`);

      nodes.forEach((node) => {
        const li = doc.createElement('li');
        const rowBtn = doc.createElement('button');
        rowBtn.type = 'button';
        rowBtn.setAttribute('aria-label', node.ariaLabel);
        rowBtn.className = `flex min-h-[64px] w-full cursor-pointer flex-wrap items-center justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-canvas/70 contrast:hover:bg-hc-canvas ${
          node.kind === 'quiz' ? 'bg-aura-lilac/20 contrast:bg-hc-surface' : ''
        }`;

        const left = doc.createElement('div');
        left.className = 'flex items-center gap-3.5';

        const iconBox = doc.createElement('span');
        iconBox.setAttribute('aria-hidden', 'true');
        if (node.done) {
          iconBox.className =
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-aura-mint text-[#14532d] contrast:border contrast:border-hc-ink contrast:bg-hc-ink contrast:text-hc-canvas';
          iconBox.append(createIcon('check', { size: 18, strokeWidth: 2.4, doc }));
        } else if (node.locked) {
          iconBox.className =
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-line bg-canvas text-sub contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-sub';
          iconBox.append(createIcon('lock', { size: 16, doc }));
        } else if (node.kind === 'story') {
          iconBox.className = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-white';
          iconBox.append(createIcon('book', { size: 17, doc }));
        } else if (node.kind === 'quiz') {
          iconBox.className = 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#eab308] text-ink';
          iconBox.append(createIcon('trophy', { size: 17, doc }));
        } else {
          iconBox.className =
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ink text-[13px] font-bold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
          iconBox.textContent = String(node.unitNumber);
        }

        const info = doc.createElement('div');
        const titleEl = doc.createElement('p');
        titleEl.className = 'text-[14.5px] font-semibold text-ink contrast:text-hc-ink';
        titleEl.textContent = node.captionTitle;
        const metaEl = doc.createElement('p');
        metaEl.className = 'mt-0.5 text-[12px] text-sub contrast:text-hc-sub';
        metaEl.textContent = node.captionSub;
        info.append(titleEl, metaEl);
        left.append(iconBox, info);

        const right = doc.createElement('div');
        right.className = 'flex items-center gap-3';
        const statusLabel = doc.createElement('span');
        statusLabel.className = 'text-[12.5px] font-semibold text-ink contrast:text-hc-ink';
        statusLabel.textContent = node.done
          ? node.kind === 'quiz'
            ? `Aprovado (${node.percent}%)`
            : 'Concluída'
          : node.locked
            ? 'Conta gratuita'
            : node.percent > 0
              ? 'Em andamento'
              : 'Iniciar';

        const ring = doc.createElement('span');
        ring.className = node.kind === 'quiz' ? 'text-[#eab308] contrast:text-hc-focus' : 'text-[#7c3aed] contrast:text-hc-focus';
        ring.append(createProgressRingSvg(node.percent, { size: 32, strokeWidth: 3.5, doc }));

        right.append(statusLabel, ring);
        rowBtn.append(left, right);
        rowBtn.addEventListener('click', node.onClick);
        li.append(rowBtn);
        listCard.append(li);
      });

      weekLi.append(listCard);
    }

    // Navegação rápida entre semanas no rodapé (quando em modo focado de 1 semana)
    if (!showAllWeeks && weeks.length > 1) {
      const idx = weeks.findIndex((w) => w.week_number === week.week_number);
      const navFooter = doc.createElement('div');
      navFooter.className = 'mt-6 flex flex-wrap items-center justify-between gap-3';

      const prevWeekBtn = doc.createElement('button');
      prevWeekBtn.type = 'button';
      prevWeekBtn.disabled = idx <= 0;
      prevWeekBtn.className =
        'btn-tactile inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-[12.5px] font-semibold text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      prevWeekBtn.append(
        createIcon('arrowLeft', { size: 14, doc }),
        doc.createTextNode(idx > 0 ? `Semana ${weeks[idx - 1].week_number}` : 'Início da trilha'),
      );
      prevWeekBtn.addEventListener('click', () => {
        if (idx > 0) {
          activeWeekNumber = weeks[idx - 1].week_number;
          saveWeekNumber(activeWeekNumber);
          render();
        }
      });

      const nextWeekBtn = doc.createElement('button');
      nextWeekBtn.type = 'button';
      nextWeekBtn.disabled = idx >= weeks.length - 1;
      nextWeekBtn.className =
        'btn-tactile inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-[12.5px] font-semibold text-ink hover:border-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      nextWeekBtn.append(
        doc.createTextNode(idx < weeks.length - 1 ? `Semana ${weeks[idx + 1].week_number}` : 'Fim da trilha'),
        createIcon('arrowRight', { size: 14, doc }),
      );
      nextWeekBtn.addEventListener('click', () => {
        if (idx < weeks.length - 1) {
          activeWeekNumber = weeks[idx + 1].week_number;
          saveWeekNumber(activeWeekNumber);
          render();
        }
      });

      navFooter.append(prevWeekBtn, nextWeekBtn);
      weekLi.append(navFooter);
    }

    return weekLi;
  }

  function render() {
    container.textContent = '';

    const directMode = isDirectModeEnabled();
    const totalUnits = lessons.length;
    const doneUnits = lessons.filter((l) => l.completed).length;
    const passedQuizzes = weeks.filter((w) => mergeGuestWeekProgress(w).quizResult?.passed).length;
    const overallPct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : 0;
    const recommendedUnit = getRecommendedUnit();
    const recInfo = recommendedUnit ? formatUnitLabel(recommendedUnit.unit_code, { includeWeek: true }) : null;

    // 1. Cabeçalho compacto da jornada
    const heroCard = doc.createElement('section');
    heroCard.className = 'editorial-card p-5 sm:p-6';

    const heroTop = doc.createElement('div');
    heroTop.className = 'flex flex-col justify-between gap-4 md:flex-row md:items-center';

    const heroText = doc.createElement('div');
    const h2 = doc.createElement('h2');
    h2.className = 'text-[22px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink sm:text-[26px] contrast:text-hc-ink';
    h2.textContent = directMode ? 'Trilha Python — 8 Semanas' : 'Crônicas de Bito — Trilha Python';

    const desc = doc.createElement('p');
    desc.className = 'mt-1 text-[13.5px] text-sub contrast:text-hc-sub';
    desc.textContent = `${doneUnits} de ${totalUnits} unidades concluídas · ${passedQuizzes} de ${weeks.length} quizzes semanais aprovados`;
    heroText.append(h2, desc);

    const controlsWrap = doc.createElement('div');
    controlsWrap.className = 'flex flex-wrap items-center gap-2';

    // Alternador Mapa / Lista com ícones SVG
    const switcher = doc.createElement('div');
    switcher.setAttribute('role', 'group');
    switcher.setAttribute('aria-label', 'Formato da trilha');
    switcher.className =
      'inline-flex rounded-full border border-line bg-canvas p-1 contrast:border-hc-line contrast:bg-hc-canvas';

    const mapBtn = doc.createElement('button');
    mapBtn.type = 'button';
    mapBtn.setAttribute('aria-pressed', String(viewMode === 'map'));
    mapBtn.className = `btn-tactile inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-[12.5px] font-semibold ${
      viewMode === 'map'
        ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
        : 'text-sub hover:text-ink contrast:text-hc-sub'
    }`;
    mapBtn.append(createIcon('map', { size: 14, doc }), doc.createTextNode('Mapa'));
    mapBtn.addEventListener('click', () => {
      viewMode = 'map';
      saveViewMode('map');
      render();
    });

    const listBtn = doc.createElement('button');
    listBtn.type = 'button';
    listBtn.setAttribute('aria-pressed', String(viewMode === 'list'));
    listBtn.className = `btn-tactile inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1 text-[12.5px] font-semibold ${
      viewMode === 'list'
        ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
        : 'text-sub hover:text-ink contrast:text-hc-sub'
    }`;
    listBtn.append(createIcon('list', { size: 14, doc }), doc.createTextNode('Lista'));
    listBtn.addEventListener('click', () => {
      viewMode = 'list';
      saveViewMode('list');
      render();
    });
    switcher.append(mapBtn, listBtn);

    const directBtn = doc.createElement('button');
    directBtn.type = 'button';
    directBtn.setAttribute('aria-pressed', String(directMode));
    directBtn.className =
      'btn-tactile min-h-[38px] cursor-pointer rounded-full border border-line bg-canvas px-3.5 py-1 text-[12px] font-semibold text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    directBtn.textContent = directMode ? 'Modo Direto: Ativo' : 'Modo Direto';
    directBtn.addEventListener('click', () => {
      setDirectModeEnabled(!isDirectModeEnabled());
      render();
    });

    const ctaBtn = doc.createElement('button');
    ctaBtn.type = 'button';
    ctaBtn.className =
      'btn-pill-primary inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full bg-ink px-5 py-2 text-[13px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
    ctaBtn.append(
      createIcon('play', { size: 13, doc }),
      doc.createTextNode(recInfo ? `Continuar: ${recInfo.short}` : 'Começar Semana 1'),
    );
    if (recommendedUnit && recInfo) {
      ctaBtn.setAttribute('aria-label', `Continuar ${recInfo.full}: ${recommendedUnit.title}`);
    }
    ctaBtn.addEventListener('click', () => {
      if (recommendedUnit) {
        const idx = lessonIdxByCode.get(recommendedUnit.unit_code);
        if (idx !== undefined) onOpenUnit?.(idx);
      }
    });

    controlsWrap.append(switcher, directBtn, ctaBtn);
    heroTop.append(heroText, controlsWrap);

    // Barra de progresso discreta
    const track = doc.createElement('div');
    track.className = 'mt-4 h-2 w-full overflow-hidden rounded-full bg-line contrast:bg-hc-line';
    const fill = doc.createElement('div');
    fill.className = 'ab-progress-bar h-full rounded-full bg-linear-to-r from-[#7c3aed] via-[#38bdf8] to-[#22c55e]';
    fill.style.width = `${overallPct}%`;
    track.append(fill);

    heroCard.append(heroTop, track);
    container.append(heroCard);

    // Aviso enxuto para visitante
    if (guestMode) {
      const guestNote = doc.createElement('div');
      guestNote.className =
        'mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/15 bg-aura-yellow/70 px-5 py-3 text-[13px] text-ink contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
      const p = doc.createElement('p');
      p.className = 'font-medium';
      p.textContent =
        'Semana 1 completa e Unidade 1 da Semana 2 abertas sem cadastro. Crie uma conta gratuita para liberar as 8 semanas.';
      const reg = doc.createElement('a');
      reg.href = `/cadastrar.html?next=${encodeURIComponent('/aula?curso=python')}`;
      reg.className =
        'btn-tactile inline-flex min-h-[36px] items-center rounded-full bg-ink px-4 py-1 text-[12px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
      reg.textContent = 'Criar conta gratuita';
      guestNote.append(p, reg);
      container.append(guestNote);
    }

    // 2. Seletor enxuto de Semanas (evita 8 semanas amontoadas de uma vez)
    const weekPickerBar = doc.createElement('nav');
    weekPickerBar.setAttribute('aria-label', 'Escolher semana da trilha');
    weekPickerBar.className = 'mt-5 flex flex-col gap-2.5';

    const pickerHeader = doc.createElement('div');
    pickerHeader.className = 'flex items-center justify-between gap-2';
    const pickerTitle = doc.createElement('span');
    pickerTitle.className = 'text-[12px] font-semibold tracking-[0.04em] text-sub uppercase contrast:text-hc-sub';
    pickerTitle.textContent = 'Selecione a semana';

    const toggleAllBtn = doc.createElement('button');
    toggleAllBtn.type = 'button';
    toggleAllBtn.setAttribute('aria-pressed', String(showAllWeeks));
    toggleAllBtn.className =
      'btn-tactile cursor-pointer rounded-full px-3 py-1 text-[12px] font-semibold text-ink underline-offset-4 hover:underline contrast:text-hc-ink';
    toggleAllBtn.textContent = showAllWeeks ? 'Focar em 1 semana' : `Ver todas as ${weeks.length} semanas`;
    toggleAllBtn.addEventListener('click', () => {
      showAllWeeks = !showAllWeeks;
      render();
    });
    pickerHeader.append(pickerTitle, toggleAllBtn);

    const pillsGrid = doc.createElement('div');
    pillsGrid.className = 'grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8';

    weeks.forEach((w) => {
      const { quizResult } = mergeGuestWeekProgress(w);
      const weekLessons = (w.unit_codes || []).map((code) => lessonByCode.get(code)).filter(Boolean);
      const locked = guestMode && weekLessons.every((l) => l.locked_for_guest);
      const passed = Boolean(quizResult?.passed);
      const isSelected = !showAllWeeks && w.week_number === activeWeekNumber;

      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.setAttribute('aria-current', isSelected ? 'true' : 'false');
      const shortTheme = WEEK_SHORT_THEMES[w.week_number] || w.district_name;
      btn.setAttribute(
        'aria-label',
        `Semana ${w.week_number}: ${shortTheme}.${passed ? ' Aprovada.' : locked ? ' Requer conta gratuita.' : ''}`,
      );
      btn.className = `btn-tactile flex min-h-[52px] cursor-pointer flex-col items-start justify-center rounded-2xl border px-3 py-2 text-left transition-colors ${
        isSelected
          ? 'border-ink bg-ink text-white contrast:border-hc-ink contrast:bg-hc-ink contrast:text-hc-canvas'
          : 'border-line bg-surface text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink'
      }`;

      const topLine = doc.createElement('span');
      topLine.className = 'flex w-full items-center justify-between gap-1 text-[12px] font-bold';
      const labelTxt = doc.createElement('span');
      labelTxt.textContent = `Semana ${w.week_number}`;
      topLine.append(labelTxt);

      if (passed) {
        topLine.append(createIcon('check', { size: 13, strokeWidth: 2.5, doc }));
      } else if (locked) {
        topLine.append(createIcon('lock', { size: 12, doc }));
      }

      const subTxt = doc.createElement('span');
      subTxt.className = `mt-0.5 line-clamp-1 text-[11px] ${
        isSelected ? 'text-white/80 contrast:text-hc-canvas/80' : 'text-sub contrast:text-hc-sub'
      }`;
      subTxt.textContent = shortTheme;

      btn.append(topLine, subTxt);
      btn.addEventListener('click', () => {
        showAllWeeks = false;
        activeWeekNumber = w.week_number;
        saveWeekNumber(activeWeekNumber);
        render();
      });
      pillsGrid.append(btn);
    });

    weekPickerBar.append(pickerHeader, pillsGrid);
    container.append(weekPickerBar);

    // 3. Renderiza apenas a semana em foco (ou todas se o usuário clicar em "Ver todas")
    const visibleWeeks = showAllWeeks
      ? weeks
      : weeks.filter((w) => w.week_number === activeWeekNumber);

    const weeksList = doc.createElement('ol');
    weeksList.className = 'mt-5 flex flex-col gap-6';
    weeksList.setAttribute('aria-label', 'Conteúdo da trilha por semana');

    for (const week of visibleWeeks) {
      weeksList.append(buildWeekSection(week, recommendedUnit, directMode));
    }

    container.append(weeksList);
  }

  render();
  return Object.freeze({
    rerender: render,
    selectWeek: (weekNum) => {
      if (weeks.some((w) => w.week_number === weekNum)) {
        showAllWeeks = false;
        activeWeekNumber = weekNum;
        saveWeekNumber(weekNum);
        render();
      }
    },
  });
}
