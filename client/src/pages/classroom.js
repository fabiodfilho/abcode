import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { getGuestUnitProgress, migrateGuestProgressIfPresent } from '../features/guest-progress.js';
import { initHeaderAuth } from '../features/header-auth.js';
import { createIcon, formatUnitLabel } from '../features/icons.js';
import { createInteractiveClassroomController } from '../features/interactive-classroom.js';
import { renderWeeklyLearningMap } from '../features/learning-map.js';
import {
  formatInstructorLabel,
  initMotion,
  prefersReducedMotion,
  replayAnimation,
  setButtonLoading,
  showFloatingToast,
  spawnXpFloat,
} from '../features/motion.js';
import { loadVLibras } from '../features/vlibras.js';
import { openWeekQuizModal, openWeekStoryModal } from '../features/week-quiz.js';
import { api } from '../services/api.js';

const ALLOWED_THEMES = new Set([
  'mesh-java',
  'mesh-htmlecss',
  'mesh-sql',
  'mesh-python',
  'mesh-javascript',
  'mesh-ruby',
]);

const RESOURCE_TYPE_META = Object.freeze({
  github: { label: 'GitHub', badge: 'bg-aura-lilac/85' },
  docs: { label: 'Documentação', badge: 'bg-aura-sky/85' },
  slides: { label: 'Slides', badge: 'bg-aura-yellow/90' },
  article: { label: 'Artigo', badge: 'bg-aura-peach/85' },
  exercise: { label: 'Exercício', badge: 'bg-aura-mint/85' },
  link: { label: 'Link externo', badge: 'bg-aura-sky/75' },
});

const MODULE_TITLES = Object.freeze({
  m0: 'Semana 1 — Primeiros Passos',
  m1: 'Semana 2 — Memória e Dados',
  m2: 'Semana 3 — Decisões e Lógica',
  m3: 'Semana 4 — Repetição Controlada',
  m4: 'Semana 5 — Funções e Depuração',
  m5: 'Semana 6 — Estruturas de Dados',
  m6: 'Semana 7 — Exceções e Arquivos',
  m7: 'Semana 8 — Projeto Integrador',
});

function isSafeHttpsUrl(raw) {
  try {
    return new URL(String(raw || '')).protocol === 'https:';
  } catch {
    return false;
  }
}

function safeThemeClass(theme) {
  return ALLOWED_THEMES.has(theme) ? theme : 'mesh-python';
}

function resolveVideoEmbed(url) {
  const raw = String(url || '').trim();
  if (!raw) {
    return { kind: 'none', src: '' };
  }

  if (raw.startsWith('/videos/') && !raw.includes('..') && /\.(mp4|webm|ogg)(\?.*)?$/i.test(raw)) {
    return { kind: 'video', src: raw };
  }

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') {
      return { kind: 'none', src: '' };
    }
    if (/\.(mp4|webm|ogg)$/i.test(parsed.pathname)) {
      return { kind: 'video', src: parsed.toString() };
    }
    if (parsed.hostname.includes('youtube.com')) {
      if (parsed.pathname.startsWith('/embed/')) {
        return { kind: 'iframe', src: parsed.toString() };
      }
      const id = parsed.searchParams.get('v');
      if (id) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}` };
      }
    }
    if (parsed.hostname === 'youtu.be') {
      const id = parsed.pathname.replace('/', '');
      if (id) {
        return { kind: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}` };
      }
    }
    if (parsed.hostname.includes('vimeo.com')) {
      const match = parsed.pathname.match(/(\d+)/);
      if (match) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${match[1]}` };
      }
    }
    return { kind: 'none', src: '' };
  } catch {
    return { kind: 'none', src: '' };
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initMotion();

  const skeletonEl = document.getElementById('classroom-skeleton');
  const authGateEl = document.getElementById('classroom-auth-gate');
  const unavailableEl = document.getElementById('classroom-unavailable');
  const unavailableMsgEl = document.getElementById('classroom-unavailable-msg');
  const contentEl = document.getElementById('classroom-content');
  const loginLink = document.getElementById('classroom-login-link');
  const registerLink = document.getElementById('classroom-register-link');
  const draftPill = document.getElementById('course-draft-pill');

  function showClassroomView(target) {
    [skeletonEl, authGateEl, unavailableEl, contentEl].forEach((el) => {
      if (!el) return;
      const isTarget = el === target;
      el.hidden = !isTarget;
      el.classList.toggle('hidden', !isTarget);
    });
    if (target === contentEl) {
      replayAnimation(contentEl, 'ab-lesson-enter');
    }
  }

  const nextTarget = `${window.location.pathname}${window.location.search}`;
  if (loginLink) loginLink.href = `/login.html?next=${encodeURIComponent(nextTarget)}`;
  if (registerLink) registerLink.href = `/cadastrar.html?next=${encodeURIComponent(nextTarget)}`;

  const params = new URLSearchParams(window.location.search);
  const slug = (params.get('curso') || 'python').trim().toLowerCase();
  const initialLessonId = params.get('aula') ? Number.parseInt(params.get('aula'), 10) : null;
  const initialUnitCode = (params.get('unidade') || '').trim().toUpperCase();
  const initialQuizWeek = params.get('quiz') ? Number.parseInt(params.get('quiz'), 10) : null;

  const banner = document.getElementById('course-banner');
  const titleEl = document.getElementById('course-title');
  const descEl = document.getElementById('course-description');
  const levelEl = document.getElementById('course-level');
  const instructorPill = document.getElementById('course-instructor-pill');
  const progressPill = document.getElementById('course-progress-pill');
  const progressBar = document.getElementById('course-progress-bar');
  const audioWrap = document.getElementById('course-audio-wrap');
  const audioPlayer = document.getElementById('course-audio-player');

  const pythonMapView = document.getElementById('python-map-view');
  const classroomGridView = document.getElementById('classroom-grid-view');
  const unitWeekTopbar = document.getElementById('unit-week-topbar');
  const backToMapBtn = document.getElementById('btn-back-to-map');
  const unitWeekPill = document.getElementById('unit-week-pill');
  const openWeekStoryBtn = document.getElementById('btn-open-week-story');
  const openWeekQuizBtn = document.getElementById('btn-open-week-quiz');
  const openWeekQuizLabel = document.getElementById('btn-open-week-quiz-label');

  const lessonStageCol = document.getElementById('lesson-stage-column');
  const interactiveStage = document.getElementById('interactive-stage');
  const legacyStage = document.getElementById('legacy-stage');

  const lessonOrderBadge = document.getElementById('lesson-order-badge');
  const lessonTitleEl = document.getElementById('lesson-title');
  const lessonStatusBadge = document.getElementById('lesson-status-badge');
  const videoStage = document.getElementById('video-stage');
  const lessonContentEl = document.getElementById('lesson-content');
  const lessonCodeWrap = document.getElementById('lesson-code-wrap');
  const lessonCodeEl = document.getElementById('lesson-code');
  const resourcesCard = document.getElementById('lesson-resources-card');
  const resourcesList = document.getElementById('lesson-resources-list');
  const transcriptAccordion = document.getElementById('lesson-transcript-accordion');
  const transcriptBody = document.getElementById('lesson-transcript-body');
  const toggleTranscriptBtn = document.getElementById('btn-toggle-transcript');
  const transcriptToggleLabel = document.getElementById('transcript-toggle-label');
  const copyCodeBtn = document.getElementById('btn-copy-code');
  const prevBtn = document.getElementById('btn-prev-lesson');
  const nextBtn = document.getElementById('btn-next-lesson');
  const completeBtn = document.getElementById('btn-complete-lesson');
  const lessonsList = document.getElementById('lessons-list');
  const lessonsCountBadge = document.getElementById('lessons-count-badge');
  const phase2Card = document.getElementById('phase2-roadmap-card');
  const phase2List = document.getElementById('phase2-roadmap-list');
  const otherCoursesList = document.getElementById('other-courses-list');
  const openVlibrasBtn = document.getElementById('btn-open-vlibras');

  let lessons = [];
  let weeks = [];
  let weeklyMapCtrl = null;
  let guestMode = false;
  let validatedModules = new Set();
  let currentIndex = 0;
  let hasSelectedOnce = false;
  let copyResetTimer = 0;

  function findWeekForLesson(lesson) {
    if (!lesson || weeks.length === 0) return null;
    return weeks.find((w) => w.module_id === lesson.module_slug) || null;
  }

  function isWeekGuestLocked(week) {
    if (!guestMode || !week) return false;
    const weekUnits = (week.unit_codes || [])
      .map((code) => lessons.find((l) => l.unit_code === code))
      .filter(Boolean);
    return weekUnits.length > 0 && weekUnits.every((l) => l.locked_for_guest);
  }

  function syncUnitWeekTopbar(lesson) {
    if (!unitWeekTopbar) return;
    const week = findWeekForLesson(lesson);
    if (!week) {
      unitWeekTopbar.classList.add('hidden');
      unitWeekTopbar.classList.remove('flex');
      return;
    }
    unitWeekTopbar.classList.remove('hidden');
    unitWeekTopbar.classList.add('flex');
    if (unitWeekPill) {
      unitWeekPill.textContent = `Semana ${week.week_number} · ${week.district_name}`;
    }
    if (openWeekQuizLabel) {
      openWeekQuizLabel.textContent = week.quiz_result?.passed
        ? `Quiz Semana ${week.week_number} (${week.quiz_result.percent}%)`
        : `Quiz da Semana ${week.week_number}`;
    }
  }

  function openStoryForWeek(week) {
    if (!week) return;
    if (isWeekGuestLocked(week)) {
      showToast(`Crie sua conta gratuita para abrir o capítulo da Semana ${week.week_number}!`, 'info');
      return;
    }
    openWeekStoryModal(week, {
      guestMode,
      onStoryCompleted: () => {
        week.story_read = true;
        weeklyMapCtrl?.rerender();
      },
      onStartFirstUnit: (w) => {
        const firstCode = w.unit_codes?.[0];
        const firstIdx = lessons.findIndex((l) => l.unit_code === firstCode);
        if (firstIdx >= 0) {
          showUnitStageView(firstIdx);
        }
      },
    });
  }

  function openQuizForWeek(week) {
    if (!week) return;
    if (isWeekGuestLocked(week)) {
      showToast(`Crie sua conta gratuita para realizar o Quiz Avaliativo da Semana ${week.week_number}!`, 'info');
      return;
    }
    openWeekQuizModal(week, {
      guestMode,
      onQuizFinished: (_weekNum, bestResult) => {
        week.quiz_result = bestResult;
        initHeaderAuth();
        weeklyMapCtrl?.rerender();
        renderLessonsSidebar();
        syncUnitWeekTopbar(lessons[currentIndex]);
      },
      onGoNextWeek: (nextWeekNum) => {
        showTrackMapView();
        weeklyMapCtrl?.selectWeek(nextWeekNum);
        const nextWeek = weeks.find((w) => w.week_number === nextWeekNum);
        if (nextWeek && !isWeekGuestLocked(nextWeek)) {
          window.setTimeout(() => openStoryForWeek(nextWeek), 220);
        }
      },
    });
  }

  function showTrackMapView() {
    if (!pythonMapView || !classroomGridView || weeks.length === 0) return;
    classroomGridView.classList.add('hidden');
    pythonMapView.classList.remove('hidden');
    pythonMapView.classList.add('flex');

    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('curso', slug);
    nextUrl.searchParams.delete('aula');
    nextUrl.searchParams.delete('unidade');
    nextUrl.searchParams.delete('quiz');
    window.history.replaceState({}, '', nextUrl.toString());

    if (!weeklyMapCtrl) {
      weeklyMapCtrl = renderWeeklyLearningMap({
        container: pythonMapView,
        weeks,
        lessons,
        guestMode,
        validatedModules,
        onOpenStory: (week) => openStoryForWeek(week),
        onOpenUnit: (idx) => showUnitStageView(idx),
        onOpenQuiz: (week) => openQuizForWeek(week),
        onOpenModuleValidation: (moduleSlug) => {
          interactiveCtrl.openModuleValidationModal(moduleSlug, {
            guestMode,
            onValidated: (validatedSlug) => {
              validatedModules.add(validatedSlug);
              weeklyMapCtrl?.rerender();
              renderLessonsSidebar();
              initHeaderAuth();
            },
          });
        },
      });
    } else {
      weeklyMapCtrl.rerender();
    }
    replayAnimation(pythonMapView, 'ab-tab-enter');
  }

  function showUnitStageView(idx, opts = {}) {
    if (pythonMapView && classroomGridView) {
      pythonMapView.classList.add('hidden');
      pythonMapView.classList.remove('flex');
      classroomGridView.classList.remove('hidden');
    }
    selectLesson(idx, opts);
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }

  const interactiveCtrl = createInteractiveClassroomController({
    stageContainer: interactiveStage,
    onUnitCompleted: () => {
      updateProgressUI();
      renderLessonsSidebar({ pulseActiveCheck: true });
      weeklyMapCtrl?.rerender();
      initHeaderAuth();

      const currentLesson = lessons[currentIndex];
      const currentWeek = findWeekForLesson(currentLesson);
      if (currentWeek && !currentWeek.quiz_result?.passed) {
        const weekUnits = (currentWeek.unit_codes || [])
          .map((code) => lessons.find((l) => l.unit_code === code))
          .filter(Boolean);
        if (weekUnits.length > 0 && weekUnits.every((l) => l.completed)) {
          showToast(
            `Todas as unidades da Semana ${currentWeek.week_number} concluídas! Clique em "Quiz da Semana ${currentWeek.week_number}" no topo para conquistar o emblema.`,
            'success',
          );
        }
      }
    },
    onNeedAuthReload: () => {
      showFloatingToast('Sua sessão expirou. Entre novamente para salvar seu progresso.', { type: 'info' });
    },
  });

  backToMapBtn?.addEventListener('click', () => showTrackMapView());
  openWeekStoryBtn?.addEventListener('click', () => {
    openStoryForWeek(findWeekForLesson(lessons[currentIndex]));
  });
  openWeekQuizBtn?.addEventListener('click', () => {
    openQuizForWeek(findWeekForLesson(lessons[currentIndex]));
  });

  function showToast(message, kind = 'success') {
    showFloatingToast(message, { type: kind });
  }

  function updateProgressUI({ animateFromZero = false } = {}) {
    const done = lessons.filter((l) => l.completed).length;
    const pct = lessons.length > 0 ? Math.round((done / lessons.length) * 100) : 0;
    progressPill.textContent = `${pct}% concluído (${done}/${lessons.length})`;
    if (animateFromZero && !prefersReducedMotion()) {
      progressBar.style.width = '0%';
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          progressBar.style.width = `${pct}%`;
        });
      });
    } else {
      progressBar.style.width = `${pct}%`;
    }
  }

  function renderVideo(lesson) {
    videoStage.textContent = '';
    const embed = resolveVideoEmbed(lesson.video_url);
    if (embed.kind === 'video') {
      const video = document.createElement('video');
      video.controls = true;
      video.className = 'h-full w-full bg-black';
      video.src = embed.src;
      videoStage.append(video);
      return;
    }
    if (embed.kind === 'iframe') {
      const iframe = document.createElement('iframe');
      iframe.src = embed.src;
      iframe.title = lesson.title;
      iframe.className = 'h-full w-full';
      iframe.allow =
        'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      iframe.allowFullscreen = true;
      videoStage.append(iframe);
      return;
    }
    const empty = document.createElement('div');
    empty.className = 'flex h-full items-center justify-center text-[14px] text-white/75';
    empty.textContent = 'Vídeo indisponível para esta aula.';
    videoStage.append(empty);
  }

  function createLessonNavButton(lesson, idx, { pulseActiveCheck = false } = {}) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = idx === currentIndex;
    btn.setAttribute('aria-current', isActive ? 'true' : 'false');
    btn.className = `btn-tactile flex w-full min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-[13px] ${
      isActive
        ? 'border-ink bg-canvas font-semibold text-ink shadow-[0_2px_10px_rgba(17,17,17,0.05)] contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink contrast:shadow-none'
        : 'border-transparent bg-transparent text-sub hover:border-line hover:bg-canvas/70 contrast:text-hc-sub contrast:hover:border-hc-line contrast:hover:bg-hc-canvas/70'
    }`;

    const left = document.createElement('span');
    left.className = 'line-clamp-2';
    const unitInfo = lesson.unit_code ? formatUnitLabel(lesson.unit_code, { fallbackOrder: idx + 1 }) : null;
    left.textContent = unitInfo ? `${unitInfo.short} — ${lesson.title}` : `Aula ${lesson.lesson_order} — ${lesson.title}`;

    const status = document.createElement('span');
    if (lesson.completed) {
      status.className = `inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-aura-mint text-[#166534] contrast:border contrast:border-hc-line contrast:bg-hc-ink contrast:text-hc-canvas${pulseActiveCheck && isActive ? ' ab-pop' : ''}`;
      status.append(createIcon('check', { size: 13, strokeWidth: 2.5 }));
      status.setAttribute('aria-label', 'Concluída');
    } else if (lesson.locked_for_guest) {
      status.className =
        'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-sub contrast:border-hc-line contrast:text-hc-sub';
      status.append(createIcon('lock', { size: 12 }));
      status.setAttribute('aria-label', 'Requer conta gratuita');
    } else {
      status.className =
        'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-[11px] font-semibold text-mute contrast:border-hc-line contrast:text-hc-sub';
      status.textContent = String(unitInfo ? unitInfo.unitNumber : idx + 1);
    }

    btn.append(left, status);
    btn.addEventListener('click', () => selectLesson(idx));
    li.append(btn);
    return li;
  }

  function renderLessonsSidebar({ pulseActiveCheck = false } = {}) {
    lessonsList.textContent = '';
    const hasInteractiveModules = lessons.some((l) => l.lesson_type === 'interactive_primm' && l.module_slug);
    lessonsCountBadge.textContent = hasInteractiveModules
      ? `${lessons.length} unidades`
      : `${lessons.length} ${lessons.length === 1 ? 'aula' : 'aulas'}`;

    if (!hasInteractiveModules) {
      lessons.forEach((lesson, idx) => {
        lessonsList.append(createLessonNavButton(lesson, idx, { pulseActiveCheck }));
      });
      return;
    }

    // Agrupa unidades por módulo (M0–M4) com botão "Já sei este módulo" em M1–M4
    const moduleOrder = [];
    const grouped = new Map();
    lessons.forEach((lesson, idx) => {
      const mKey = lesson.module_slug || 'm0';
      if (!grouped.has(mKey)) {
        grouped.set(mKey, []);
        moduleOrder.push(mKey);
      }
      grouped.get(mKey).push({ lesson, idx });
    });

    for (const mKey of moduleOrder) {
      const items = grouped.get(mKey);
      const groupLi = document.createElement('li');
      groupLi.className = 'mb-3 last:mb-0';

      const head = document.createElement('div');
      head.className = 'mb-1.5 flex flex-wrap items-center justify-between gap-1.5 px-1';

      const title = document.createElement('span');
      title.className = 'text-[11.5px] font-semibold tracking-[0.03em] text-ink uppercase contrast:text-hc-ink';
      title.textContent = MODULE_TITLES[mKey] || mKey.toUpperCase();
      head.append(title);

      if (/^m[1-4]$/.test(mKey)) {
        const fastBtn = document.createElement('button');
        fastBtn.type = 'button';
        const isValidated = validatedModules.has(mKey);
        fastBtn.className =
          'btn-tactile inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-canvas px-2.5 py-0.5 text-[10.5px] font-semibold text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
        if (isValidated) {
          fastBtn.append(createIcon('check', { size: 11, strokeWidth: 2.5 }), document.createTextNode('Validado'));
        } else {
          fastBtn.textContent = 'Já sei este módulo';
        }
        fastBtn.addEventListener('click', () => {
          interactiveCtrl.openModuleValidationModal(mKey, {
            guestMode,
            onValidated: (validatedSlug) => {
              validatedModules.add(validatedSlug);
              renderLessonsSidebar();
              initHeaderAuth();
            },
          });
        });
        head.append(fastBtn);
      }

      const subList = document.createElement('ul');
      subList.className = 'flex flex-col gap-1';
      for (const entry of items) {
        subList.append(createLessonNavButton(entry.lesson, entry.idx, { pulseActiveCheck }));
      }

      const matchingWeek = weeks.find((w) => w.module_id === mKey);
      if (matchingWeek) {
        const quizLi = document.createElement('li');
        const quizBtn = document.createElement('button');
        quizBtn.type = 'button';
        const quizPassed = Boolean(matchingWeek.quiz_result?.passed);
        quizBtn.className = `btn-tactile flex min-h-[40px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-[12.5px] font-semibold ${
          quizPassed
            ? 'border-[#166534]/30 bg-aura-mint/55 text-[#14532d] contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink'
            : 'border-line bg-aura-lilac/35 text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink'
        }`;
        const qLeft = document.createElement('span');
        qLeft.className = 'inline-flex items-center gap-1.5';
        qLeft.append(createIcon('trophy', { size: 13 }), document.createTextNode(`Quiz da Semana ${matchingWeek.week_number}`));
        const qRight = document.createElement('span');
        qRight.className = 'text-[11px] font-semibold';
        qRight.textContent = quizPassed ? `${matchingWeek.quiz_result.percent}%` : 'Avaliar';
        quizBtn.append(qLeft, qRight);
        quizBtn.addEventListener('click', () => openQuizForWeek(matchingWeek));
        quizLi.append(quizBtn);
        subList.append(quizLi);
      }

      groupLi.append(head, subList);
      lessonsList.append(groupLi);
    }
  }

  function renderLegacyLesson(lesson, { pulseCheck = false } = {}) {
    interactiveStage.classList.add('hidden');
    interactiveStage.classList.remove('flex');
    legacyStage.classList.remove('hidden');

    lessonOrderBadge.textContent = `Aula ${lesson.lesson_order}`;
    lessonTitleEl.textContent = lesson.title;
    lessonStatusBadge.classList.toggle('hidden', !lesson.completed);
    if (pulseCheck && lesson.completed) {
      replayAnimation(lessonStatusBadge, 'ab-pop');
    }
    lessonContentEl.textContent = lesson.content;
    transcriptBody.textContent = lesson.transcript;

    if (lesson.code_example && lesson.code_example.trim()) {
      lessonCodeWrap.classList.remove('hidden');
      lessonCodeEl.textContent = lesson.code_example;
    } else {
      lessonCodeWrap.classList.add('hidden');
    }

    const validResources = (Array.isArray(lesson.resources) ? lesson.resources : []).filter((r) =>
      isSafeHttpsUrl(r?.url),
    );
    if (resourcesCard && resourcesList && validResources.length > 0) {
      resourcesCard.classList.remove('hidden');
      resourcesList.textContent = '';
      for (const item of validResources) {
        const meta = RESOURCE_TYPE_META[item.type] || RESOURCE_TYPE_META.link;
        const li = document.createElement('li');
        const link = document.createElement('a');
        link.href = item.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className =
          'group flex items-center justify-between gap-3 rounded-xl border border-line bg-canvas p-3.5 transition-all hover:-translate-y-0.5 hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas';

        const left = document.createElement('div');
        const badge = document.createElement('span');
        badge.className = `inline-block rounded-full ${meta.badge} px-2 py-0.5 text-[10.5px] font-semibold text-ink uppercase contrast:bg-hc-surface contrast:text-hc-ink`;
        badge.textContent = meta.label;

        const label = document.createElement('p');
        label.className = 'mt-1.5 text-[14px] font-medium text-ink contrast:text-hc-ink';
        label.textContent = item.title;

        left.append(badge, label);

        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.className = 'motion-arrow-diag text-[14px] text-sub contrast:text-hc-sub';
        arrow.textContent = '↗';

        link.append(left, arrow);
        li.append(link);
        resourcesList.append(li);
      }
    } else if (resourcesCard) {
      resourcesCard.classList.add('hidden');
    }

    renderVideo(lesson);

    prevBtn.disabled = currentIndex === 0;
    nextBtn.disabled = currentIndex >= lessons.length - 1;
    completeBtn.textContent = lesson.completed ? 'Aula concluída' : 'Concluir Aula (+50 XP)';
  }

  function selectLesson(index, { animateSwitch = hasSelectedOnce, pulseCheck = false } = {}) {
    if (index < 0 || index >= lessons.length) {
      return;
    }
    currentIndex = index;
    hasSelectedOnce = true;
    const lesson = lessons[currentIndex];

    if (animateSwitch && lessonStageCol) {
      replayAnimation(lessonStageCol, 'ab-lesson-enter');
    }

    if (lesson.audio_url) {
      document.body.setAttribute('data-audio-src', lesson.audio_url);
    }

    if (lesson.lesson_type === 'interactive_primm') {
      legacyStage.classList.add('hidden');
      interactiveStage.classList.remove('hidden');
      interactiveStage.classList.add('flex');
      interactiveCtrl.renderUnit({
        lesson,
        guestMode,
        hasPrev: currentIndex > 0,
        hasNext: currentIndex < lessons.length - 1,
        onPrev: () => selectLesson(currentIndex - 1),
        onNext: () => selectLesson(currentIndex + 1),
      });
    } else {
      renderLegacyLesson(lesson, { pulseCheck });
    }

    renderLessonsSidebar({ pulseActiveCheck: pulseCheck });
    syncUnitWeekTopbar(lesson);

    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('curso', slug);
    nextUrl.searchParams.set('aula', String(lesson.id));
    if (lesson.unit_code) {
      nextUrl.searchParams.set('unidade', lesson.unit_code);
    } else {
      nextUrl.searchParams.delete('unidade');
    }
    window.history.replaceState({}, '', nextUrl.toString());
  }

  toggleTranscriptBtn?.addEventListener('click', () => {
    const isCurrentlyOpen = transcriptAccordion?.getAttribute('data-open') === 'true';
    const nextOpen = !isCurrentlyOpen;
    transcriptAccordion?.setAttribute('data-open', String(nextOpen));
    transcriptAccordion?.setAttribute('aria-hidden', String(!nextOpen));
    toggleTranscriptBtn.setAttribute('aria-expanded', String(nextOpen));
    if (transcriptToggleLabel) {
      transcriptToggleLabel.textContent = nextOpen ? 'Recolher' : 'Expandir';
    }
  });

  copyCodeBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(lessonCodeEl.textContent || '');
      if (copyResetTimer) {
        window.clearTimeout(copyResetTimer);
      }
      copyCodeBtn.textContent = 'Copiado';
      copyCodeBtn.classList.remove('dafi-pill-aura');
      copyCodeBtn.classList.add('bg-aura-mint', 'text-[#166534]');
      replayAnimation(copyCodeBtn, 'ab-pop');
      copyResetTimer = window.setTimeout(() => {
        copyCodeBtn.textContent = 'Copiar código';
        copyCodeBtn.classList.remove('bg-aura-mint', 'text-[#166534]');
        copyCodeBtn.classList.add('dafi-pill-aura');
      }, 1800);
    } catch {
      showToast('Não foi possível copiar o código automaticamente.', 'error');
    }
  });

  openVlibrasBtn?.addEventListener('click', () => {
    loadVLibras();
    const accessBtn = document.querySelector('[vw-access-button]');
    accessBtn?.click();
  });

  prevBtn?.addEventListener('click', () => selectLesson(currentIndex - 1));
  nextBtn?.addEventListener('click', () => selectLesson(currentIndex + 1));

  completeBtn?.addEventListener('click', async () => {
    const lesson = lessons[currentIndex];
    if (!lesson) {
      return;
    }
    setButtonLoading(completeBtn, true, 'Registrando...');
    try {
      const res = await api.progress.complete(lesson.id);
      lesson.completed = true;
      setButtonLoading(completeBtn, false);
      updateProgressUI();
      selectLesson(currentIndex, { animateSwitch: false, pulseCheck: true });
      initHeaderAuth();
      if (res.already_completed) {
        showToast('Esta aula já estava marcada como concluída.', 'info');
      } else {
        spawnXpFloat(completeBtn, `+${res.xp_earned || 50} XP`);
        showToast(`Parabéns! Você ganhou +${res.xp_earned} XP (Total: ${res.total_xp} XP).`, 'success');
      }
    } catch (err) {
      setButtonLoading(completeBtn, false);
      if (err.status === 401) {
        showToast('Faça login para registrar seu progresso.', 'info');
      } else {
        showToast(err.message || 'Erro ao registrar conclusão.', 'error');
      }
    }
  });

  try {
    let courseData = await api.courses.getBySlug(slug);
    const { courses: allCourses } = await api.courses.list();

    // Se o usuário já estiver autenticado e tiver progresso local de visitante, migra automaticamente
    if (!courseData.guest_mode) {
      const mig = await migrateGuestProgressIfPresent();
      if (mig.migrated > 0) {
        showToast(`Seu progresso local (${mig.migrated} unidade(s)) foi sincronizado com sua conta!`, 'success');
        courseData = await api.courses.getBySlug(slug);
      }
    }

    const {
      course,
      lessons: loadedLessons,
      weeks: loadedWeeks,
      module_validations: modVals,
      phase2_blueprints: blueprints,
    } = courseData;
    guestMode = Boolean(courseData.guest_mode);
    weeks = Array.isArray(loadedWeeks) ? loadedWeeks : [];
    validatedModules = new Set((modVals || []).map((v) => v.module_slug));

    showClassroomView(contentEl);
    loadVLibras();

    document.title = `ABCode | ${course.title}`;
    banner.className = `${safeThemeClass(course.theme_color)} mb-8 rounded-[26px] p-7 text-white shadow-[0_12px_36px_rgba(17,17,17,0.12)] sm:p-9`;
    titleEl.textContent = course.title;
    descEl.textContent = course.description;
    levelEl.textContent = `${course.level} · Trilha ABCode`;

    if (course.instructor_name && instructorPill) {
      instructorPill.textContent = `Responsável: ${formatInstructorLabel(course.instructor_name)}`;
      instructorPill.hidden = false;
      instructorPill.classList.remove('hidden');
    }

    if (draftPill && !course.is_published) {
      draftPill.hidden = false;
      draftPill.classList.remove('hidden');
    }

    if (course.audio_url) {
      audioWrap.classList.remove('hidden');
      audioPlayer.src = course.audio_url;
      document.body.setAttribute('data-audio-src', course.audio_url);
    }

    lessons = loadedLessons.map((l) => {
      if (guestMode && l.unit_code) {
        const local = getGuestUnitProgress(l.unit_code);
        if (local?.completed) {
          return { ...l, completed: true };
        }
      }
      return l;
    });

    updateProgressUI({ animateFromZero: true });

    if (phase2Card && phase2List && Array.isArray(blueprints) && blueprints.length > 0) {
      phase2Card.classList.remove('hidden');
      phase2List.textContent = '';
      for (const bp of blueprints) {
        const li = document.createElement('li');
        li.className =
          'rounded-xl border border-line bg-canvas px-3 py-2 text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
        const strong = document.createElement('strong');
        strong.textContent = `${bp.unit_code} · ${bp.title}`;
        const sub = document.createElement('p');
        sub.className = 'mt-0.5 text-[11.5px] text-sub contrast:text-hc-sub';
        sub.textContent = bp.module_title;
        li.append(strong, sub);
        phase2List.append(li);
      }
    }

    if (lessons.length > 0) {
      if (weeks.length > 0 && !initialUnitCode && !initialLessonId) {
        renderLessonsSidebar();
        showTrackMapView();
        if (initialQuizWeek) {
          const targetWeek = weeks.find((w) => w.week_number === initialQuizWeek);
          if (targetWeek) openQuizForWeek(targetWeek);
        }
      } else {
        let foundIdx = 0;
        if (initialUnitCode) {
          const byCode = lessons.findIndex((l) => String(l.unit_code || '').toUpperCase() === initialUnitCode);
          if (byCode >= 0) foundIdx = byCode;
        } else if (initialLessonId) {
          const byId = lessons.findIndex((l) => l.id === initialLessonId);
          if (byId >= 0) foundIdx = byId;
        }
        showUnitStageView(foundIdx, { animateSwitch: false });
      }
    } else {
      lessonTitleEl.textContent = 'Nenhuma aula cadastrada ainda neste curso.';
      lessonContentEl.textContent = 'Um administrador pode adicionar aulas pelo Painel Admin.';
    }

    otherCoursesList.textContent = '';
    for (const item of allCourses) {
      const link = document.createElement('a');
      link.href = `/aula?curso=${encodeURIComponent(item.slug)}`;
      link.className = `btn-tactile rounded-full px-3.5 py-1.5 text-[12.5px] font-medium ${
        item.slug === course.slug
          ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
          : 'border border-line bg-canvas text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink'
      }`;
      link.textContent = item.title;
      otherCoursesList.append(link);
    }
  } catch (err) {
    if (err?.status === 401) {
      document.title = 'ABCode | Faça login';
      showClassroomView(authGateEl);
      return;
    }

    document.title = 'ABCode | Curso indisponível';
    if (unavailableMsgEl) {
      unavailableMsgEl.textContent =
        err?.message || 'Este curso não está publicado ou não existe. Explore os cursos disponíveis na página inicial.';
    }
    showClassroomView(unavailableEl);
  }
});
