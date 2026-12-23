import { initAccessibility } from '../features/accessibility.js';
import { initFooter } from '../features/footer.js';
import { initHeaderAuth } from '../features/header-auth.js';
import {
  animateRowRemoval,
  formatInstructorLabel,
  initMotion,
  replayAnimation,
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

const ROLE_LABELS = Object.freeze({
  admin: 'Admin',
  instructor: 'Professor',
  student: 'Aluno',
});

const RESOURCE_TYPES = [
  { value: 'docs', label: 'Documentação' },
  { value: 'github', label: 'GitHub' },
  { value: 'slides', label: 'Slides' },
  { value: 'article', label: 'Artigo' },
  { value: 'exercise', label: 'Exercício' },
  { value: 'link', label: 'Outro link' },
];

function safeTheme(theme) {
  return ALLOWED_THEMES.has(theme) ? theme : 'mesh-python';
}

document.addEventListener('DOMContentLoaded', async () => {
  initAccessibility();
  initFooter();
  initHeaderAuth();
  initMotion();

  const skeletonEl = document.getElementById('admin-skeleton');
  const deniedEl = document.getElementById('admin-denied');
  const errorEl = document.getElementById('admin-error');
  const errorMsgEl = document.getElementById('admin-error-msg');
  const retryAdminBtn = document.getElementById('btn-retry-admin');
  const panelEl = document.getElementById('admin-panel');

  function showView(target) {
    [skeletonEl, deniedEl, errorEl, panelEl].forEach((el) => {
      if (!el) return;
      const isTarget = el === target;
      el.hidden = !isTarget;
      el.classList.toggle('hidden', !isTarget);
    });
    if (target === panelEl) {
      panelEl.classList.add('flex');
      revealWithin(panelEl);
    } else {
      panelEl?.classList.remove('flex');
    }
    if (target === skeletonEl) {
      skeletonEl.classList.add('flex');
    } else {
      skeletonEl?.classList.remove('flex');
    }
  }

  const tabBtns = document.querySelectorAll('[data-tab-btn]');
  const tabPanels = document.querySelectorAll('[data-tab-panel]');

  // Forms e listas
  const courseForm = document.getElementById('admin-course-form');
  const courseFormTitle = document.getElementById('course-form-title');
  const resetCourseBtn = document.getElementById('btn-reset-course');
  const courseInstructorWrap = document.getElementById('course-instructor-wrap');
  const courseInstructorSelect = document.getElementById('course-instructor-select');
  const coursesListEl = document.getElementById('admin-courses-list');

  const lessonForm = document.getElementById('admin-lesson-form');
  const lessonFormTitle = document.getElementById('lesson-form-title');
  const resetLessonBtn = document.getElementById('btn-reset-lesson');
  const lessonCourseSelect = document.getElementById('lesson-course-select');
  const filterLessonsSelect = document.getElementById('filter-lessons-course');
  const lessonsListEl = document.getElementById('admin-lessons-list');
  const resourcesBuilder = document.getElementById('lesson-resources-builder');
  const addResourceBtn = document.getElementById('btn-add-resource');

  const instructorForm = document.getElementById('admin-instructor-form');
  const instructorFormTitle = document.getElementById('instructor-form-title');
  const resetInstructorBtn = document.getElementById('btn-reset-instructor');
  const instructorsListEl = document.getElementById('admin-instructors-list');

  const userForm = document.getElementById('admin-user-form');
  const userSearchInput = document.getElementById('user-search-input');
  const userRoleFilters = document.querySelectorAll('[data-role-filter]');
  const usersListEl = document.getElementById('admin-users-list');

  let currentUser = null;
  let courses = [];
  let lessons = [];
  let allUsers = [];
  let activeRoleFilter = '';
  let lastToggledCourseId = null;

  function showToast(message, isError = false) {
    showFloatingToast(message, { type: isError ? 'error' : 'success' });
  }

  function switchTab(name) {
    tabBtns.forEach((btn) => {
      const isSelected = btn.getAttribute('data-tab-btn') === name;
      btn.setAttribute('aria-selected', String(isSelected));
      btn.className = isSelected
        ? 'btn-tactile cursor-pointer rounded-xl bg-ink px-4 py-2 text-[13.5px] font-medium text-white shadow-[0_2px_8px_rgba(17,17,17,0.1)] contrast:bg-hc-ink contrast:text-hc-canvas contrast:shadow-none'
        : 'btn-tactile cursor-pointer rounded-xl px-4 py-2 text-[13.5px] font-medium text-sub hover:bg-ink/5 hover:text-ink contrast:text-hc-sub contrast:hover:bg-hc-ink/10 contrast:hover:text-hc-ink';
    });

    tabPanels.forEach((panel) => {
      const match = panel.getAttribute('data-tab-panel') === name;
      panel.hidden = !match;
      panel.classList.toggle('hidden', !match);
      panel.classList.remove('flex', 'grid');
      if (match) {
        panel.classList.add(name === 'users' || name === 'pedagogy' ? 'flex' : 'grid');
        replayAnimation(panel, 'ab-tab-enter');
        revealWithin(panel);
      }
    });
  }

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab-btn')));
  });

  // --- Construtor dinâmico de links da aula ---
  function addResourceRow(initial = { title: '', url: '', type: 'docs' }, { animate = true } = {}) {
    const row = document.createElement('div');
    row.className = `flex flex-col gap-2 rounded-xl border border-line bg-surface p-3 contrast:border-hc-line contrast:bg-hc-surface${animate ? ' ab-row-enter' : ''}`;
    row.setAttribute('data-resource-row', '');

    const topRow = document.createElement('div');
    topRow.className = 'grid grid-cols-1 gap-2 sm:grid-cols-12';

    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.placeholder = 'Título (ex.: Repositório GitHub)';
    titleInput.value = initial.title || '';
    titleInput.setAttribute('data-res-title', '');
    titleInput.className = 'editorial-input py-2 text-[13px] sm:col-span-7';

    const typeSelect = document.createElement('select');
    typeSelect.setAttribute('data-res-type', '');
    typeSelect.className = 'editorial-input py-2 text-[13px] sm:col-span-5';
    for (const opt of RESOURCE_TYPES) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      if (opt.value === (initial.type || 'docs')) {
        o.selected = true;
      }
      typeSelect.append(o);
    }

    topRow.append(titleInput, typeSelect);

    const bottomRow = document.createElement('div');
    bottomRow.className = 'flex items-center gap-2';

    const urlInput = document.createElement('input');
    urlInput.type = 'url';
    urlInput.placeholder = 'https://...';
    urlInput.value = initial.url || '';
    urlInput.setAttribute('data-res-url', '');
    urlInput.className = 'editorial-input flex-1 py-2 text-[13px]';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'btn-tactile cursor-pointer rounded-full bg-aura-rose/90 px-3 py-1.5 text-[11.5px] font-semibold text-[#9f1239]';
    removeBtn.textContent = 'Remover';
    removeBtn.addEventListener('click', () => animateRowRemoval(row));

    bottomRow.append(urlInput, removeBtn);
    row.append(topRow, bottomRow);
    resourcesBuilder.append(row);
  }

  function collectResourcesFromBuilder() {
    const rows = resourcesBuilder.querySelectorAll('[data-resource-row]');
    const list = [];
    rows.forEach((row) => {
      const title = row.querySelector('[data-res-title]')?.value.trim() || '';
      const url = row.querySelector('[data-res-url]')?.value.trim() || '';
      const type = row.querySelector('[data-res-type]')?.value || 'link';
      if (title || url) {
        list.push({ title, url, type });
      }
    });
    return list;
  }

  addResourceBtn?.addEventListener('click', () => addResourceRow());

  // --- Resets de formulários ---
  function resetCourseForm() {
    courseForm.reset();
    courseForm.elements.id.value = '';
    courseForm.elements.is_published.checked = true;
    courseFormTitle.textContent = 'Novo curso';
    resetCourseBtn.classList.add('hidden');
  }

  function resetLessonForm() {
    lessonForm.reset();
    lessonForm.elements.id.value = '';
    lessonForm.elements.is_published.checked = true;
    resourcesBuilder.textContent = '';
    lessonFormTitle.textContent = 'Nova aula';
    resetLessonBtn.classList.add('hidden');
  }

  function resetInstructorForm() {
    instructorForm.reset();
    instructorForm.elements.id.value = '';
    instructorForm.elements.is_active.checked = true;
    instructorForm.elements.password.placeholder = 'Senha inicial (mínimo 8 caracteres)';
    instructorFormTitle.textContent = 'Cadastrar professor';
    resetInstructorBtn.classList.add('hidden');
  }

  // --- KPIs ---
  function renderKPIs() {
    const published = courses.filter((c) => c.is_published).length;
    const hidden = courses.length - published;
    document.getElementById('kpi-courses-total').textContent = String(courses.length);
    document.getElementById('kpi-courses-detail').textContent = `${published} publicados · ${hidden} ocultos`;

    const pubLessons = lessons.filter((l) => l.is_published).length;
    document.getElementById('kpi-lessons-total').textContent = String(lessons.length);
    document.getElementById('kpi-lessons-detail').textContent = `${pubLessons} publicadas · ${lessons.length - pubLessons} rascunhos`;

    if (currentUser.role === 'admin') {
      const activeInstructors = allUsers.filter((u) => u.role === 'instructor' && u.is_active).length;
      const studentsCount = allUsers.filter((u) => u.role === 'student').length;
      document.getElementById('kpi-instructors-total').textContent = String(activeInstructors);
      document.getElementById('kpi-students-total').textContent = String(studentsCount);
    }
  }

  // --- Selects ---
  function renderSelects() {
    const prevLessonCourse = lessonCourseSelect.value;
    const prevFilter = filterLessonsSelect.value;
    const prevInstructor = courseInstructorSelect.value;

    lessonCourseSelect.textContent = '';
    filterLessonsSelect.textContent = '';

    const allOpt = document.createElement('option');
    allOpt.value = '';
    allOpt.textContent = 'Todos os cursos';
    filterLessonsSelect.append(allOpt);

    for (const c of courses) {
      const o1 = document.createElement('option');
      o1.value = String(c.id);
      o1.textContent = c.is_published ? c.title : `${c.title} (Oculto)`;
      lessonCourseSelect.append(o1);

      const o2 = document.createElement('option');
      o2.value = String(c.id);
      o2.textContent = c.title;
      filterLessonsSelect.append(o2);
    }

    if (prevLessonCourse) {
      lessonCourseSelect.value = prevLessonCourse;
    }
    if (prevFilter) {
      filterLessonsSelect.value = prevFilter;
    }

    if (currentUser.role === 'admin') {
      courseInstructorSelect.textContent = '';
      const noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = 'Sem professor vinculado';
      courseInstructorSelect.append(noneOpt);

      const staff = allUsers.filter((u) => u.role === 'instructor' || u.role === 'admin');
      for (const s of staff) {
        const opt = document.createElement('option');
        opt.value = String(s.id);
        opt.textContent = `${s.name} (${ROLE_LABELS[s.role]})`;
        courseInstructorSelect.append(opt);
      }
      if (prevInstructor) {
        courseInstructorSelect.value = prevInstructor;
      }
    }
  }

  // --- Render Aba 1: Cursos ---
  function renderCourses() {
    coursesListEl.textContent = '';
    if (courses.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'py-6 text-center text-[14px] text-sub';
      empty.textContent = 'Nenhum curso cadastrado ainda.';
      coursesListEl.append(empty);
      return;
    }

    for (const c of courses) {
      const row = document.createElement('div');
      row.className = `flex flex-wrap items-center justify-between gap-4 py-4 ${c.is_published ? 'ab-row-active' : 'ab-row-muted'}`;

      const left = document.createElement('div');
      left.className = 'flex items-center gap-3.5';

      const swatch = document.createElement('span');
      swatch.className = `${safeTheme(c.theme_color)} h-11 w-11 shrink-0 rounded-xl shadow-xs`;

      const info = document.createElement('div');
      const titleLine = document.createElement('div');
      titleLine.className = 'flex flex-wrap items-center gap-2';

      const title = document.createElement('p');
      title.className = 'text-[15px] font-semibold text-ink contrast:text-hc-ink';
      title.textContent = c.title;

      const statusBadge = document.createElement('span');
      const justToggled = lastToggledCourseId === c.id;
      statusBadge.className = `${
        c.is_published
          ? 'rounded-full bg-aura-mint px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]'
          : 'rounded-full bg-aura-peach px-2.5 py-0.5 text-[11px] font-semibold text-[#9a3412]'
      } transition-colors duration-200${justToggled ? ' ab-pop' : ''}`;
      statusBadge.textContent = c.is_published ? 'Publicado' : 'Oculto';

      titleLine.append(title, statusBadge);

      const meta = document.createElement('p');
      meta.className = 'mt-0.5 text-[12.5px] text-sub contrast:text-hc-sub';
      const profName = c.instructor_name ? formatInstructorLabel(c.instructor_name) : 'Sem professor';
      meta.textContent = `${c.level} · ${c.lessons_count ?? 0} aulas · ${profName}`;

      info.append(titleLine, meta);
      left.append(swatch, info);

      const actions = document.createElement('div');
      actions.className = 'flex flex-wrap items-center gap-2';

      const toggleVisBtn = document.createElement('button');
      toggleVisBtn.type = 'button';
      toggleVisBtn.className = c.is_published
        ? 'btn-tactile cursor-pointer rounded-full bg-aura-peach/90 px-3 py-1 text-[12px] font-semibold text-[#9a3412]'
        : 'btn-tactile cursor-pointer rounded-full bg-aura-mint/95 px-3 py-1 text-[12px] font-semibold text-[#166534]';
      toggleVisBtn.textContent = c.is_published ? 'Ocultar' : 'Publicar';
      toggleVisBtn.addEventListener('click', async () => {
        setButtonLoading(toggleVisBtn, true, c.is_published ? 'Ocultando...' : 'Publicando...');
        try {
          await api.courses.toggleVisibility(c.id, !c.is_published);
          lastToggledCourseId = c.id;
          showToast(c.is_published ? `Curso "${c.title}" ocultado da Home.` : `Curso "${c.title}" publicado!`);
          await refreshAll();
          lastToggledCourseId = null;
        } catch (err) {
          setButtonLoading(toggleVisBtn, false);
          showToast(err.message, true);
        }
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-tactile cursor-pointer rounded-full bg-aura-sky/85 px-3 py-1 text-[12px] font-semibold text-ink';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => {
        courseForm.elements.id.value = String(c.id);
        courseForm.elements.title.value = c.title;
        courseForm.elements.slug.value = c.slug;
        courseForm.elements.level.value = c.level;
        courseForm.elements.theme_color.value = safeTheme(c.theme_color);
        courseForm.elements.audio_url.value = c.audio_url || '';
        courseForm.elements.description.value = c.description;
        courseForm.elements.is_published.checked = Boolean(c.is_published);
        if (currentUser.role === 'admin') {
          courseInstructorSelect.value = c.instructor_id ? String(c.instructor_id) : '';
        }
        courseFormTitle.textContent = `Editando: ${c.title}`;
        resetCourseBtn.classList.remove('hidden');
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'cursor-pointer rounded-full bg-aura-rose/90 px-3 py-1 text-[12px] font-semibold text-[#9f1239]';
      delBtn.textContent = 'Excluir';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Excluir o curso "${c.title}" e todas as suas aulas?`)) {
          return;
        }
        try {
          await api.courses.remove(c.id);
          showToast('Curso removido com sucesso.');
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      actions.append(toggleVisBtn, editBtn, delBtn);
      row.append(left, actions);
      coursesListEl.append(row);
    }
  }

  // --- Render Aba 2: Aulas ---
  function renderLessons() {
    lessonsListEl.textContent = '';
    const filterId = filterLessonsSelect.value ? Number.parseInt(filterLessonsSelect.value, 10) : null;
    const visible = filterId ? lessons.filter((l) => l.course_id === filterId) : lessons;

    if (visible.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'py-6 text-center text-[14px] text-sub';
      empty.textContent = 'Nenhuma aula encontrada para este filtro.';
      lessonsListEl.append(empty);
      return;
    }

    for (const l of visible) {
      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-center justify-between gap-3 py-3.5';

      const info = document.createElement('div');
      const titleLine = document.createElement('div');
      titleLine.className = 'flex flex-wrap items-center gap-2';

      const title = document.createElement('p');
      title.className = 'text-[14.5px] font-semibold text-ink contrast:text-hc-ink';
      title.textContent = `${l.lesson_order}. ${l.title}`;

      const badge = document.createElement('span');
      badge.className = l.is_published
        ? 'rounded-full bg-aura-mint px-2 py-0.5 text-[10.5px] font-semibold text-[#166534]'
        : 'rounded-full bg-aura-peach px-2 py-0.5 text-[10.5px] font-semibold text-[#9a3412]';
      badge.textContent = l.is_published ? 'Publicada' : 'Rascunho';

      titleLine.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'mt-0.5 text-[12.5px] text-sub contrast:text-hc-sub';
      const linksCount = Array.isArray(l.resources) ? l.resources.length : 0;
      meta.textContent = `${l.course_title || 'Curso'} · ${linksCount} ${linksCount === 1 ? 'link complementar' : 'links complementares'}`;

      info.append(titleLine, meta);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-2';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'cursor-pointer rounded-full bg-aura-yellow/90 px-3.5 py-1 text-[12px] font-semibold text-ink';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => {
        lessonForm.elements.id.value = String(l.id);
        lessonForm.elements.course_id.value = String(l.course_id);
        lessonForm.elements.title.value = l.title;
        lessonForm.elements.lesson_order.value = String(l.lesson_order);
        lessonForm.elements.video_url.value = l.video_url;
        lessonForm.elements.audio_url.value = l.audio_url || '';
        lessonForm.elements.content.value = l.content;
        lessonForm.elements.code_example.value = l.code_example || '';
        lessonForm.elements.transcript.value = l.transcript;
        lessonForm.elements.is_published.checked = Boolean(l.is_published);

        resourcesBuilder.textContent = '';
        if (Array.isArray(l.resources)) {
          l.resources.forEach((resItem) => addResourceRow(resItem, { animate: false }));
        }

        lessonFormTitle.textContent = `Editando aula #${l.id}`;
        resetLessonBtn.classList.remove('hidden');
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'cursor-pointer rounded-full bg-aura-rose/90 px-3.5 py-1 text-[12px] font-semibold text-[#9f1239]';
      delBtn.textContent = 'Excluir';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Excluir a aula "${l.title}"?`)) {
          return;
        }
        try {
          await api.lessons.remove(l.id);
          showToast('Aula removida com sucesso.');
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      actions.append(editBtn, delBtn);
      row.append(info, actions);
      lessonsListEl.append(row);
    }
  }

  // --- Render Aba 3: Professores ---
  function renderInstructors() {
    if (currentUser.role !== 'admin') {
      return;
    }
    instructorsListEl.textContent = '';
    const instructors = allUsers.filter((u) => u.role === 'instructor');

    if (instructors.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'py-6 text-center text-[14px] text-sub';
      empty.textContent = 'Nenhum professor cadastrado ainda.';
      instructorsListEl.append(empty);
      return;
    }

    for (const prof of instructors) {
      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-start justify-between gap-4 py-4';

      const info = document.createElement('div');
      info.className = 'max-w-md';

      const nameLine = document.createElement('div');
      nameLine.className = 'flex flex-wrap items-center gap-2';

      const name = document.createElement('p');
      name.className = 'text-[15px] font-semibold text-ink contrast:text-hc-ink';
      name.textContent = prof.name;

      const status = document.createElement('span');
      status.className = prof.is_active
        ? 'rounded-full bg-aura-mint px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]'
        : 'rounded-full bg-aura-rose px-2.5 py-0.5 text-[11px] font-semibold text-[#9f1239]';
      status.textContent = prof.is_active ? 'Ativo' : 'Desativado';

      nameLine.append(name, status);

      const sub = document.createElement('p');
      sub.className = 'mt-0.5 text-[12.5px] text-sub contrast:text-hc-sub';
      sub.textContent = `${prof.email}${prof.specialty ? ` · ${prof.specialty}` : ''}`;

      const coursesInfo = document.createElement('p');
      coursesInfo.className = 'mt-1 text-[12.5px] text-ink/80 contrast:text-hc-sub';
      coursesInfo.textContent = prof.courses_titles
        ? `Cursos: ${prof.courses_titles}`
        : 'Sem cursos vinculados no momento';

      info.append(nameLine, sub, coursesInfo);
      if (prof.bio) {
        const bioEl = document.createElement('p');
        bioEl.className = 'mt-1 text-[12.5px] text-sub italic contrast:text-hc-sub';
        bioEl.textContent = prof.bio;
        info.append(bioEl);
      }

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-2';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'cursor-pointer rounded-full bg-aura-sky/85 px-3 py-1 text-[12px] font-semibold text-ink';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => {
        instructorForm.elements.id.value = String(prof.id);
        instructorForm.elements.name.value = prof.name;
        instructorForm.elements.email.value = prof.email;
        instructorForm.elements.password.value = '';
        instructorForm.elements.password.placeholder = 'Nova senha (deixe vazio para manter)';
        instructorForm.elements.specialty.value = prof.specialty || '';
        instructorForm.elements.bio.value = prof.bio || '';
        instructorForm.elements.is_active.checked = Boolean(prof.is_active);
        instructorFormTitle.textContent = `Editando: ${prof.name}`;
        resetInstructorBtn.classList.remove('hidden');
      });

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = prof.is_active
        ? 'cursor-pointer rounded-full bg-aura-peach/90 px-3 py-1 text-[12px] font-semibold text-[#9a3412]'
        : 'cursor-pointer rounded-full bg-aura-mint/95 px-3 py-1 text-[12px] font-semibold text-[#166534]';
      toggleBtn.textContent = prof.is_active ? 'Desativar' : 'Ativar';
      toggleBtn.addEventListener('click', async () => {
        try {
          await api.users.update(prof.id, { is_active: !prof.is_active });
          showToast(prof.is_active ? 'Professor desativado.' : 'Professor reativado.');
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      actions.append(editBtn, toggleBtn);
      row.append(info, actions);
      instructorsListEl.append(row);
    }
  }

  // --- Render Aba 4: Usuários e Permissões ---
  function renderUsers() {
    if (currentUser.role !== 'admin') {
      return;
    }
    usersListEl.textContent = '';

    const query = (userSearchInput.value || '').trim().toLowerCase();
    const filtered = allUsers.filter((u) => {
      if (activeRoleFilter && u.role !== activeRoleFilter) {
        return false;
      }
      if (query) {
        return (
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query) ||
          (u.specialty || '').toLowerCase().includes(query)
        );
      }
      return true;
    });

    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'py-6 text-center text-[14px] text-sub';
      empty.textContent = 'Nenhum usuário encontrado.';
      usersListEl.append(empty);
      return;
    }

    for (const u of filtered) {
      const row = document.createElement('div');
      row.className = 'flex flex-wrap items-center justify-between gap-4 py-3.5';

      const info = document.createElement('div');
      const top = document.createElement('div');
      top.className = 'flex flex-wrap items-center gap-2';

      const name = document.createElement('p');
      name.className = 'text-[14.5px] font-semibold text-ink contrast:text-hc-ink';
      name.textContent = u.id === currentUser.id ? `${u.name} (Você)` : u.name;

      const activeBadge = document.createElement('span');
      activeBadge.className = u.is_active
        ? 'rounded-full bg-aura-mint px-2 py-0.5 text-[10.5px] font-semibold text-[#166534]'
        : 'rounded-full bg-aura-rose px-2 py-0.5 text-[10.5px] font-semibold text-[#9f1239]';
      activeBadge.textContent = u.is_active ? 'Ativo' : 'Bloqueado';

      top.append(name, activeBadge);

      const meta = document.createElement('p');
      meta.className = 'mt-0.5 text-[12.5px] text-sub contrast:text-hc-sub';
      meta.textContent = `${u.email} · ${u.xp ?? 0} XP`;

      info.append(top, meta);

      const controls = document.createElement('div');
      controls.className = 'flex flex-wrap items-center gap-2';

      const roleSelect = document.createElement('select');
      roleSelect.className = 'editorial-input w-auto py-1.5 text-[12.5px]';
      roleSelect.setAttribute('aria-label', `Perfil de ${u.name}`);
      roleSelect.disabled = u.id === currentUser.id;
      for (const [val, label] of Object.entries(ROLE_LABELS)) {
        const o = document.createElement('option');
        o.value = val;
        o.textContent = label;
        if (val === u.role) {
          o.selected = true;
        }
        roleSelect.append(o);
      }
      roleSelect.addEventListener('change', async () => {
        try {
          await api.users.update(u.id, { role: roleSelect.value });
          showToast(`Perfil de ${u.name} atualizado para ${ROLE_LABELS[roleSelect.value]}.`);
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
          roleSelect.value = u.role;
        }
      });

      const resetPwdBtn = document.createElement('button');
      resetPwdBtn.type = 'button';
      resetPwdBtn.className = 'cursor-pointer rounded-full bg-aura-yellow/90 px-3 py-1 text-[12px] font-semibold text-ink';
      resetPwdBtn.textContent = 'Redefinir senha';
      resetPwdBtn.addEventListener('click', async () => {
        const nextPwd = window.prompt(`Nova senha para ${u.name} (mínimo 8 caracteres):`);
        if (!nextPwd) {
          return;
        }
        try {
          await api.users.update(u.id, { password: nextPwd });
          showToast(`Senha de ${u.name} redefinida com sucesso.`);
        } catch (err) {
          showToast(err.message, true);
        }
      });

      const blockBtn = document.createElement('button');
      blockBtn.type = 'button';
      blockBtn.disabled = u.id === currentUser.id;
      blockBtn.className = u.is_active
        ? 'cursor-pointer rounded-full bg-aura-peach/90 px-3 py-1 text-[12px] font-semibold text-[#9a3412] disabled:opacity-40'
        : 'cursor-pointer rounded-full bg-aura-mint/95 px-3 py-1 text-[12px] font-semibold text-[#166534] disabled:opacity-40';
      blockBtn.textContent = u.is_active ? 'Bloquear' : 'Ativar';
      blockBtn.addEventListener('click', async () => {
        try {
          await api.users.update(u.id, { is_active: !u.is_active });
          showToast(u.is_active ? `Acesso de ${u.name} bloqueado.` : `Acesso de ${u.name} ativado.`);
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.disabled = u.id === currentUser.id;
      delBtn.className =
        'cursor-pointer rounded-full bg-aura-rose/90 px-3 py-1 text-[12px] font-semibold text-[#9f1239] disabled:opacity-40';
      delBtn.textContent = 'Excluir';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Remover permanentemente o usuário "${u.name}"?`)) {
          return;
        }
        try {
          await api.users.remove(u.id);
          showToast('Usuário excluído com sucesso.');
          await refreshAll();
        } catch (err) {
          showToast(err.message, true);
        }
      });

      controls.append(roleSelect, resetPwdBtn, blockBtn, delBtn);
      row.append(info, controls);
      usersListEl.append(row);
    }
  }

  const metricRegisteredEl = document.getElementById('metric-registered');
  const metricActiveEl = document.getElementById('metric-active');
  const metricIntentionalEl = document.getElementById('metric-intentional');
  const metricD0El = document.getElementById('metric-d0-runs');
  const repeatedErrorsListEl = document.getElementById('admin-repeated-errors-list');
  const pulseSummaryListEl = document.getElementById('admin-pulse-summary-list');
  const a11yReportsListEl = document.getElementById('admin-a11y-reports-list');
  const glossaryForm = document.getElementById('admin-glossary-form');
  const glossaryListEl = document.getElementById('admin-glossary-list');
  const glossaryCountEl = document.getElementById('admin-glossary-count');

  let pedagogicalMetrics = null;
  let glossaryTerms = [];

  function renderPedagogyAndGlossary() {
    if (pedagogicalMetrics) {
      const {
        funnel,
        d0_guest_runs: d0Runs,
        repeated_errors: repErrs,
        pulse_by_unit: pulses,
        accessibility_reports: reports,
      } = pedagogicalMetrics;
      if (metricRegisteredEl) metricRegisteredEl.textContent = String(funnel?.registered ?? 0);
      if (metricActiveEl) metricActiveEl.textContent = String(funnel?.active ?? 0);
      if (metricIntentionalEl) metricIntentionalEl.textContent = String(funnel?.intentional ?? 0);
      if (metricD0El) metricD0El.textContent = String(d0Runs ?? 0);

      if (repeatedErrorsListEl) {
        repeatedErrorsListEl.textContent = '';
        if (!repErrs || repErrs.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'text-[13px] text-sub contrast:text-hc-sub';
          empty.textContent = 'Nenhum erro repetido (>= 4 consecutivos) registrado até o momento.';
          repeatedErrorsListEl.append(empty);
        } else {
          for (const item of repErrs) {
            const row = document.createElement('div');
            row.className =
              'flex items-center justify-between gap-2 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[13px] contrast:border-hc-line contrast:bg-hc-canvas';
            const left = document.createElement('span');
            left.className = 'font-medium text-ink contrast:text-hc-ink';
            left.textContent = `${item.unit_code || 'Geral'} · ${item.error_type}`;
            const right = document.createElement('span');
            right.className = 'rounded-full bg-aura-rose px-2.5 py-0.5 text-[11.5px] font-semibold text-[#881337]';
            right.textContent = `${item.occurrences}x`;
            row.append(left, right);
            repeatedErrorsListEl.append(row);
          }
        }
      }

      if (pulseSummaryListEl) {
        pulseSummaryListEl.textContent = '';
        if (!pulses || pulses.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'text-[13px] text-sub contrast:text-hc-sub';
          empty.textContent = 'Nenhum micro-pulso enviado pelos alunos ainda.';
          pulseSummaryListEl.append(empty);
        } else {
          for (const item of pulses) {
            const row = document.createElement('div');
            row.className =
              'flex flex-col gap-1 rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[13px] contrast:border-hc-line contrast:bg-hc-canvas';
            const top = document.createElement('div');
            top.className = 'flex flex-wrap items-center justify-between gap-2 font-semibold text-ink contrast:text-hc-ink';
            top.textContent = `${item.unit_code} · Clareza ${item.avg_clarity}/5 (${item.responses} resp.)`;
            const heavyRatio = item.responses > 0 ? item.pesado_demais / item.responses : 0;
            if (heavyRatio > 0.3) {
              const alertBadge = document.createElement('span');
              alertBadge.className =
                'rounded-full bg-aura-rose px-2.5 py-0.5 text-[11px] font-semibold text-[#881337]';
              alertBadge.textContent = '⚠ >30% Pesado demais: adicionar exemplo resolvido';
              top.append(alertBadge);
            }
            const sub = document.createElement('p');
            sub.className = 'text-[12px] text-sub contrast:text-hc-sub';
            sub.textContent = `Fácil: ${item.muito_facil} · Na medida: ${item.na_medida} · Pesado: ${item.pesado_demais}`;
            row.append(top, sub);
            pulseSummaryListEl.append(row);
          }
        }
      }

      if (a11yReportsListEl) {
        a11yReportsListEl.textContent = '';
        if (!reports || reports.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'py-3 text-[13px] text-sub contrast:text-hc-sub';
          empty.textContent = 'Nenhum relato de barreira de acessibilidade aberto.';
          a11yReportsListEl.append(empty);
        } else {
          for (const rep of reports) {
            const row = document.createElement('div');
            row.className = 'flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center';

            const info = document.createElement('div');
            const title = document.createElement('p');
            title.className = 'text-[13.5px] font-medium text-ink contrast:text-hc-ink';
            title.textContent = rep.description;
            const meta = document.createElement('p');
            meta.className = 'mt-0.5 text-[12px] text-sub contrast:text-hc-sub';
            meta.textContent = `Página: ${rep.page_path}${rep.unit_code ? ` · Unidade: ${rep.unit_code}` : ''}`;
            info.append(title, meta);

            if (rep.libras_video_url) {
              const link = document.createElement('a');
              link.href = rep.libras_video_url;
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              link.className = 'mt-1 inline-block text-[12px] font-medium text-ink underline contrast:text-hc-ink';
              link.textContent = 'Vídeo em Libras enviado ↗';
              info.append(link);
            }

            const statusSelect = document.createElement('select');
            statusSelect.setAttribute('aria-label', `Status do relato ${rep.id}`);
            statusSelect.className = 'editorial-input max-w-[155px] py-1.5 text-[12.5px]';
            for (const opt of [
              { value: 'aberto', label: 'Aberto' },
              { value: 'em_analise', label: 'Em análise' },
              { value: 'resolvido', label: 'Resolvido' },
            ]) {
              const o = document.createElement('option');
              o.value = opt.value;
              o.textContent = opt.label;
              o.selected = rep.status === opt.value;
              statusSelect.append(o);
            }
            statusSelect.addEventListener('change', async () => {
              try {
                await api.learning.updateAccessibilityReport(rep.id, statusSelect.value);
                showToast('Status do relato atualizado.');
              } catch (err) {
                showToast(err.message, true);
              }
            });

            row.append(info, statusSelect);
            a11yReportsListEl.append(row);
          }
        }
      }
    }

    if (glossaryCountEl) {
      glossaryCountEl.textContent = `${glossaryTerms.length} termos`;
    }
    if (glossaryListEl) {
      glossaryListEl.textContent = '';
      for (const term of glossaryTerms) {
        const row = document.createElement('div');
        row.className = 'flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-start';

        const info = document.createElement('div');
        const head = document.createElement('p');
        head.className = 'text-[13.5px] font-semibold text-ink contrast:text-hc-ink';
        head.textContent = `${term.term} (${term.slug})`;
        const def = document.createElement('p');
        def.className = 'mt-0.5 text-[12.5px] text-sub contrast:text-hc-sub';
        def.textContent = term.definition_plain;
        const status = document.createElement('p');
        status.className = 'mt-1 text-[11.5px] font-medium text-ink/80 contrast:text-hc-sub';
        status.textContent = term.libras_video_url ? `Libras: ${term.libras_video_url}` : `Libras: ${term.libras_status}`;
        info.append(head, def, status);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className =
          'btn-tactile shrink-0 cursor-pointer rounded-full border border-line px-3 py-1 text-[11.5px] font-medium text-[#9f1239] hover:border-[#9f1239]';
        delBtn.textContent = 'Remover';
        delBtn.addEventListener('click', async () => {
          try {
            await api.learning.deleteGlossaryTerm(term.id);
            showToast('Termo removido do glossário.');
            await refreshAll();
          } catch (err) {
            showToast(err.message, true);
          }
        });

        row.append(info, delBtn);
        glossaryListEl.append(row);
      }
    }
  }

  async function refreshAll() {
    const tasks = [
      api.courses.list({ includeHidden: true }),
      api.lessons.list({ includeHidden: true }),
      api.learning.adminMetrics().catch(() => null),
      api.learning.glossary().catch(() => ({ terms: [] })),
    ];
    if (currentUser.role === 'admin') {
      tasks.push(api.users.list());
    }
    const [coursesRes, lessonsRes, metricsRes, glossaryRes, usersRes] = await Promise.all(tasks);
    courses = coursesRes.courses;
    lessons = lessonsRes.lessons;
    pedagogicalMetrics = metricsRes;
    glossaryTerms = glossaryRes?.terms || [];
    allUsers = usersRes?.users || [];

    renderKPIs();
    renderSelects();
    renderCourses();
    renderLessons();
    renderInstructors();
    renderUsers();
    renderPedagogyAndGlossary();
  }

  // --- Inicialização e verificação de acesso (mutuamente exclusivo) ---
  async function bootAdmin() {
    showView(skeletonEl);
    let user;
    try {
      const res = await api.auth.me();
      user = res?.user ?? null;
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        showView(deniedEl);
      } else {
        if (errorMsgEl) {
          errorMsgEl.textContent = err?.message || 'Erro técnico ao verificar sessão.';
        }
        showView(errorEl);
      }
      return false;
    }

    if (!user || (user.role !== 'admin' && user.role !== 'instructor')) {
      showView(deniedEl);
      return false;
    }

    currentUser = user;

    if (currentUser.role !== 'admin') {
      document.getElementById('panel-role-pill').textContent = 'Painel do Professor';
      document.getElementById('panel-subtitle').textContent = `Olá, ${currentUser.name}! Gerencie suas trilhas, aulas e materiais complementares.`;
      document.querySelectorAll('[data-admin-only]').forEach((el) => {
        el.hidden = true;
        el.classList.add('hidden');
      });
      courseInstructorWrap.hidden = true;
      courseInstructorWrap.classList.add('hidden');
    }

    try {
      await refreshAll();
    } catch (err) {
      showToast(err?.message || 'Erro ao carregar os dados do painel. Tente recarregar a página.', true);
    }

    showView(panelEl);
    return true;
  }

  retryAdminBtn?.addEventListener('click', async () => {
    setButtonLoading(retryAdminBtn, true, 'Reconectando...');
    try {
      await bootAdmin();
    } finally {
      setButtonLoading(retryAdminBtn, false);
    }
  });
  const authorized = await bootAdmin();
  if (!authorized) {
    return;
  }

  // --- Listeners dos formulários ---
  resetCourseBtn.addEventListener('click', resetCourseForm);
  resetLessonBtn.addEventListener('click', resetLessonForm);
  resetInstructorBtn.addEventListener('click', resetInstructorForm);
  filterLessonsSelect.addEventListener('change', renderLessons);
  userSearchInput?.addEventListener('input', renderUsers);

  userRoleFilters.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRoleFilter = btn.getAttribute('data-role-filter') || '';
      userRoleFilters.forEach((b) => {
        const active = (b.getAttribute('data-role-filter') || '') === activeRoleFilter;
        b.className = active
          ? 'cursor-pointer rounded-full bg-ink px-3.5 py-1.5 text-[12.5px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas'
          : 'cursor-pointer rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[12.5px] font-medium text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
      });
      renderUsers();
    });
  });

  courseForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitBtn = courseForm.querySelector('button[type="submit"]');
    const id = courseForm.elements.id.value;
    const payload = {
      title: courseForm.elements.title.value,
      slug: courseForm.elements.slug.value,
      level: courseForm.elements.level.value,
      theme_color: courseForm.elements.theme_color.value,
      audio_url: courseForm.elements.audio_url.value,
      description: courseForm.elements.description.value,
      is_published: courseForm.elements.is_published.checked,
    };
    if (currentUser.role === 'admin') {
      payload.instructor_id = courseInstructorSelect.value ? Number.parseInt(courseInstructorSelect.value, 10) : null;
    }

    setButtonLoading(submitBtn, true, 'Salvando...');
    try {
      if (id) {
        await api.courses.update(id, payload);
        showToast('Curso atualizado com sucesso.');
      } else {
        await api.courses.create(payload);
        showToast('Curso criado com sucesso.');
      }
      resetCourseForm();
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  lessonForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitBtn = lessonForm.querySelector('button[type="submit"]');
    const id = lessonForm.elements.id.value;
    const payload = {
      course_id: Number.parseInt(lessonForm.elements.course_id.value, 10),
      title: lessonForm.elements.title.value,
      lesson_order: Number.parseInt(lessonForm.elements.lesson_order.value, 10),
      video_url: lessonForm.elements.video_url.value,
      audio_url: lessonForm.elements.audio_url.value,
      content: lessonForm.elements.content.value,
      code_example: lessonForm.elements.code_example.value,
      transcript: lessonForm.elements.transcript.value,
      is_published: lessonForm.elements.is_published.checked,
      resources: collectResourcesFromBuilder(),
    };

    setButtonLoading(submitBtn, true, 'Salvando...');
    try {
      if (id) {
        await api.lessons.update(id, payload);
        showToast('Aula atualizada com sucesso.');
      } else {
        await api.lessons.create(payload);
        showToast('Aula cadastrada com sucesso.');
      }
      resetLessonForm();
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  instructorForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitBtn = instructorForm.querySelector('button[type="submit"]');
    const id = instructorForm.elements.id.value;
    const payload = {
      name: instructorForm.elements.name.value,
      email: instructorForm.elements.email.value,
      role: 'instructor',
      specialty: instructorForm.elements.specialty.value,
      bio: instructorForm.elements.bio.value,
      is_active: instructorForm.elements.is_active.checked,
    };
    if (instructorForm.elements.password.value) {
      payload.password = instructorForm.elements.password.value;
    }

    setButtonLoading(submitBtn, true, 'Salvando...');
    try {
      if (id) {
        await api.users.update(id, payload);
        showToast('Professor atualizado com sucesso.');
      } else {
        await api.users.create(payload);
        showToast('Professor cadastrado com sucesso.');
      }
      resetInstructorForm();
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  userForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitBtn = userForm.querySelector('button[type="submit"]');
    const payload = {
      name: userForm.elements.name.value,
      email: userForm.elements.email.value,
      password: userForm.elements.password.value,
      role: userForm.elements.role.value,
    };
    setButtonLoading(submitBtn, true, 'Criando...');
    try {
      await api.users.create(payload);
      showToast('Usuário criado com sucesso.');
      userForm.reset();
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });

  glossaryForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submitBtn = glossaryForm.querySelector('button[type="submit"]');
    const payload = {
      slug: glossaryForm.elements.slug.value,
      term: glossaryForm.elements.term.value,
      python_keyword: glossaryForm.elements.python_keyword.value,
      definition_plain: glossaryForm.elements.definition_plain.value,
      example_code: glossaryForm.elements.example_code.value,
      libras_video_url: glossaryForm.elements.libras_video_url.value,
      libras_status: glossaryForm.elements.libras_status.value,
    };
    setButtonLoading(submitBtn, true, 'Salvando...');
    try {
      await api.learning.createGlossaryTerm(payload);
      showToast('Termo salvo no Glossário Bilíngue.');
      glossaryForm.reset();
      await refreshAll();
    } catch (err) {
      showToast(err.message, true);
    } finally {
      setButtonLoading(submitBtn, false);
    }
  });
});
