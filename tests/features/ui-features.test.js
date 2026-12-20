import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../../client/src/config/constants.js';
import { initAccessibility } from '../../client/src/features/accessibility.js';
import { initCoursePage } from '../../client/src/features/course-renderer.js';
import { initHeaderAuth } from '../../client/src/features/header-auth.js';
import { createCourseProgressService } from '../../client/src/services/course-progress.js';
import { createStorageAdapter } from '../../client/src/services/storage.js';

describe('initAccessibility', () => {
  it('alterna tema claro/escuro, persiste estado e limita escala da fonte', () => {
    document.body.className = '';
    document.body.innerHTML = `
      <div data-a11y-bar>
        <button data-a11y-action="increase-font"></button>
        <button data-a11y-action="decrease-font"></button>
        <button data-a11y-action="toggle-contrast" aria-pressed="false"></button>
        <button data-a11y-action="read"></button>
        <button data-a11y-action="pause" class="hidden"></button>
        <button data-a11y-action="resume" class="hidden"></button>
      </div>
      <p style="font-size: 16px">Texto de teste</p>
    `;

    const storage = createStorageAdapter(null);
    const controller = initAccessibility({ doc: document, win: window, storage });

    expect(controller.getTheme()).toBe('dark');

    document.querySelector('[data-a11y-action="toggle-contrast"]').click();
    expect(document.body.classList.contains('light-theme')).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.THEME_LIGHT)).toBe('true');

    for (let i = 0; i < 15; i += 1) {
      document.querySelector('[data-a11y-action="increase-font"]').click();
    }
    const finalSize = Number.parseFloat(document.querySelector('p').style.fontSize);
    expect(finalSize).toBeGreaterThan(16);
    expect(finalSize).toBeLessThanOrEqual(16 * 1.6 + 0.1);
  });
});

describe('initCoursePage', () => {
  it('renderiza curso solicitado, cria checkboxes, barra de progresso e notifica conclusão', () => {
    document.body.innerHTML = `
      <main data-course="sql">
        <div id="descricao-curso"></div>
        <section id="dados-curso"></section>
        <section id="modulos-curso"></section>
      </main>
    `;

    const progress = createCourseProgressService(createStorageAdapter(null));
    const notify = vi.fn();

    const course = initCoursePage({ doc: document, search: '', progress, notify, delayMs: 0 });

    expect(course.slug).toBe('sql');
    expect(document.querySelector('#descricao-curso').textContent).toContain('SQL');
    expect(document.querySelector('#modulos-curso').textContent).toContain('Bancos de Dados Relacionais');

    const firstCheckbox = document.querySelector('#modulo-0');
    expect(firstCheckbox).not.toBeNull();
    firstCheckbox.checked = true;
    firstCheckbox.dispatchEvent(new Event('change'));

    expect(progress.isModuleCompleted(course.titulo, 0)).toBe(true);
    expect(document.querySelector('#modulos-curso').textContent).toContain('1 de 7 módulos');
    expect(notify).toHaveBeenCalledTimes(1);
  });
});

describe('initHeaderAuth', () => {
  it('oculta tanto Entrar quanto Cadastrar quando autenticado e exibe bloco do usuário', async () => {
    document.body.innerHTML = `
      <nav>
        <a href="/login.html" data-auth-guest>Entrar</a>
        <a href="/cadastrar.html" data-auth-guest class="inline-flex">Cadastrar</a>
        <div data-auth-user class="hidden"></div>
      </nav>
    `;

    await initHeaderAuth({
      doc: document,
      authApi: {
        me: async () => ({ user: { name: 'Administrador ABCode', role: 'admin', xp: 250 } }),
        logout: async () => ({}),
      },
    });

    const guests = document.querySelectorAll('[data-auth-guest]');
    guests.forEach((el) => {
      expect(el.hidden).toBe(true);
      expect(el.classList.contains('hidden')).toBe(true);
    });

    const userSlot = document.querySelector('[data-auth-user]');
    expect(userSlot.hidden).toBe(false);
    expect(userSlot.classList.contains('hidden')).toBe(false);
    expect(userSlot.textContent).toContain('Administrador · 250 XP');
    expect(userSlot.textContent).toContain('Admin');
  });
});
