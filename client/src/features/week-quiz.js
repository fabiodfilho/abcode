import { api } from '../services/api.js';
import { isDirectModeEnabled } from './guest-progress.js';
import { createIcon } from './icons.js';
import { replayAnimation, showFloatingToast, spawnXpFloat } from './motion.js';

const GUEST_WEEK_KEY = 'abcode:guestWeekProgress';

const OPTION_STYLES = Object.freeze([
  { letter: 'A', icon: 'shapeTriangle', badgeClass: 'ab-quiz-shape-a', cardClass: 'ab-quiz-opt-a' },
  { letter: 'B', icon: 'shapeDiamond', badgeClass: 'ab-quiz-shape-b', cardClass: 'ab-quiz-opt-b' },
  { letter: 'C', icon: 'shapeHexagon', badgeClass: 'ab-quiz-shape-c', cardClass: 'ab-quiz-opt-c' },
  { letter: 'D', icon: 'shapeStar', badgeClass: 'ab-quiz-shape-d', cardClass: 'ab-quiz-opt-d' },
]);

const QUESTION_TYPE_LABELS = Object.freeze({
  choice: 'Múltipla escolha',
  trace: 'Rastreamento de código',
  bug: 'Caça ao Bug',
});

export function loadGuestWeekState() {
  try {
    const raw = window.localStorage?.getItem(GUEST_WEEK_KEY);
    return raw ? JSON.parse(raw) : { stories: {}, quizzes: {} };
  } catch {
    return { stories: {}, quizzes: {} };
  }
}

export function saveGuestWeekStory(weekNumber) {
  const state = loadGuestWeekState();
  state.stories = state.stories || {};
  state.stories[String(weekNumber)] = true;
  try {
    window.localStorage?.setItem(GUEST_WEEK_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function saveGuestWeekQuiz(weekNumber, result) {
  const state = loadGuestWeekState();
  state.quizzes = state.quizzes || {};
  const prev = state.quizzes[String(weekNumber)];
  state.quizzes[String(weekNumber)] = {
    week_number: weekNumber,
    score: Math.max(prev?.score || 0, result.score),
    total_questions: result.total_questions,
    percent: Math.max(prev?.percent || 0, result.percent),
    passed: Boolean(prev?.passed || result.passed),
    stars: Math.max(prev?.stars || 0, result.stars),
  };
  try {
    window.localStorage?.setItem(GUEST_WEEK_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
  return state.quizzes[String(weekNumber)];
}

/**
 * Abre o leitor de Storytelling do capítulo da Semana (sem emojis, com ícones SVG acessíveis).
 */
export function openWeekStoryModal(
  week,
  { doc = document, guestMode = false, onStoryCompleted, onStartFirstUnit } = {},
) {
  doc.getElementById('ab-week-story-modal')?.remove();

  const story = week.storytelling;
  const scenes = story?.scenes || [];
  let sceneIndex = 0;

  const overlay = doc.createElement('div');
  overlay.id = 'ab-week-story-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', story?.opening_title || week.title);
  overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs';

  const card = doc.createElement('div');
  card.className =
    'editorial-card ab-tab-enter max-h-[92vh] w-full max-w-2xl overflow-y-auto p-0 contrast:border-2 contrast:border-hc-ink';

  const headerBanner = doc.createElement('div');
  headerBanner.className = `ab-week-banner ab-week-accent-${week.theme_accent || 'sky'} p-6 sm:p-7`;

  const topRow = doc.createElement('div');
  topRow.className = 'flex items-start justify-between gap-3';

  const metaWrap = doc.createElement('div');
  const pill = doc.createElement('span');
  pill.className =
    'inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-ink uppercase';
  pill.append(createIcon('book', { size: 13, doc }), doc.createTextNode(`Semana ${week.week_number} · ${week.district_name}`));

  const h2 = doc.createElement('h2');
  h2.className = 'mt-2.5 text-[22px] leading-[1.15] font-semibold tracking-[-0.025em] text-ink';
  h2.textContent = story?.opening_title || week.title;

  metaWrap.append(pill, h2);

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Fechar história');
  closeBtn.className =
    'btn-tactile inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-ink/20 bg-white/90 px-3.5 py-1 text-[12.5px] font-semibold text-ink';
  closeBtn.append(doc.createTextNode('Fechar'), createIcon('close', { size: 14, doc }));
  topRow.append(metaWrap, closeBtn);
  headerBanner.append(topRow);

  const body = doc.createElement('div');
  body.className = 'p-6 sm:p-7';

  const stepDots = doc.createElement('div');
  stepDots.className = 'mb-4 flex items-center justify-between gap-2';
  const stepLabel = doc.createElement('span');
  stepLabel.className = 'text-[12px] font-semibold text-sub uppercase contrast:text-hc-sub';
  const dotsWrap = doc.createElement('div');
  dotsWrap.className = 'flex items-center gap-1.5';
  dotsWrap.setAttribute('aria-hidden', 'true');
  stepDots.append(stepLabel, dotsWrap);

  const sceneHost = doc.createElement('div');
  sceneHost.className = 'min-h-[155px]';

  const missionBox = doc.createElement('div');
  missionBox.className =
    'mt-5 rounded-2xl border border-line bg-canvas p-4 text-[13.5px] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  const missionStrong = doc.createElement('strong');
  missionStrong.textContent = 'Missão da semana: ';
  missionBox.append(missionStrong, doc.createTextNode(story?.mission_goal || week.subtitle));

  const footer = doc.createElement('div');
  footer.className = 'mt-6 flex flex-wrap items-center justify-between gap-3';

  const prevBtn = doc.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className =
    'btn-tactile inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-line bg-canvas px-4 py-2 text-[13px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  prevBtn.append(createIcon('arrowLeft', { size: 14, doc }), doc.createTextNode('Cena anterior'));

  const nextBtn = doc.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className =
    'btn-pill-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';

  footer.append(prevBtn, nextBtn);
  body.append(stepDots, sceneHost, missionBox, footer);
  card.append(headerBanner, body);
  overlay.append(card);

  function renderScene() {
    const current = scenes[sceneIndex] || { title: week.title, text: week.subtitle, bito_quote: '' };
    stepLabel.textContent = `Cena ${sceneIndex + 1} de ${Math.max(1, scenes.length)}`;

    dotsWrap.textContent = '';
    scenes.forEach((_, idx) => {
      const dot = doc.createElement('span');
      dot.className =
        idx === sceneIndex
          ? 'h-2.5 w-6 rounded-full bg-ink transition-all contrast:bg-hc-ink'
          : 'h-2.5 w-2.5 rounded-full bg-line contrast:bg-hc-line';
      dotsWrap.append(dot);
    });

    sceneHost.textContent = '';
    const sTitle = doc.createElement('h3');
    sTitle.className = 'text-[18px] font-semibold text-ink contrast:text-hc-ink';
    sTitle.textContent = current.title;

    const sText = doc.createElement('p');
    sText.className = 'mt-2 text-[15px] leading-[1.68] text-ink/90 contrast:text-hc-ink';
    sText.textContent = current.text;
    sceneHost.append(sTitle, sText);

    if (current.bito_quote) {
      const bubble = doc.createElement('div');
      bubble.className =
        'mt-4 flex items-start gap-3 rounded-2xl border border-line bg-aura-sky/35 p-4 text-[13.5px] leading-[1.58] text-ink contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink';
      const avatar = doc.createElement('span');
      avatar.setAttribute('aria-hidden', 'true');
      avatar.className =
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-bold text-white contrast:border contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
      avatar.textContent = 'B';
      const quote = doc.createElement('p');
      const strong = doc.createElement('strong');
      strong.textContent = 'Bito: ';
      quote.append(strong, doc.createTextNode(current.bito_quote));
      bubble.append(avatar, quote);
      sceneHost.append(bubble);
    }

    replayAnimation(sceneHost, 'ab-tab-enter');

    prevBtn.disabled = sceneIndex === 0;
    const isLast = sceneIndex >= scenes.length - 1;
    nextBtn.textContent = '';
    nextBtn.append(
      doc.createTextNode(isLast ? `Iniciar Unidade 1 da Semana ${week.week_number}` : 'Próxima cena'),
      createIcon('arrowRight', { size: 15, doc }),
    );
  }

  function close() {
    doc.removeEventListener('keydown', onEsc);
    overlay.remove();
  }

  function onEsc(event) {
    if (event.key === 'Escape') {
      close();
    }
  }

  prevBtn.addEventListener('click', () => {
    if (sceneIndex > 0) {
      sceneIndex -= 1;
      renderScene();
    }
  });

  nextBtn.addEventListener('click', async () => {
    if (sceneIndex < scenes.length - 1) {
      sceneIndex += 1;
      renderScene();
      return;
    }

    if (guestMode) {
      saveGuestWeekStory(week.week_number);
    } else {
      api.learning.markWeekStoryRead({ course_slug: 'python', week_number: week.week_number }).catch(() => {});
    }
    onStoryCompleted?.(week.week_number);
    close();
    onStartFirstUnit?.(week);
  });

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  doc.addEventListener('keydown', onEsc);

  renderScene();
  doc.body.append(overlay);
  nextBtn.focus();
}

/**
 * Abre o Quiz Avaliativo Visual da Semana (ícones SVG vetoriais, sem emojis, sem cronômetro).
 */
export function openWeekQuizModal(
  week,
  { doc = document, guestMode = false, onQuizFinished, onGoNextWeek } = {},
) {
  doc.getElementById('ab-week-quiz-modal')?.remove();

  const quiz = week.quiz;
  const questions = quiz?.questions || [];
  if (questions.length === 0) {
    return;
  }

  let qIndex = 0;
  let answeredCurrent = false;
  const userAnswers = {};

  const overlay = doc.createElement('div');
  overlay.id = 'ab-week-quiz-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', quiz.title);
  overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs';

  const card = doc.createElement('div');
  card.className =
    'editorial-card ab-tab-enter max-h-[94vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-8 contrast:border-2 contrast:border-hc-ink';

  const topBar = doc.createElement('div');
  topBar.className = 'flex flex-wrap items-center justify-between gap-3';

  const titleGroup = doc.createElement('div');
  const quizPill = doc.createElement('span');
  quizPill.className =
    'inline-flex items-center gap-1.5 rounded-full bg-aura-lilac/90 px-3 py-1 text-[11px] font-semibold tracking-[0.04em] text-ink uppercase';
  quizPill.append(createIcon('trophy', { size: 13, doc }), doc.createTextNode(`Semana ${week.week_number} · Sem limite de tempo`));

  const quizTitle = doc.createElement('h2');
  quizTitle.className = 'mt-1.5 text-[20px] font-semibold tracking-[-0.02em] text-ink contrast:text-hc-ink';
  quizTitle.textContent = quiz.title;
  titleGroup.append(quizPill, quizTitle);

  const rightBar = doc.createElement('div');
  rightBar.className = 'flex items-center gap-2';
  const counterBadge = doc.createElement('span');
  counterBadge.className =
    'rounded-full border border-line bg-canvas px-3 py-1 font-mono text-[12.5px] font-semibold text-ink contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink';
  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Fechar quiz');
  closeBtn.className =
    'btn-tactile inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-1 text-[12.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  closeBtn.append(doc.createTextNode('Sair'), createIcon('close', { size: 14, doc }));
  rightBar.append(counterBadge, closeBtn);

  topBar.append(titleGroup, rightBar);

  const progressTrack = doc.createElement('div');
  progressTrack.className = 'mt-4 h-2 w-full overflow-hidden rounded-full bg-line contrast:bg-hc-line';
  const progressFill = doc.createElement('div');
  progressFill.className = 'ab-progress-bar h-full rounded-full bg-ink contrast:bg-hc-ink';
  progressTrack.append(progressFill);

  const stage = doc.createElement('div');
  stage.className = 'mt-6';

  card.append(topBar, progressTrack, stage);
  overlay.append(card);

  function close() {
    doc.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  }

  function onKeyDown(event) {
    if (event.key === 'Escape') {
      close();
      return;
    }
    if (!answeredCurrent && ['1', '2', '3', '4'].includes(event.key)) {
      const idx = Number(event.key) - 1;
      const optBtns = stage.querySelectorAll('[data-quiz-option-btn]');
      optBtns[idx]?.click();
    }
  }

  function renderQuestion() {
    answeredCurrent = false;
    const q = questions[qIndex];
    counterBadge.textContent = `${String(qIndex + 1).padStart(2, '0')} / ${String(questions.length).padStart(2, '0')}`;
    progressFill.style.width = `${Math.round(((qIndex + 1) / questions.length) * 100)}%`;

    stage.textContent = '';

    const typeChip = doc.createElement('span');
    typeChip.className =
      'inline-flex rounded-full bg-aura-sky/85 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
    typeChip.textContent = QUESTION_TYPE_LABELS[q.type] || 'Avaliação formativa';

    const promptEl = doc.createElement('h3');
    promptEl.className = 'mt-3 text-[18px] leading-[1.35] font-semibold text-ink contrast:text-hc-ink';
    promptEl.textContent = q.prompt;

    stage.append(typeChip, promptEl);

    if (q.code) {
      const pre = doc.createElement('pre');
      pre.setAttribute('lang', 'en');
      pre.className =
        'mt-3 overflow-x-auto rounded-2xl bg-[#111111] p-4 font-mono text-[13px] leading-[1.6] text-[#f7f6f2]';
      pre.textContent = q.code;
      stage.append(pre);
    }

    const optsGrid = doc.createElement('div');
    optsGrid.className = 'mt-5 flex flex-col gap-2.5';

    const feedbackBox = doc.createElement('div');
    feedbackBox.setAttribute('role', 'status');
    feedbackBox.setAttribute('aria-live', 'polite');
    feedbackBox.className = 'mt-4 hidden rounded-2xl border p-4 text-[13.5px] leading-[1.55]';

    const nextRow = doc.createElement('div');
    nextRow.className = 'mt-5 flex items-center justify-between gap-3';
    const keyTip = doc.createElement('span');
    keyTip.className = 'text-[12px] text-sub contrast:text-hc-sub';
    keyTip.textContent = 'Atalho: teclas 1 a 4 ou Tab.';
    const nextBtn = doc.createElement('button');
    nextBtn.type = 'button';
    nextBtn.disabled = true;
    nextBtn.className =
      'btn-pill-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 contrast:bg-hc-ink contrast:text-hc-canvas';
    nextBtn.append(
      doc.createTextNode(qIndex === questions.length - 1 ? 'Ver resultado' : 'Próxima questão'),
      createIcon('arrowRight', { size: 15, doc }),
    );
    nextRow.append(keyTip, nextBtn);

    const optButtons = [];
    (q.options || []).forEach((opt, idx) => {
      const st = OPTION_STYLES[idx % OPTION_STYLES.length];
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.dataset.quizOptionBtn = opt.id;
      btn.className = `ab-quiz-option ${st.cardClass} flex min-h-[54px] w-full cursor-pointer items-center gap-3.5 rounded-2xl border px-4 py-3 text-left text-[14px] font-medium text-ink transition-all contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink`;

      const shapeBadge = doc.createElement('span');
      shapeBadge.setAttribute('aria-hidden', 'true');
      shapeBadge.className = `ab-quiz-shape ${st.badgeClass} inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white`;
      shapeBadge.append(createIcon(st.icon, { size: 16, doc }));

      const labelWrap = doc.createElement('span');
      labelWrap.className = 'flex-1';
      const letterPrefix = doc.createElement('strong');
      letterPrefix.className = 'mr-1.5 font-semibold';
      letterPrefix.textContent = `${st.letter}.`;
      labelWrap.append(letterPrefix, doc.createTextNode(opt.label));

      const markSpan = doc.createElement('span');
      markSpan.className = 'inline-flex shrink-0 items-center gap-1 text-[12.5px] font-bold';
      markSpan.setAttribute('data-opt-mark', '');

      btn.append(shapeBadge, labelWrap, markSpan);

      btn.addEventListener('click', () => {
        if (answeredCurrent) {
          return;
        }
        answeredCurrent = true;
        userAnswers[q.id] = opt.id;

        optButtons.forEach(({ button, option }) => {
          button.disabled = true;
          const m = button.querySelector('[data-opt-mark]');
          if (option.correct) {
            button.classList.add('ab-quiz-opt-correct');
            if (m) {
              m.textContent = '';
              m.append(createIcon('check', { size: 14, strokeWidth: 2.5, doc }), doc.createTextNode('Correta'));
            }
          } else if (option.id === opt.id && !option.correct) {
            button.classList.add('ab-quiz-opt-wrong');
            if (m) {
              m.textContent = '';
              m.append(createIcon('close', { size: 14, strokeWidth: 2.5, doc }), doc.createTextNode('Sua escolha'));
            }
          } else {
            button.classList.add('opacity-55');
          }
        });

        feedbackBox.classList.remove(
          'hidden',
          'border-[#166534]/30',
          'bg-aura-mint',
          'text-[#14532d]',
          'border-[#9f1239]/25',
          'bg-aura-rose/75',
          'text-[#881337]',
        );
        feedbackBox.textContent = '';
        if (opt.correct) {
          feedbackBox.classList.add('border-[#166534]/30', 'bg-aura-mint', 'text-[#14532d]');
          const strong = doc.createElement('strong');
          strong.textContent = 'Correto: ';
          feedbackBox.append(strong, doc.createTextNode(opt.explanation));
        } else {
          feedbackBox.classList.add('border-[#9f1239]/25', 'bg-aura-rose/75', 'text-[#881337]');
          const strong = doc.createElement('strong');
          strong.textContent = 'Entenda o porquê: ';
          feedbackBox.append(strong, doc.createTextNode(opt.explanation));
        }

        nextBtn.disabled = false;
        nextBtn.focus();
      });

      optButtons.push({ button: btn, option: opt });
      optsGrid.append(btn);
    });

    nextBtn.addEventListener('click', () => {
      if (qIndex < questions.length - 1) {
        qIndex += 1;
        renderQuestion();
      } else {
        finishQuiz();
      }
    });

    stage.append(optsGrid, feedbackBox, nextRow);
    replayAnimation(stage, 'ab-tab-enter');
  }

  async function finishQuiz() {
    let score = 0;
    for (const q of questions) {
      const right = q.options.find((o) => o.correct);
      if (right && userAnswers[q.id] === right.id) {
        score += 1;
      }
    }
    const total = questions.length;
    const percent = Math.round((score / total) * 100);
    const passed = percent >= (quiz.passing_percent || 60);
    const stars = percent >= 95 ? 3 : percent >= 75 ? 2 : passed ? 1 : 0;

    let masteryEarned = 0;
    let bestResult = { score, total_questions: total, percent, passed, stars };

    if (guestMode) {
      bestResult = saveGuestWeekQuiz(week.week_number, bestResult);
    } else {
      try {
        const res = await api.learning.submitWeekQuiz({
          course_slug: 'python',
          week_number: week.week_number,
          answers: userAnswers,
        });
        masteryEarned = res?.mastery_earned || 0;
        if (res?.best) {
          bestResult = res.best;
        }
      } catch (err) {
        showFloatingToast(err?.message || 'Resultado calculado localmente.', { type: 'info' });
      }
    }

    onQuizFinished?.(week.week_number, bestResult, masteryEarned);

    counterBadge.textContent = 'Concluído';
    progressFill.style.width = '100%';
    stage.textContent = '';

    const summary = doc.createElement('div');
    summary.className = 'flex flex-col items-center py-4 text-center';

    const starsRow = doc.createElement('div');
    starsRow.className = 'flex items-center justify-center gap-2';
    starsRow.setAttribute('aria-label', `${stars} de 3 estrelas de domínio`);
    for (let s = 1; s <= 3; s += 1) {
      const filled = s <= stars;
      starsRow.append(
        createIcon(filled ? 'starFilled' : 'star', {
          size: 32,
          className: filled ? 'text-[#eab308] ab-pop' : 'text-line contrast:text-hc-line',
          doc,
        }),
      );
    }

    const scoreHeading = doc.createElement('h3');
    scoreHeading.className = 'mt-3 text-[24px] font-semibold tracking-[-0.025em] text-ink contrast:text-hc-ink';
    scoreHeading.textContent = passed
      ? `Semana ${week.week_number} aprovada (${score}/${total} · ${percent}%)`
      : `Você acertou ${score} de ${total} (${percent}%)`;

    const sub = doc.createElement('p');
    sub.className = 'mt-2 max-w-lg text-[14.5px] leading-[1.6] text-sub contrast:text-hc-sub';
    sub.textContent = passed
      ? `Emblema conquistado: ${week.emblem}${masteryEarned > 0 ? ` · +${masteryEarned} pontos de Maestria.` : '.'}`
      : `A aprovação requer ${quiz.passing_percent || 60}% ou mais. Você pode refazer quantas vezes quiser, sem penalidade.`;

    summary.append(starsRow, scoreHeading, sub);

    if (passed && !isDirectModeEnabled() && week.storytelling?.closing_celebration) {
      const bitoBox = doc.createElement('div');
      bitoBox.className =
        'mt-4 w-full rounded-2xl border border-line bg-aura-mint/55 p-4 text-left text-[13.5px] leading-[1.6] text-ink contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink';
      const strong = doc.createElement('strong');
      strong.textContent = 'Bito: ';
      bitoBox.append(strong, doc.createTextNode(week.storytelling.closing_celebration));
      summary.append(bitoBox);
    }

    const actions = doc.createElement('div');
    actions.className = 'mt-6 flex flex-wrap items-center justify-center gap-3';

    const retryBtn = doc.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className =
      'btn-tactile min-h-[44px] cursor-pointer rounded-full border border-line bg-canvas px-5 py-2.5 text-[13px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    retryBtn.textContent = 'Refazer quiz';
    retryBtn.addEventListener('click', () => {
      qIndex = 0;
      for (const k of Object.keys(userAnswers)) delete userAnswers[k];
      renderQuestion();
    });

    const nextWeekBtn = doc.createElement('button');
    nextWeekBtn.type = 'button';
    nextWeekBtn.className =
      'btn-pill-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
    nextWeekBtn.append(
      doc.createTextNode(passed && week.week_number < 8 ? `Ir para Semana ${week.week_number + 1}` : 'Voltar ao Mapa'),
      createIcon('arrowRight', { size: 15, doc }),
    );
    nextWeekBtn.addEventListener('click', () => {
      close();
      if (passed && week.week_number < 8) {
        onGoNextWeek?.(week.week_number + 1);
      }
    });

    actions.append(retryBtn, nextWeekBtn);
    summary.append(actions);
    stage.append(summary);

    if (masteryEarned > 0) {
      spawnXpFloat(nextWeekBtn, `+${masteryEarned} Maestria`);
    }
  }

  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  doc.addEventListener('keydown', onKeyDown);

  renderQuestion();
  doc.body.append(overlay);
}
