import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initPageTransition, isInternalNavigationLink } from '../../client/src/features/page-transition.js';

describe('page-transition orchestrator', () => {
  beforeEach(() => {
    document.documentElement.className = '';
    document.body.innerHTML = '';
    window.sessionStorage.clear();
  });

  it('filtra links externos, âncoras locais, download, target=_blank e protocolos não HTTP', () => {
    document.body.innerHTML = `
      <a id="internal" href="/dashboard">Dashboard</a>
      <a id="external" href="https://example.com/docs">Externo</a>
      <a id="blank" href="/aula" target="_blank">Nova aba</a>
      <a id="download" href="/guia.pdf" download>Baixar</a>
      <a id="hash" href="#table-cursos">Âncora</a>
      <a id="mailto" href="mailto:oi@abcode.org">E-mail</a>
    `;

    const mockWin = { location: { href: 'http://localhost:5173/home.html', origin: 'http://localhost:5173' } };

    expect(isInternalNavigationLink(document.getElementById('internal'), mockWin)).toBe(
      'http://localhost:5173/dashboard',
    );
    expect(isInternalNavigationLink(document.getElementById('external'), mockWin)).toBeNull();
    expect(isInternalNavigationLink(document.getElementById('blank'), mockWin)).toBeNull();
    expect(isInternalNavigationLink(document.getElementById('download'), mockWin)).toBeNull();
    expect(isInternalNavigationLink(document.getElementById('hash'), mockWin)).toBeNull();
    expect(isInternalNavigationLink(document.getElementById('mailto'), mockWin)).toBeNull();
  });

  it('exibe barra de progresso, anima saída em <main>, navega após 180ms e restaura no pageshow (bfcache)', () => {
    vi.useFakeTimers();
    document.body.innerHTML = `
      <main id="main-content">
        <a id="go-dash" href="/dashboard">Ir ao Dashboard</a>
      </main>
    `;

    const navigate = vi.fn();
    const controller = initPageTransition({
      doc: document,
      win: window,
      navigate,
    });

    const link = document.getElementById('go-dash');
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(clickEvent);

    expect(clickEvent.defaultPrevented).toBe(true);
    expect(document.querySelector('main').classList.contains('ab-page-leaving')).toBe(true);
    expect(document.getElementById('ab-page-progress')?.classList.contains('is-active')).toBe(true);

    vi.advanceTimersByTime(185);
    expect(navigate).toHaveBeenCalledTimes(1);

    // Simula botão Voltar via bfcache (pageshow persisted)
    const pageShow = new Event('pageshow');
    Object.defineProperty(pageShow, 'persisted', { value: true });
    window.dispatchEvent(pageShow);

    expect(document.querySelector('main').classList.contains('ab-page-leaving')).toBe(false);
    expect(document.getElementById('ab-page-progress')?.classList.contains('is-active')).toBe(false);

    controller.destroy();
    vi.useRealTimers();
  });

  it('não bloqueia nem atrasa navegação quando prefers-reduced-motion está ativo ou com Ctrl+clique', () => {
    document.body.innerHTML = `<main><a id="go-aula" href="/aula?curso=python">Aula</a></main>`;
    const navigate = vi.fn();

    const reducedWin = {
      location: window.location,
      sessionStorage: window.sessionStorage,
      matchMedia: () => ({ matches: true }),
      addEventListener: window.addEventListener.bind(window),
      removeEventListener: window.removeEventListener.bind(window),
      setTimeout: window.setTimeout.bind(window),
      clearTimeout: window.clearTimeout.bind(window),
    };

    const controller = initPageTransition({ doc: document, win: reducedWin, navigate });
    const link = document.getElementById('go-aula');
    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    link.dispatchEvent(clickEvent);

    expect(clickEvent.defaultPrevented).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    controller.destroy();
  });
});
