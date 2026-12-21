import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  animateRowRemoval,
  formatInstructorLabel,
  highlightAccessibilityDock,
  initBackToTop,
  initMobileNav,
  initPageTransitionFallback,
  markActiveNavLinks,
  observeReveals,
  revealWithin,
  setButtonLoading,
  showFloatingToast,
  spawnXpFloat,
} from '../../client/src/features/motion.js';

describe('motion system', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = '';
  });

  it('revela todos os elementos imediatamente quando prefers-reduced-motion está ativo', () => {
    document.body.innerHTML = `
      <div data-reveal id="card-1">Card 1</div>
      <div data-reveal id="card-2">Card 2</div>
    `;

    const mockWin = {
      matchMedia: vi.fn(() => ({ matches: true })),
      IntersectionObserver: vi.fn(),
      innerHeight: 800,
      setTimeout: window.setTimeout.bind(window),
      requestAnimationFrame: (cb) => cb(),
    };

    observeReveals(document, { doc: document, win: mockWin });

    expect(document.documentElement.classList.contains('js-motion-ready')).toBe(false);
    expect(document.getElementById('card-1').classList.contains('is-revealed')).toBe(true);
    expect(document.getElementById('card-2').classList.contains('is-revealed')).toBe(true);
    expect(mockWin.IntersectionObserver).not.toHaveBeenCalled();
  });

  it('revela itens acima da dobra e itens já rolados, observando apenas itens abaixo da dobra', () => {
    document.body.innerHTML = `
      <div data-reveal id="past">Já rolado</div>
      <div data-reveal id="fold">Na dobra</div>
      <div data-reveal id="below">Abaixo</div>
      <div class="hidden" id="tab-panel"><div data-reveal id="in-tab">Em aba oculta</div></div>
    `;

    const past = document.getElementById('past');
    const fold = document.getElementById('fold');
    const below = document.getElementById('below');
    const inTab = document.getElementById('in-tab');

    past.getBoundingClientRect = () => ({ top: -300, bottom: -100 });
    fold.getBoundingClientRect = () => ({ top: 100, bottom: 250 });
    below.getBoundingClientRect = () => ({ top: 1400, bottom: 1600 });
    inTab.getBoundingClientRect = () => ({ top: 0, bottom: 0 });

    const observed = [];
    let ioCallback = null;
    class MockIO {
      constructor(cb) {
        ioCallback = cb;
      }
      observe(el) {
        observed.push(el);
      }
      unobserve = vi.fn();
    }

    const mockWin = {
      matchMedia: vi.fn(() => ({ matches: false })),
      IntersectionObserver: MockIO,
      innerHeight: 800,
      setTimeout: window.setTimeout.bind(window),
      requestAnimationFrame: (cb) => cb(),
    };

    observeReveals(document, { doc: document, win: mockWin });

    expect(document.documentElement.classList.contains('js-motion-ready')).toBe(true);
    expect(past.classList.contains('is-revealed')).toBe(true);
    expect(fold.classList.contains('is-revealed')).toBe(true);
    expect(below.classList.contains('is-revealed')).toBe(false);
    expect(observed).toContain(below);
    expect(observed).toContain(inTab);

    // Simula entrada na viewport do card abaixo
    ioCallback([{ isIntersecting: true, target: below }], { unobserve: vi.fn() });
    expect(below.classList.contains('is-revealed')).toBe(true);

    // Simula troca de aba revelando conteúdo interno
    const tabPanel = document.getElementById('tab-panel');
    tabPanel.classList.remove('hidden');
    inTab.getBoundingClientRect = () => ({ top: 120, bottom: 260 });
    revealWithin(tabPanel, { doc: document, win: mockWin });
    expect(inTab.classList.contains('is-revealed')).toBe(true);
  });

  it('alterna spinner de carregamento no botão preservando texto original e evitando clique duplo', () => {
    document.body.innerHTML = `<button type="submit" id="save-btn">Salvar curso</button>`;
    const btn = document.getElementById('save-btn');

    setButtonLoading(btn, true, 'Salvando...');
    expect(btn.disabled).toBe(true);
    expect(btn.getAttribute('aria-busy')).toBe('true');
    expect(btn.querySelector('.btn-spinner')).not.toBeNull();
    expect(btn.textContent).toContain('Salvando...');

    setButtonLoading(btn, false);
    expect(btn.disabled).toBe(false);
    expect(btn.hasAttribute('aria-busy')).toBe(false);
    expect(btn.querySelector('.btn-spinner')).toBeNull();
    expect(btn.textContent).toBe('Salvar curso');
  });

  it('renderiza toast flutuante acessível com role="status" e aria-live="polite"', () => {
    const toast = showFloatingToast('Curso publicado com sucesso!', {
      type: 'success',
      duration: 0,
      doc: document,
      win: window,
    });

    const container = document.querySelector('[data-toast-container]');
    expect(container).not.toBeNull();
    expect(container.getAttribute('aria-live')).toBe('polite');
    expect(toast.element.getAttribute('role')).toBe('status');
    expect(toast.element.textContent).toContain('Curso publicado com sucesso!');

    toast.dismiss();
  });

  it('marca o link de navegação ativo com aria-current="page"', () => {
    document.body.innerHTML = `
      <header id="header">
        <nav>
          <a href="/home.html"><img src="/logo.svg" alt="ABCode" /></a>
          <a href="/how-it-works.html" id="link-how">Como Funciona</a>
          <a href="/aula?curso=python" id="link-aula">Sala de Aula</a>
          <a href="/dashboard" id="link-dash">Dashboard</a>
        </nav>
      </header>
    `;

    markActiveNavLinks({ doc: document, win: { location: { pathname: '/dashboard.html' } } });

    expect(document.getElementById('link-dash').getAttribute('aria-current')).toBe('page');
    expect(document.getElementById('link-how').hasAttribute('aria-current')).toBe(false);
  });

  it('garante visibilidade do main em navegação bfcache (pageshow) e animação de saída/XP', () => {
    document.body.innerHTML = `<main><div id="row">Item</div><span class="cta-glow"><button id="done">Concluir</button></span></main>`;
    const main = document.querySelector('main');
    initPageTransitionFallback({ doc: document, win: window });

    const event = new Event('pageshow');
    Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event);
    expect(main.style.opacity).toBe('');

    const reducedWin = {
      matchMedia: () => ({ matches: true }),
      getComputedStyle: window.getComputedStyle.bind(window),
      setTimeout: window.setTimeout.bind(window),
    };
    const row = document.getElementById('row');
    animateRowRemoval(row, { win: reducedWin });
    expect(document.getElementById('row')).toBeNull();

    spawnXpFloat(document.getElementById('done'), '+50 XP', { doc: document, win: reducedWin });
    expect(document.querySelector('.ab-xp-float')).toBeNull();
  });

  it('evita prefixo duplicado "Prof. Prof." em nomes de professores', () => {
    expect(formatInstructorLabel('Ana Souza')).toBe('Prof. Ana Souza');
    expect(formatInstructorLabel('Prof. Ana Souza')).toBe('Prof. Ana Souza');
    expect(formatInstructorLabel('Profa. Carla Mendes')).toBe('Profa. Carla Mendes');
    expect(formatInstructorLabel('   ')).toBe('');
  });

  it('normaliza /como-funciona para marcar o link ativo e alterna menu mobile por clique e Escape', () => {
    document.body.innerHTML = `
      <header id="header">
        <nav>
          <a href="/como-funciona" id="nav-how">Como Funciona</a>
          <button data-mobile-nav-toggle aria-expanded="false"></button>
        </nav>
        <div id="mobile-nav-panel" data-mobile-nav-panel hidden class="hidden">
          <a href="/como-funciona" id="mobile-how">Como Funciona</a>
        </div>
      </header>
      <div data-a11y-bar>
        <button data-a11y-mobile-toggle aria-expanded="false"></button>
        <button data-a11y-action="toggle-contrast"></button>
      </div>
    `;

    markActiveNavLinks({ doc: document, win: { location: { pathname: '/como-funciona' } } });
    expect(document.getElementById('nav-how').getAttribute('aria-current')).toBe('page');
    expect(document.getElementById('mobile-how').getAttribute('aria-current')).toBe('page');

    initMobileNav({ doc: document });
    const toggle = document.querySelector('[data-mobile-nav-toggle]');
    const panel = document.querySelector('[data-mobile-nav-panel]');
    toggle.click();
    expect(panel.hidden).toBe(false);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    highlightAccessibilityDock({ doc: document, win: window, action: 'toggle-contrast' });
    expect(document.querySelector('[data-a11y-bar]').classList.contains('is-open')).toBe(true);
  });

  it('exibe botão independente "Voltar ao topo" ao rolar e sobe suavemente ao clicar', () => {
    const scrollTo = vi.fn();
    let currentY = 0;
    const listeners = new Map();
    const mockWin = {
      get scrollY() {
        return currentY;
      },
      scrollTo,
      matchMedia: () => ({ matches: false }),
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name) => listeners.delete(name),
    };

    const controller = initBackToTop({ doc: document, win: mockWin, threshold: 200 });
    expect(controller.button.classList.contains('is-visible')).toBe(false);
    expect(controller.button.tabIndex).toBe(-1);

    currentY = 420;
    listeners.get('scroll')?.();
    expect(controller.button.classList.contains('is-visible')).toBe(true);
    expect(controller.button.tabIndex).toBe(0);

    controller.button.click();
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    controller.destroy();
    expect(document.querySelector('[data-back-to-top]')).toBeNull();
  });
});
