import { FONT_SCALE, STORAGE_KEYS } from '../config/constants.js';
import { localStore } from '../services/storage.js';
import { setVLibrasVisible } from './vlibras.js';

const EXTRA_KEYS = Object.freeze({
  FONT_RATIO: 'abcode:fontRatio',
  THEME_MODE: 'abcode:theme',
  DYSLEXIA: 'abcode:dyslexia',
  OPEN_DYSLEXIC: 'abcode:openDyslexic',
  READING_RULER: 'abcode:readingRuler',
  VLIBRAS: 'abcode:vlibras',
  SPEECH_RATE: 'abcode:speechRate',
});

const SPEECH_RATES = [0.85, 1, 1.25];

/**
 * Pré-processador de símbolos Python para leitura em voz alta (pt-BR),
 * evitando que operadores como != ou <= sejam ignorados pelo sintetizador.
 */
export function preprocessPythonForSpeech(text) {
  return String(text || '')
    .replace(/!=/g, ' diferente de ')
    .replace(/==/g, ' igual a ')
    .replace(/<=/g, ' menor ou igual a ')
    .replace(/>=/g, ' maior ou igual a ')
    .replace(/\+=/g, ' soma e atribui ')
    .replace(/-=/g, ' subtrai e atribui ')
    .replace(/\/\//g, ' divisão inteira ')
    .replace(/\*\*/g, ' elevado a ')
    .replace(/->/g, ' retorna ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function initAccessibility({ doc = document, win = window, storage = localStore } = {}) {
  const bar = doc.querySelector('[data-a11y-bar]');
  if (!bar) {
    return null;
  }

  const increaseBtn = bar.querySelector('[data-a11y-action="increase-font"]');
  const decreaseBtn = bar.querySelector('[data-a11y-action="decrease-font"]');
  const zoomBadge = bar.querySelector('[data-a11y-zoom-badge]');
  const comfortDarkBtn = bar.querySelector('[data-a11y-action="toggle-comfort-dark"]');
  const contrastBtn = bar.querySelector('[data-a11y-action="toggle-contrast"]');
  const dyslexiaBtn = bar.querySelector('[data-a11y-action="toggle-dyslexia"]');
  const vlibrasBtn = bar.querySelector('[data-a11y-action="toggle-vlibras"]');
  const readBtn = bar.querySelector('[data-a11y-action="read"]');
  const pauseBtn = bar.querySelector('[data-a11y-action="pause"]');
  const resumeBtn = bar.querySelector('[data-a11y-action="resume"]');
  const speechRateBtn = bar.querySelector('[data-a11y-action="speech-rate"]');
  const mobileToggleBtn = bar.querySelector('[data-a11y-mobile-toggle]');
  const readingPanel = bar.querySelector('[data-a11y-reading-panel]');
  const closeReadingPanelBtn = bar.querySelector('[data-a11y-close-reading-panel]');
  const rulerToggle = bar.querySelector('[data-a11y-ruler-toggle]');
  const openDyslexicToggle = bar.querySelector('[data-a11y-opendyslexic-toggle]');

  let currentScale = 1;

  function updateZoomUI() {
    const pct = Math.round(currentScale * 100);
    const atMax = Number((currentScale * FONT_SCALE.STEP_UP).toFixed(4)) > FONT_SCALE.MAX_RATIO;
    const atMin = Number((currentScale * FONT_SCALE.STEP_DOWN).toFixed(4)) < FONT_SCALE.MIN_RATIO;

    if (increaseBtn) {
      increaseBtn.disabled = atMax;
      increaseBtn.setAttribute('aria-disabled', String(atMax));
      increaseBtn.setAttribute('data-tooltip', atMax ? `Fonte no máximo (${pct}%)` : `Aumentar fonte (${pct}%)`);
    }
    if (decreaseBtn) {
      decreaseBtn.disabled = atMin;
      decreaseBtn.setAttribute('aria-disabled', String(atMin));
      decreaseBtn.setAttribute('data-tooltip', atMin ? `Fonte no mínimo (${pct}%)` : `Diminuir fonte (${pct}%)`);
    }
    if (zoomBadge) {
      zoomBadge.textContent = `${pct}%`;
      zoomBadge.classList.toggle('hidden', pct === 100);
    }
  }

  function adjustFontSize(multiplier, persist = true) {
    let nextScale = Number((currentScale * multiplier).toFixed(4));
    if (nextScale < FONT_SCALE.MIN_RATIO || nextScale > FONT_SCALE.MAX_RATIO) {
      updateZoomUI();
      return currentScale;
    }

    // Corrige erro de arredondamento (ex.: 1.1 * 0.9 = 0.99 -> 99%) retornando exatamente a 100%
    let effectiveMultiplier = multiplier;
    if (Math.abs(nextScale - 1) < 0.025) {
      effectiveMultiplier = 1 / currentScale;
      nextScale = 1;
    }

    const elements = doc.querySelectorAll('body *');
    elements.forEach((el) => {
      if (el.closest?.('[data-a11y-bar]') || el.classList?.contains('ab-reading-ruler')) {
        return;
      }
      const computed = win.getComputedStyle(el).fontSize;
      const size = Number.parseFloat(computed);
      if (Number.isFinite(size) && size > 0) {
        el.style.fontSize = `${size * effectiveMultiplier}px`;
      }
    });

    currentScale = nextScale;
    if (persist) {
      storage.setItem(EXTRA_KEYS.FONT_RATIO, String(currentScale));
    }
    updateZoomUI();
    return currentScale;
  }

  // Restaura escala de fonte salva se diferente de 1 (normalizando resíduos como 0.99 -> 100%)
  const savedScale = Number.parseFloat(storage.getItem(EXTRA_KEYS.FONT_RATIO) || '1');
  if (Number.isFinite(savedScale) && Math.abs(savedScale - 1) < 0.025) {
    currentScale = 1;
    if (savedScale !== 1) {
      storage.setItem(EXTRA_KEYS.FONT_RATIO, '1');
    }
    updateZoomUI();
  } else if (
    Number.isFinite(savedScale) &&
    savedScale !== 1 &&
    savedScale >= FONT_SCALE.MIN_RATIO &&
    savedScale <= FONT_SCALE.MAX_RATIO
  ) {
    adjustFontSize(savedScale, false);
  } else {
    updateZoomUI();
  }

  // 3 Temas Auditados: 'editorial-light' | 'comfort-dark' | 'high-contrast'
  function resolveInitialTheme() {
    const saved = storage.getItem(EXTRA_KEYS.THEME_MODE);
    if (saved === 'high-contrast' || saved === 'comfort-dark' || saved === 'editorial-light') {
      return saved;
    }
    if (storage.getItem(STORAGE_KEYS.THEME_LIGHT) === 'true') {
      return 'high-contrast';
    }
    return 'editorial-light';
  }

  let themeMode = resolveInitialTheme();

  function applyThemeMode(nextMode, { persist = true } = {}) {
    themeMode = nextMode;
    const isHighContrast = nextMode === 'high-contrast';
    const isComfortDark = nextMode === 'comfort-dark';

    doc.documentElement.classList.toggle('light-theme', isHighContrast);
    doc.documentElement.classList.toggle('high-contrast', isHighContrast);
    doc.documentElement.classList.toggle('comfort-dark', isComfortDark);
    doc.body.classList.toggle('light-theme', isHighContrast);
    doc.body.classList.toggle('high-contrast', isHighContrast);
    doc.body.classList.toggle('comfort-dark', isComfortDark);

    doc.documentElement.style.backgroundColor = isHighContrast ? '#000000' : isComfortDark ? '#16161a' : '';
    doc.documentElement.style.colorScheme = isHighContrast || isComfortDark ? 'dark' : '';

    if (contrastBtn) {
      contrastBtn.setAttribute('aria-pressed', String(isHighContrast));
      contrastBtn.classList.toggle('is-active', isHighContrast);
    }
    if (comfortDarkBtn) {
      comfortDarkBtn.setAttribute('aria-pressed', String(isComfortDark));
      comfortDarkBtn.classList.toggle('is-active', isComfortDark);
    }

    if (persist) {
      storage.setItem(EXTRA_KEYS.THEME_MODE, nextMode);
      storage.setItem(STORAGE_KEYS.THEME_LIGHT, String(isHighContrast));
    }

    try {
      win.dispatchEvent?.(new CustomEvent('abcode:themechange', { detail: { mode: nextMode } }));
    } catch {
      /* ambiente sem CustomEvent */
    }
  }

  // Modo Leitura Estruturada (WCAG 1.4.12) + régua opcional + OpenDyslexic opcional
  let readingRulerEl = null;
  let rulerActive = storage.getItem(EXTRA_KEYS.READING_RULER) === 'true';
  let openDyslexicActive = storage.getItem(EXTRA_KEYS.OPEN_DYSLEXIC) === 'true';

  function updateRulerPosition(y) {
    if (readingRulerEl) {
      readingRulerEl.style.top = `${Math.max(0, y - 20)}px`;
    }
  }

  function handlePointerMove(event) {
    updateRulerPosition(event.clientY);
  }

  function handleFocusIn(event) {
    const rect = event.target?.getBoundingClientRect?.();
    if (rect && Number.isFinite(rect.top)) {
      updateRulerPosition(rect.top + rect.height / 2);
    }
  }

  function applyReadingRuler(enabled) {
    rulerActive = Boolean(enabled);
    if (rulerToggle) {
      rulerToggle.checked = rulerActive;
    }
    if (rulerActive) {
      if (!readingRulerEl) {
        readingRulerEl = doc.createElement('div');
        readingRulerEl.className = 'ab-reading-ruler';
        readingRulerEl.setAttribute('aria-hidden', 'true');
        doc.body.append(readingRulerEl);
      }
      readingRulerEl.hidden = false;
      doc.addEventListener('mousemove', handlePointerMove, { passive: true });
      doc.addEventListener('focusin', handleFocusIn, { passive: true });
    } else {
      if (readingRulerEl) {
        readingRulerEl.hidden = true;
      }
      doc.removeEventListener('mousemove', handlePointerMove);
      doc.removeEventListener('focusin', handleFocusIn);
    }
  }

  function applyOpenDyslexic(enabled) {
    openDyslexicActive = Boolean(enabled);
    doc.documentElement.classList.toggle('font-opendyslexic', openDyslexicActive);
    doc.body.classList.toggle('font-opendyslexic', openDyslexicActive);
    if (openDyslexicToggle) {
      openDyslexicToggle.checked = openDyslexicActive;
    }
  }

  function applyStructuredReading(enabled, { showPanel = false } = {}) {
    doc.documentElement.classList.toggle('dyslexia-font', enabled);
    doc.documentElement.classList.toggle('structured-reading', enabled);
    doc.body.classList.toggle('dyslexia-font', enabled);
    doc.body.classList.toggle('structured-reading', enabled);
    if (dyslexiaBtn) {
      dyslexiaBtn.setAttribute('aria-pressed', String(enabled));
      dyslexiaBtn.classList.toggle('is-active', enabled);
    }
    if (readingPanel) {
      const open = Boolean(enabled && showPanel);
      readingPanel.hidden = !open;
      readingPanel.classList.toggle('hidden', !open);
    }
    if (!enabled) {
      applyReadingRuler(false);
    } else if (rulerActive) {
      applyReadingRuler(true);
    }
  }

  function applyVLibrasState(enabled) {
    if (vlibrasBtn) {
      vlibrasBtn.setAttribute('aria-pressed', String(enabled));
      vlibrasBtn.classList.toggle('is-active', enabled);
    }
  }

  applyThemeMode(themeMode, { persist: false });

  let isStructuredReading = storage.getItem(EXTRA_KEYS.DYSLEXIA) === 'true';
  applyOpenDyslexic(openDyslexicActive);
  applyStructuredReading(isStructuredReading, { showPanel: false });

  let isVLibras = storage.getItem(EXTRA_KEYS.VLIBRAS) === 'true';
  applyVLibrasState(isVLibras);
  if (isVLibras) {
    setVLibrasVisible(true, { doc, win });
  }

  increaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_UP));
  decreaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_DOWN));

  contrastBtn?.addEventListener('click', () => {
    applyThemeMode(themeMode === 'high-contrast' ? 'editorial-light' : 'high-contrast');
  });

  comfortDarkBtn?.addEventListener('click', () => {
    applyThemeMode(themeMode === 'comfort-dark' ? 'editorial-light' : 'comfort-dark');
  });

  dyslexiaBtn?.addEventListener('click', () => {
    isStructuredReading = !isStructuredReading;
    applyStructuredReading(isStructuredReading, { showPanel: isStructuredReading });
    storage.setItem(EXTRA_KEYS.DYSLEXIA, String(isStructuredReading));
  });

  closeReadingPanelBtn?.addEventListener('click', () => {
    if (readingPanel) {
      readingPanel.hidden = true;
      readingPanel.classList.add('hidden');
    }
  });

  rulerToggle?.addEventListener('change', () => {
    applyReadingRuler(rulerToggle.checked);
    storage.setItem(EXTRA_KEYS.READING_RULER, String(rulerToggle.checked));
  });

  openDyslexicToggle?.addEventListener('change', () => {
    applyOpenDyslexic(openDyslexicToggle.checked);
    storage.setItem(EXTRA_KEYS.OPEN_DYSLEXIC, String(openDyslexicToggle.checked));
  });

  vlibrasBtn?.addEventListener('click', () => {
    isVLibras = !isVLibras;
    applyVLibrasState(isVLibras);
    storage.setItem(EXTRA_KEYS.VLIBRAS, String(isVLibras));
    setVLibrasVisible(isVLibras, { doc, win });
  });

  // Recolhimento responsivo da barra em dispositivos móveis/tablets
  if (mobileToggleBtn) {
    function setMobileOpen(open) {
      bar.classList.toggle('is-open', open);
      mobileToggleBtn.setAttribute('aria-expanded', String(open));
      mobileToggleBtn.setAttribute(
        'aria-label',
        open ? 'Fechar recursos de acessibilidade' : 'Abrir recursos de acessibilidade',
      );
      mobileToggleBtn.classList.toggle('is-active', open);
    }

    mobileToggleBtn.addEventListener('click', () => {
      const next = !bar.classList.contains('is-open');
      setMobileOpen(next);
    });

    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && bar.classList.contains('is-open')) {
        setMobileOpen(false);
        mobileToggleBtn.focus();
      }
    });

    doc.addEventListener('click', (event) => {
      if (bar.classList.contains('is-open') && !bar.contains(event.target)) {
        setMobileOpen(false);
      }
    });
  }

  // Leitura em voz alta (Web Speech API pt-BR + pré-processador Python + velocidade; nunca autoplay)
  let isReading = false;
  let isPaused = false;
  let activeAudio = null;
  let speechRate = Number.parseFloat(storage.getItem(EXTRA_KEYS.SPEECH_RATE) || '1');
  if (!SPEECH_RATES.includes(speechRate)) {
    speechRate = 1;
  }

  function updateSpeechRateUI() {
    if (speechRateBtn) {
      speechRateBtn.textContent = `${speechRate}x`;
      speechRateBtn.setAttribute('data-tooltip', `Velocidade da voz: ${speechRate}x`);
    }
  }
  updateSpeechRateUI();

  speechRateBtn?.addEventListener('click', () => {
    const idx = SPEECH_RATES.indexOf(speechRate);
    speechRate = SPEECH_RATES[(idx + 1) % SPEECH_RATES.length];
    storage.setItem(EXTRA_KEYS.SPEECH_RATE, String(speechRate));
    updateSpeechRateUI();
    if (activeAudio) {
      activeAudio.playbackRate = speechRate;
    }
  });

  function setReaderState(state) {
    readBtn?.classList.toggle('hidden', state !== 'play');
    readBtn?.setAttribute('aria-pressed', 'false');
    readBtn?.classList.remove('is-active');

    pauseBtn?.classList.toggle('hidden', state !== 'pause');
    pauseBtn?.setAttribute('aria-pressed', String(state === 'pause'));
    pauseBtn?.classList.toggle('is-active', state === 'pause');

    resumeBtn?.classList.toggle('hidden', state !== 'stopped');
    resumeBtn?.setAttribute('aria-pressed', String(state === 'stopped'));
    resumeBtn?.classList.toggle('is-active', state === 'stopped');
  }

  function collectReadableText() {
    const main = doc.querySelector('#main-content') || doc.body;
    let text = main?.innerText ?? main?.textContent ?? '';
    const images = doc.getElementsByTagName('img');
    for (const img of images) {
      if (img.alt) {
        text += ` ${img.alt}`;
      }
    }
    return preprocessPythonForSpeech(text);
  }

  function startReading() {
    if (isReading) {
      return;
    }

    const audioHost = doc.querySelector('[data-audio-src]');
    const audioSrc = audioHost?.getAttribute('data-audio-src');
    if (audioSrc && typeof win.Audio === 'function') {
      try {
        activeAudio = new win.Audio(audioSrc);
        activeAudio.playbackRate = speechRate;
        activeAudio.onplay = () => {
          isReading = true;
          isPaused = false;
          setReaderState('pause');
        };
        activeAudio.onended = () => {
          isReading = false;
          isPaused = false;
          activeAudio = null;
          setReaderState('play');
        };
        activeAudio.onerror = () => {
          activeAudio = null;
          startSpeechSynthesis();
        };
        activeAudio.play().catch(() => {
          activeAudio = null;
          startSpeechSynthesis();
        });
        return;
      } catch {
        activeAudio = null;
      }
    }

    startSpeechSynthesis();
  }

  function startSpeechSynthesis() {
    if (!win.speechSynthesis || typeof win.SpeechSynthesisUtterance !== 'function') {
      return;
    }
    const textContent = collectReadableText();
    if (!textContent) {
      return;
    }

    const utterance = new win.SpeechSynthesisUtterance(textContent);
    utterance.lang = 'pt-BR';
    utterance.rate = speechRate;
    utterance.onstart = () => {
      isReading = true;
      isPaused = false;
      setReaderState('pause');
    };
    utterance.onend = () => {
      isReading = false;
      isPaused = false;
      setReaderState('play');
    };
    utterance.onerror = () => {
      isReading = false;
      isPaused = false;
      setReaderState('play');
    };

    win.speechSynthesis.speak(utterance);
  }

  function pauseReading() {
    if (!isReading || isPaused) {
      return;
    }
    if (activeAudio) {
      activeAudio.pause();
    } else if (win.speechSynthesis) {
      win.speechSynthesis.pause();
    }
    isPaused = true;
    setReaderState('stopped');
  }

  function resumeReading() {
    if (!isPaused) {
      return;
    }
    if (activeAudio) {
      activeAudio.play().catch(() => {});
    } else if (win.speechSynthesis) {
      win.speechSynthesis.resume();
    }
    isPaused = false;
    setReaderState('pause');
  }

  readBtn?.addEventListener('click', startReading);
  pauseBtn?.addEventListener('click', pauseReading);
  resumeBtn?.addEventListener('click', resumeReading);
  setReaderState('play');

  win.addEventListener('beforeunload', () => {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    if (isReading && win.speechSynthesis) {
      win.speechSynthesis.cancel();
    }
  });

  return Object.freeze({
    adjustFontSize,
    getTheme: () => (themeMode === 'high-contrast' ? 'light' : 'dark'),
    getThemeMode: () => themeMode,
    setThemeMode: (mode) => applyThemeMode(mode),
  });
}
