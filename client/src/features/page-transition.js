/**
 * Orquestrador de Transição de Páginas MPA do ABCode.
 * Trabalha em conjunto com a Cross-Document View Transitions API para garantir
 * transições fluidas, perceptíveis e sem piscada branca em todos os navegadores,
 * com barra de progresso ultrafina no topo e proteção completa para bfcache (`pageshow`).
 */

const NAV_FLAG_KEY = 'abcode:nav-transition';
const EXIT_DURATION_MS = 180;
const ENTER_DURATION_MS = 300;
const initializedDocs = new WeakSet();

function isReducedMotion(win = window) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

export function isInternalNavigationLink(anchor, win = window) {
  if (!anchor) {
    return null;
  }

  const rawHref = anchor.getAttribute('href');
  if (!rawHref) {
    return null;
  }

  const trimmed = rawHref.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    /^(mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)
  ) {
    return null;
  }

  const target = (anchor.getAttribute('target') || '').trim().toLowerCase();
  if (target && target !== '_self') {
    return null;
  }

  if (anchor.hasAttribute('download') || anchor.hasAttribute('data-no-transition')) {
    return null;
  }

  try {
    const currentUrl = new URL(win.location.href);
    const nextUrl = new URL(trimmed, currentUrl.href);

    if (nextUrl.origin !== currentUrl.origin) {
      return null;
    }
    if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') {
      return null;
    }

    // Âncora dentro da mesma página: deixa o scroll suave nativo atuar
    if (
      nextUrl.pathname === currentUrl.pathname &&
      nextUrl.search === currentUrl.search
    ) {
      return null;
    }

    return nextUrl.href;
  } catch {
    return null;
  }
}

function ensureProgressBar(doc) {
  let bar = doc.getElementById('ab-page-progress');
  if (!bar && doc.body) {
    bar = doc.createElement('div');
    bar.id = 'ab-page-progress';
    bar.className = 'ab-page-progress';
    bar.setAttribute('aria-hidden', 'true');
    doc.body.append(bar);
  }
  return bar;
}

export function initPageTransition({
  doc = document,
  win = window,
  navigate = (url) => {
    win.location.assign(url);
  },
} = {}) {
  if (!doc || initializedDocs.has(doc)) {
    return null;
  }
  initializedDocs.add(doc);

  const main = doc.querySelector('main');
  let isNavigating = false;
  let navTimer = 0;

  function clearTransitionState() {
    isNavigating = false;
    if (navTimer) {
      win.clearTimeout(navTimer);
      navTimer = 0;
    }
    doc.documentElement.classList.remove('ab-nav-arriving');
    if (main) {
      main.classList.remove('ab-page-leaving', 'ab-page-entering');
      main.style.opacity = '';
    }
    const bar = doc.getElementById('ab-page-progress');
    if (bar) {
      bar.classList.remove('is-active', 'is-finishing');
    }
  }

  function playArrivalAnimation() {
    let hadNavFlag = false;
    try {
      if (win.sessionStorage?.getItem(NAV_FLAG_KEY) === '1') {
        hadNavFlag = true;
        win.sessionStorage.removeItem(NAV_FLAG_KEY);
      }
    } catch {
      /* sessionStorage indisponível */
    }

    doc.documentElement.classList.remove('ab-nav-arriving');

    if (!main || isReducedMotion(win)) {
      return;
    }

    // Se veio de transição iniciada pelo orquestrador, finaliza a barra no topo suavemente
    if (hadNavFlag) {
      const bar = ensureProgressBar(doc);
      if (bar) {
        bar.classList.add('is-active', 'is-finishing');
        win.setTimeout(() => {
          bar.classList.remove('is-active', 'is-finishing');
        }, 260);
      }
    }

    main.classList.remove('ab-page-leaving', 'ab-page-entering');
    void main.offsetWidth;
    main.classList.add('ab-page-entering');

    const cleanup = () => main.classList.remove('ab-page-entering');
    win.setTimeout(cleanup, ENTER_DURATION_MS + 40);
  }

  function handleClick(event) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const anchor = event.target?.closest?.('a[href]');
    const targetHref = isInternalNavigationLink(anchor, win);
    if (!targetHref) {
      return;
    }

    // Respeita prefers-reduced-motion sem atrasar nem bloquear navegação
    if (isReducedMotion(win)) {
      return;
    }

    if (isNavigating) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    isNavigating = true;

    try {
      win.sessionStorage?.setItem(NAV_FLAG_KEY, '1');
    } catch {
      /* sessionStorage indisponível */
    }

    const bar = ensureProgressBar(doc);
    if (bar) {
      bar.classList.remove('is-finishing');
      void bar.offsetWidth;
      bar.classList.add('is-active');
    }

    if (main) {
      main.classList.remove('ab-page-entering');
      main.classList.add('ab-page-leaving');
    }

    navTimer = win.setTimeout(() => {
      navigate(targetHref);
    }, EXIT_DURATION_MS);
  }

  function handlePageShow(event) {
    if (event?.persisted) {
      clearTransitionState();
      return;
    }
    if (isNavigating) {
      clearTransitionState();
    }
  }

  doc.addEventListener('click', handleClick);
  win.addEventListener('pageshow', handlePageShow);

  playArrivalAnimation();

  return Object.freeze({
    clearTransitionState,
    destroy() {
      clearTransitionState();
      doc.removeEventListener('click', handleClick);
      win.removeEventListener('pageshow', handlePageShow);
      initializedDocs.delete(doc);
    },
  });
}
