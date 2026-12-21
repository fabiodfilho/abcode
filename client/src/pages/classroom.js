import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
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

  const banner = document.getElementById('course-banner');
  const titleEl = document.getElementById('course-title');
  const descEl = document.getElementById('course-description');
  const levelEl = document.getElementById('course-level');
  const instructorPill = document.getElementById('course-instructor-pill');
  const progressPill = document.getElementById('course-progress-pill');
  const progressBar = document.getElementById('course-progress-bar');
  const audioWrap = document.getElementById('course-audio-wrap');
  const audioPlayer = document.getElementById('course-audio-player');

  const lessonStageCol = document.getElementById('lesson-stage-column');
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
  const otherCoursesList = document.getElementById('other-courses-list');
  const openVlibrasBtn = document.getElementById('btn-open-vlibras');

  let lessons = [];
  let currentIndex = 0;
  let hasSelectedOnce = false;
  let copyResetTimer = 0;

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
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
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

  function renderLessonsSidebar({ pulseActiveCheck = false } = {}) {
    lessonsList.textContent = '';
    lessonsCountBadge.textContent = `${lessons.length} ${lessons.length === 1 ? 'aula' : 'aulas'}`;

    lessons.forEach((lesson, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      const isActive = idx === currentIndex;
      btn.setAttribute('aria-current', isActive ? 'true' : 'false');
      btn.className = `btn-tactile flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left text-[13.5px] ${
        isActive
          ? 'border-ink bg-canvas font-semibold text-ink shadow-[0_2px_10px_rgba(17,17,17,0.05)] contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink contrast:shadow-none'
          : 'border-transparent bg-transparent text-sub hover:border-line hover:bg-canvas/70 contrast:text-hc-sub contrast:hover:border-hc-line contrast:hover:bg-hc-canvas/70'
      }`;

      const left = document.createElement('span');
      left.className = 'line-clamp-2';
      left.textContent = `${lesson.lesson_order}. ${lesson.title}`;

      const status = document.createElement('span');
      status.className = lesson.completed
        ? `inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-aura-mint text-[12px] font-bold text-[#166534] contrast:border contrast:border-hc-line contrast:bg-hc-ink contrast:text-hc-canvas${pulseActiveCheck && isActive ? ' ab-pop' : ''}`
        : 'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-line text-[11px] text-mute contrast:border-hc-line contrast:text-hc-sub';
      status.textContent = lesson.completed ? '✓' : String(idx + 1);

      btn.append(left, status);
      btn.addEventListener('click', () => selectLesson(idx));
      li.append(btn);
      lessonsList.append(li);
    });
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

    // Renderiza links complementares com segurança
    const validResources = (Array.isArray(lesson.resources) ? lesson.resources : []).filter((r) => isSafeHttpsUrl(r?.url));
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

    if (lesson.audio_url) {
      document.body.setAttribute('data-audio-src', lesson.audio_url);
    }

    renderVideo(lesson);
    renderLessonsSidebar({ pulseActiveCheck: pulseCheck });

    prevBtn.disabled = currentIndex === 0;
    nextBtn.disabled = currentIndex >= lessons.length - 1;
    completeBtn.textContent = lesson.completed ? 'Aula Concluída ✓' : 'Concluir Aula (+50 XP)';

    const nextUrl = new URL(window.location.href);
    nextUrl.searchParams.set('curso', slug);
    nextUrl.searchParams.set('aula', String(lesson.id));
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
      copyCodeBtn.textContent = 'Copiado ✓';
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
        showToast('Faça login para registrar seu progresso e ganhar +50 XP por aula.', 'info');
      } else {
        showToast(err.message || 'Erro ao registrar conclusão.', 'error');
      }
    }
  });

  try {
    const [{ course, lessons: loadedLessons }, { courses: allCourses }] = await Promise.all([
      api.courses.getBySlug(slug),
      api.courses.list(),
    ]);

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

    lessons = loadedLessons;
    updateProgressUI({ animateFromZero: true });

    if (lessons.length > 0) {
      const foundIdx = initialLessonId ? lessons.findIndex((l) => l.id === initialLessonId) : 0;
      selectLesson(foundIdx >= 0 ? foundIdx : 0, { animateSwitch: false });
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
