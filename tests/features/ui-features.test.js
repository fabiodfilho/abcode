import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '../../client/src/config/constants.js';
import { initAccessibility } from '../../client/src/features/accessibility.js';
import { initCoursePage } from '../../client/src/features/course-renderer.js';
import { initHeaderAuth } from '../../client/src/features/header-auth.js';
import { createCourseProgressService } from '../../client/src/services/course-progress.js';
import { createStorageAdapter } from '../../client/src/services/storage.js';

describe('initAccessibility', () => {
  it('alterna tema claro/escuro, persiste estado e limita escala da fonte', () => {
    document.documentElement.className = '';
    document.body.className = '';
    document.body.innerHTML = `
      <div data-a11y-bar>
        <button data-a11y-mobile-toggle aria-expanded="false"></button>
        <button data-a11y-action="increase-font"></button>
        <span data-a11y-zoom-badge class="hidden">100%</span>
        <button data-a11y-action="decrease-font"></button>
        <button data-a11y-action="toggle-contrast" aria-pressed="false"></button>
        <button data-a11y-action="toggle-dyslexia" aria-pressed="false"></button>
        <button data-a11y-action="read"></button>
        <button data-a11y-action="pause" class="hidden"></button>
        <button data-a11y-action="resume" class="hidden"></button>
      </div>
      <p style="font-size: 16px">Texto de teste</p>
    `;

    const storage = createStorageAdapter(null);
    const controller = initAccessibility({ doc: document, win: window, storage });

    expect(controller.getTheme()).toBe('dark');

    const contrastBtn = document.querySelector('[data-a11y-action="toggle-contrast"]');
    contrastBtn.click();
    expect(document.body.classList.contains('light-theme')).toBe(true);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);
    expect(contrastBtn.getAttribute('aria-pressed')).toBe('true');
    expect(contrastBtn.classList.contains('is-active')).toBe(true);
    expect(storage.getItem(STORAGE_KEYS.THEME_LIGHT)).toBe('true');

    const incBtn = document.querySelector('[data-a11y-action="increase-font"]');
    for (let i = 0; i < 15; i += 1) {
      incBtn.click();
    }
    const finalSize = Number.parseFloat(document.querySelector('p').style.fontSize);
    expect(finalSize).toBeGreaterThan(16);
    expect(finalSize).toBeLessThanOrEqual(16 * 1.6 + 0.1);
    expect(incBtn.disabled).toBe(true);
    expect(document.querySelector('[data-a11y-zoom-badge]').classList.contains('hidden')).toBe(false);

    const mobileToggle = document.querySelector('[data-a11y-mobile-toggle]');
    mobileToggle.click();
    expect(document.querySelector('[data-a11y-bar]').classList.contains('is-open')).toBe(true);
    expect(mobileToggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('retorna exatamente a 100% (sem ficar preso em 99%) ao clicar A+ e depois A-', () => {
    document.body.innerHTML = `
      <div data-a11y-bar>
        <button data-a11y-action="increase-font"></button>
        <span data-a11y-zoom-badge class="hidden">100%</span>
        <button data-a11y-action="decrease-font"></button>
      </div>
      <p style="font-size: 16px">Texto</p>
    `;

    const storage = createStorageAdapter(null);
    storage.setItem('abcode:fontRatio', '0.99');
    initAccessibility({ doc: document, win: window, storage });

    const badge = document.querySelector('[data-a11y-zoom-badge]');
    expect(badge.textContent).toBe('100%');
    expect(badge.classList.contains('hidden')).toBe(true);

    document.querySelector('[data-a11y-action="increase-font"]').click();
    expect(badge.textContent).toBe('110%');

    document.querySelector('[data-a11y-action="decrease-font"]').click();
    expect(badge.textContent).toBe('100%');
    expect(badge.classList.contains('hidden')).toBe(true);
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
