/**
 * Sistema de Movimento (Motion System) reutilizável do ABCode.
 * Prioriza GPU (transform/opacity), WCAG AAA (prefers-reduced-motion),
 * compatibilidade com bfcache e zero conteúdo preso invisível.
 */

import { initPageTransition } from './page-transition.js';

const buttonStateMap = new WeakMap();
const activeObservers = new WeakMap();

export function prefersReducedMotion(win = window) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

function normalizePathname(rawPath) {
  const path = String(rawPath || '/').split('?')[0].split('#')[0] || '/';
  if (path === '/' || path === '/index.html') {
    return '/home.html';
  }
  if (path === '/como-funciona') {
    return '/how-it-works.html';
  }
  if (path === '/aula.html') {
    return '/aula';
  }
  if (path === '/dashboard.html') {
    return '/dashboard';
  }
  if (path === '/admin.html') {
    return '/admin';
  }
  return path;
}

/**
 * Formata o nome do professor evitando prefixo duplicado ("Prof. Prof. Ana").
 */
export function formatInstructorLabel(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    return '';
  }
  return /^prof(?:a)?\.?\s+/i.test(trimmed) ? trimmed : `Prof. ${trimmed}`;
}

/**
 * Inicializa o menu hambúrguer mobile no cabeçalho com navegação por teclado.
 */
export function initMobileNav({ doc = document } = {}) {
  const toggleBtn = doc.querySelector('[data-mobile-nav-toggle]');
  const panel = doc.querySelector('[data-mobile-nav-panel]');
  if (!toggleBtn || !panel || toggleBtn.dataset.mobileNavBound === 'true') {
    return;
  }
  toggleBtn.dataset.mobileNavBound = 'true';

  const openIcon = toggleBtn.querySelector('[data-mobile-nav-icon="open"]');
  const closeIcon = toggleBtn.querySelector('[data-mobile-nav-icon="close"]');

  function setOpen(open) {
    panel.hidden = !open;
    panel.classList.toggle('hidden', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    toggleBtn.setAttribute('aria-label', open ? 'Fechar menu de navegação' : 'Abrir menu de navegação');
    openIcon?.classList.toggle('hidden', open);
    closeIcon?.classList.toggle('hidden', !open);
    if (open) {
      replayAnimation(panel, 'ab-tab-enter');
    }
  }

  toggleBtn.addEventListener('click', () => {
    const next = toggleBtn.getAttribute('aria-expanded') !== 'true';
    setOpen(next);
  });

  panel.querySelectorAll('a[href]').forEach((link) => {
    link.addEventListener('click', () => setOpen(false));
  });

  doc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggleBtn.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggleBtn.focus();
    }
  });

  doc.addEventListener('click', (event) => {
    if (
      toggleBtn.getAttribute('aria-expanded') === 'true' &&
      !panel.contains(event.target) &&
      !toggleBtn.contains(event.target)
    ) {
      setOpen(false);
    }
  });
}

/**
 * Destaca visualmente a barra lateral de acessibilidade (abrindo-a no mobile)
 * e opcionalmente foca um controle específico para demonstração interativa.
 */
export function highlightAccessibilityDock({ doc = document, win = window, action = '' } = {}) {
  const bar = doc.querySelector('[data-a11y-bar]');
  if (!bar) {
    return;
  }

  const mobileToggle = bar.querySelector('[data-a11y-mobile-toggle]');
  if (mobileToggle && !bar.classList.contains('is-open')) {
    bar.classList.add('is-open');
    mobileToggle.setAttribute('aria-expanded', 'true');
    mobileToggle.classList.add('is-active');
  }

  bar.classList.remove('a11y-dock-spotlight');
  void bar.offsetWidth;
  bar.classList.add('a11y-dock-spotlight');
  win.setTimeout(() => bar.classList.remove('a11y-dock-spotlight'), 1200);

  const targetBtn = action
    ? bar.querySelector(`[data-a11y-action="${action}"]`)
    : bar.querySelector('[data-a11y-action="toggle-contrast"]');
  if (targetBtn && typeof targetBtn.focus === 'function') {
    targetBtn.focus({ preventScroll: true });
  }
}

/**
 * Marca visual e semanticamente (`aria-current="page"`) o link ativo no cabeçalho.
 */
export function markActiveNavLinks({ doc = document, win = window } = {}) {
  const header = doc.getElementById('header');
  if (!header) {
    return;
  }
  const currentPath = normalizePathname(win?.location?.pathname);
  const links = header.querySelectorAll('a[href]');

  links.forEach((link) => {
    const href = link.getAttribute('href') || '';
    // Ignora logo e links puramente com âncora em outra seção quando na mesma página
    if (!href || href.startsWith('#') || link.querySelector('img')) {
      return;
    }
    const [rawPath, hashPart] = href.split('#');
    if (hashPart) {
      return;
    }
    const targetPath = normalizePathname(rawPath);
    const isMatch =
      targetPath === currentPath ||
      (targetPath === '/aula' && currentPath.startsWith('/pags_cursos/'));

    if (isMatch) {
      link.setAttribute('aria-current', 'page');
      link.classList.add('nav-link-active');
    } else if (link.getAttribute('aria-current') === 'page') {
      link.removeAttribute('aria-current');
      link.classList.remove('nav-link-active');
    }
  });
}

/**
 * Fallback leve de entrada (~220ms) para navegadores sem suporte à
 * Cross-Document View Transitions API, compatível com `pageshow` / `bfcache`.
 */
export function initPageTransitionFallback({ doc = document, win = window } = {}) {
  const main = doc.querySelector('main');
  if (!main) {
    return;
  }

  const supportsCrossDocVT = typeof win !== 'undefined' && 'CSSViewTransitionRule' in win;

  function triggerFadeIn() {
    if (prefersReducedMotion(win)) {
      main.classList.remove('ab-page-enter');
      return;
    }
    main.classList.remove('ab-page-enter');
    // Força reflow leve para reiniciar animação apenas quando necessário
    void main.offsetWidth;
    main.classList.add('ab-page-enter');
    const clear = () => main.classList.remove('ab-page-enter');
    main.addEventListener('animationend', clear, { once: true });
    win.setTimeout(clear, 320);
  }

  if (!supportsCrossDocVT) {
    triggerFadeIn();
  }

  win.addEventListener('pageshow', (event) => {
    main.style.opacity = '';
    main.classList.remove('ab-page-enter');
    if (event?.persisted && !supportsCrossDocVT && !prefersReducedMotion(win)) {
      triggerFadeIn();
    }
  });
}

function finalizeReveal(el, delayMs, win) {
  if (el.classList.contains('is-revealed')) {
    return;
  }
  const safeDelay = Math.max(0, Math.min(360, delayMs));
  if (safeDelay > 0) {
    el.style.setProperty('--reveal-delay', `${safeDelay}ms`);
  } else {
    el.style.removeProperty('--reveal-delay');
  }

  el.classList.add('is-revealing');
  el.classList.add('is-revealed');

  const cleanup = () => {
    el.classList.remove('is-revealing');
    el.style.removeProperty('--reveal-delay');
  };

  win.setTimeout(cleanup, 480 + safeDelay);
}

/**
 * Observa elementos `[data-reveal]` dentro de `root` com IntersectionObserver,
 * aplicando stagger curto (55ms-65ms) e garantindo que itens acima da dobra ou
 * já rolados fiquem visíveis imediatamente.
 */
export function observeReveals(root = document, { doc = document, win = window } = {}) {
  const targets = [];
  if (root instanceof Element && root.hasAttribute('data-reveal')) {
    targets.push(root);
  }
  if (root?.querySelectorAll) {
    root.querySelectorAll('[data-reveal]').forEach((el) => targets.push(el));
  }

  if (targets.length === 0) {
    return;
  }

  const reduced = prefersReducedMotion(win);
  const hasIO = typeof win?.IntersectionObserver === 'function';

  if (reduced || !hasIO) {
    targets.forEach((el) => {
      el.classList.add('is-revealed');
      el.classList.remove('is-revealing');
      el.style.removeProperty('--reveal-delay');
    });
    return;
  }

  doc.documentElement.classList.add('js-motion-ready');

  let observer = activeObservers.get(doc);
  if (!observer) {
    observer = new win.IntersectionObserver(
      (entries, io) => {
        const visibleEntries = entries.filter((entry) => entry.isIntersecting);
        visibleEntries.forEach((entry, idx) => {
          const el = entry.target;
          const explicitIndex = Number.parseInt(el.getAttribute('data-reveal-index') || '', 10);
          const staggerStep = Number.isFinite(explicitIndex) ? explicitIndex : idx;
          finalizeReveal(el, staggerStep * 60, win);
          io.unobserve(el);
        });
      },
      {
        threshold: 0.08,
        rootMargin: '0px 0px -24px 0px',
      },
    );
    activeObservers.set(doc, observer);
  }

  const viewportH = win.innerHeight || 800;
  let immediateStagger = 0;

  targets.forEach((el) => {
    if (el.classList.contains('is-revealed')) {
      return;
    }

    // Se estiver dentro de uma aba/seção oculta, observa para revelar assim que ficar visível
    if (el.closest('[hidden], .hidden')) {
      observer.observe(el);
      return;
    }

    const rect = el.getBoundingClientRect();
    const isAboveFold = rect.top <= viewportH * 0.96 && rect.bottom >= 0;
    const isScrolledPast = rect.bottom < 0;

    if (isScrolledPast) {
      el.classList.add('is-revealed');
      return;
    }

    if (isAboveFold) {
      const mode = el.getAttribute('data-reveal');
      if (mode === 'immediate') {
        el.classList.add('is-revealed');
      } else {
        const delay = Math.min(immediateStagger * 55, 220);
        immediateStagger += 1;
        win.requestAnimationFrame(() => finalizeReveal(el, delay, win));
      }
      return;
    }

    observer.observe(el);
  });
}

/**
 * Garante revelação fluida de elementos `[data-reveal]` dentro de um contêiner
 * que acabou de ficar visível (ex.: troca de abas no Admin ou carregamento da API).
 */
export function revealWithin(container, { doc = document, win = window } = {}) {
  if (!container) {
    return;
  }
  const elements = container.querySelectorAll('[data-reveal]:not(.is-revealed)');
  if (elements.length === 0) {
    return;
  }
  if (prefersReducedMotion(win)) {
    elements.forEach((el) => el.classList.add('is-revealed'));
    return;
  }
  observeReveals(container, { doc, win });
}

/**
 * Alterna estado de carregamento com spinner leve dentro de botões de ação,
 * evitando cliques duplos e preservando acessibilidade (`aria-busy`).
 */
export function setButtonLoading(button, isLoading, loadingText = '') {
  if (!button) {
    return;
  }

  if (isLoading) {
    if (!buttonStateMap.has(button)) {
      buttonStateMap.set(button, {
        nodes: Array.from(button.childNodes).map((node) => node.cloneNode(true)),
        text: button.textContent?.trim() || '',
      });
    }
    const saved = buttonStateMap.get(button);
    const label = loadingText || saved.text || 'Carregando...';

    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    button.textContent = '';

    const wrap = button.ownerDocument.createElement('span');
    wrap.className = 'inline-flex items-center justify-center gap-2';

    const spinner = button.ownerDocument.createElement('span');
    spinner.className = 'btn-spinner';
    spinner.setAttribute('aria-hidden', 'true');

    const textSpan = button.ownerDocument.createElement('span');
    textSpan.textContent = label;

    wrap.append(spinner, textSpan);
    button.append(wrap);
    return;
  }

  const saved = buttonStateMap.get(button);
  button.disabled = false;
  button.removeAttribute('aria-busy');

  if (saved) {
    button.textContent = '';
    saved.nodes.forEach((node) => button.append(node.cloneNode(true)));
    buttonStateMap.delete(button);
  }
}

/**
 * Exibe Toast flutuante animado no canto inferior direito com `role="status"`
 * e `aria-live="polite"`, compatível com Alto Contraste e Dislexia.
 */
export function showFloatingToast(
  message,
  { type = 'success', duration = 3800, doc = document, win = window } = {},
) {
  if (!message || !doc?.body) {
    return null;
  }

  let container = doc.querySelector('[data-toast-container]');
  if (!container) {
    container = doc.createElement('div');
    container.setAttribute('data-toast-container', '');
    container.setAttribute('aria-live', 'polite');
    container.setAttribute('aria-atomic', 'false');
    container.className = 'ab-toast-container';
    doc.body.append(container);
  }

  const toneClass =
    type === 'error'
      ? 'ab-toast-error'
      : type === 'info'
        ? 'ab-toast-info'
        : 'ab-toast-success';

  const iconSymbol = type === 'error' ? '!' : type === 'info' ? 'i' : '✓';

  const toast = doc.createElement('div');
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
  toast.className = `ab-toast ${toneClass}`;

  const icon = doc.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.className =
    'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-current/12 text-[11px] font-bold';
  icon.textContent = iconSymbol;

  const text = doc.createElement('span');
  text.className = 'flex-1';
  text.textContent = String(message);

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'Fechar notificação');
  closeBtn.className =
    'ml-1 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[14px] leading-none opacity-70 transition-opacity hover:opacity-100';
  closeBtn.textContent = '×';

  let dismissed = false;
  let timerId = 0;

  function dismiss() {
    if (dismissed) {
      return;
    }
    dismissed = true;
    if (timerId) {
      win.clearTimeout(timerId);
    }
    if (prefersReducedMotion(win)) {
      toast.remove();
      return;
    }
    toast.classList.add('ab-toast-leaving');
    win.setTimeout(() => toast.remove(), 190);
  }

  closeBtn.addEventListener('click', dismiss);
  toast.append(icon, text, closeBtn);

  // Limita a pilha para manter legibilidade limpa
  while (container.children.length >= 3) {
    container.firstElementChild?.remove();
  }

  container.append(toast);

  if (duration > 0) {
    timerId = win.setTimeout(dismiss, duration);
  }

  return Object.freeze({ element: toast, dismiss });
}

/**
 * Reinicia uma classe de animação CSS de forma limpa em trocas de aba/aula.
 */
export function replayAnimation(el, className, { win = window } = {}) {
  if (!el || prefersReducedMotion(win)) {
    return;
  }
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

/**
 * Anima a remoção suave de um item dinâmico antes de retirá-lo do DOM.
 */
export function animateRowRemoval(rowEl, { win = window } = {}) {
  if (!rowEl) {
    return;
  }
  if (prefersReducedMotion(win)) {
    rowEl.remove();
    return;
  }
  rowEl.classList.add('ab-row-exit');
  win.setTimeout(() => rowEl.remove(), 170);
}

/**
 * Exibe badge flutuante `+50 XP` acima de um elemento âncora ao concluir aula.
 */
export function spawnXpFloat(anchorEl, text = '+50 XP', { doc = document, win = window } = {}) {
  if (!anchorEl || prefersReducedMotion(win)) {
    return;
  }
  const host = anchorEl.parentElement || anchorEl;
  if (win.getComputedStyle(host).position === 'static') {
    host.style.position = 'relative';
  }
  const badge = doc.createElement('span');
  badge.className = 'ab-xp-float';
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = text;
  host.append(badge);
  win.setTimeout(() => badge.remove(), 980);
}

/**
 * Botão flutuante independente "Voltar ao topo" no canto inferior direito.
 * Aparece suavemente ao rolar a página e respeita prefers-reduced-motion.
 */
export function initBackToTop({ doc = document, win = window, threshold = 260 } = {}) {
  if (!doc?.body || doc.querySelector('[data-back-to-top]')) {
    return null;
  }

  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.setAttribute('data-back-to-top', '');
  btn.setAttribute('aria-label', 'Voltar ao topo da página');
  btn.setAttribute('title', 'Voltar ao topo');
  btn.setAttribute('aria-hidden', 'true');
  btn.tabIndex = -1;
  btn.className = 'ab-back-to-top';

  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '18');
  svg.setAttribute('height', '18');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const path = doc.createElementNS(svgNS, 'path');
  path.setAttribute('d', 'M12 19V5M5 12l7-7 7 7');
  svg.append(path);
  btn.append(svg);

  function updateVisibility() {
    const scrollY = win.scrollY ?? doc.documentElement?.scrollTop ?? 0;
    const visible = scrollY > threshold;
    btn.classList.toggle('is-visible', visible);
    btn.setAttribute('aria-hidden', String(!visible));
    btn.tabIndex = visible ? 0 : -1;
  }

  btn.addEventListener('click', () => {
    const behavior = prefersReducedMotion(win) ? 'auto' : 'smooth';
    if (typeof win.scrollTo === 'function') {
      win.scrollTo({ top: 0, behavior });
    }
  });

  doc.body.append(btn);
  updateVisibility();
  win.addEventListener('scroll', updateVisibility, { passive: true });

  return Object.freeze({
    button: btn,
    updateVisibility,
    destroy() {
      win.removeEventListener('scroll', updateVisibility);
      btn.remove();
    },
  });
}

/**
 * Inicializa todos os comportamentos globais do Motion System.
 */
export function initMotion({ doc = document, win = window } = {}) {
  const main = doc.querySelector('main');
  if (main) {
    if (!main.id) {
      main.id = 'main-content';
    }
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
    }
  }
  initPageTransition({ doc, win });
  initMobileNav({ doc });
  initBackToTop({ doc, win });
  markActiveNavLinks({ doc, win });
  observeReveals(doc, { doc, win });

  // Botões declarativos para testar/destacar a barra de acessibilidade
  doc.querySelectorAll('[data-highlight-a11y-dock]').forEach((btn) => {
    if (btn.dataset.a11ySpotlightBound === 'true') {
      return;
    }
    btn.dataset.a11ySpotlightBound = 'true';
    btn.addEventListener('click', () => {
      const action = btn.getAttribute('data-highlight-a11y-dock') || '';
      highlightAccessibilityDock({ doc, win, action });
    });
  });
}
