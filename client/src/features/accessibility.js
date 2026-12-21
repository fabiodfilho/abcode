import { FONT_SCALE, STORAGE_KEYS } from '../config/constants.js';
import { localStore } from '../services/storage.js';
import { setVLibrasVisible } from './vlibras.js';

const EXTRA_KEYS = Object.freeze({
  FONT_RATIO: 'abcode:fontRatio',
  DYSLEXIA: 'abcode:dyslexia',
  VLIBRAS: 'abcode:vlibras',
});

export function initAccessibility({ doc = document, win = window, storage = localStore } = {}) {
  const bar = doc.querySelector('[data-a11y-bar]');
  if (!bar) {
    return null;
  }

  const increaseBtn = bar.querySelector('[data-a11y-action="increase-font"]');
  const decreaseBtn = bar.querySelector('[data-a11y-action="decrease-font"]');
  const zoomBadge = bar.querySelector('[data-a11y-zoom-badge]');
  const contrastBtn = bar.querySelector('[data-a11y-action="toggle-contrast"]');
  const dyslexiaBtn = bar.querySelector('[data-a11y-action="toggle-dyslexia"]');
  const vlibrasBtn = bar.querySelector('[data-a11y-action="toggle-vlibras"]');
  const readBtn = bar.querySelector('[data-a11y-action="read"]');
  const pauseBtn = bar.querySelector('[data-a11y-action="pause"]');
  const resumeBtn = bar.querySelector('[data-a11y-action="resume"]');
  const mobileToggleBtn = bar.querySelector('[data-a11y-mobile-toggle]');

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
      if (el.closest?.('[data-a11y-bar]')) {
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

  function applyTheme(isLight) {
    doc.documentElement.classList.toggle('light-theme', isLight);
    doc.documentElement.classList.toggle('high-contrast', isLight);
    doc.body.classList.toggle('light-theme', isLight);
    doc.body.classList.toggle('high-contrast', isLight);
    doc.documentElement.style.backgroundColor = isLight ? '#0d0d0d' : '';
    doc.documentElement.style.colorScheme = isLight ? 'dark' : '';
    if (contrastBtn) {
      contrastBtn.setAttribute('aria-pressed', String(isLight));
      contrastBtn.classList.toggle('is-active', isLight);
    }
  }

  function applyDyslexia(enabled) {
    doc.documentElement.classList.toggle('dyslexia-font', enabled);
    doc.body.classList.toggle('dyslexia-font', enabled);
    if (dyslexiaBtn) {
      dyslexiaBtn.setAttribute('aria-pressed', String(enabled));
      dyslexiaBtn.classList.toggle('is-active', enabled);
    }
  }

  function applyVLibrasState(enabled) {
    if (vlibrasBtn) {
      vlibrasBtn.setAttribute('aria-pressed', String(enabled));
      vlibrasBtn.classList.toggle('is-active', enabled);
    }
  }

  let isLightTheme = storage.getItem(STORAGE_KEYS.THEME_LIGHT) === 'true';
  applyTheme(isLightTheme);

  let isDyslexia = storage.getItem(EXTRA_KEYS.DYSLEXIA) === 'true';
  applyDyslexia(isDyslexia);

  let isVLibras = storage.getItem(EXTRA_KEYS.VLIBRAS) === 'true';
  applyVLibrasState(isVLibras);
  if (isVLibras) {
    setVLibrasVisible(true, { doc, win });
  }

  increaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_UP));
  decreaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_DOWN));
  contrastBtn?.addEventListener('click', () => {
    isLightTheme = !isLightTheme;
    applyTheme(isLightTheme);
    storage.setItem(STORAGE_KEYS.THEME_LIGHT, String(isLightTheme));
  });
  dyslexiaBtn?.addEventListener('click', () => {
    isDyslexia = !isDyslexia;
    applyDyslexia(isDyslexia);
    storage.setItem(EXTRA_KEYS.DYSLEXIA, String(isDyslexia));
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

  // Leitura em voz alta (Web Speech API pt-BR + suporte a audiodescrição .mp3 da página)
  let isReading = false;
  let isPaused = false;
  let activeAudio = null;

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
    let text = doc.body?.innerText ?? doc.body?.textContent ?? '';
    const images = doc.getElementsByTagName('img');
    for (const img of images) {
      if (img.alt) {
        text += ` ${img.alt}`;
      }
    }
    return text.trim();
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
    getTheme: () => (isLightTheme ? 'light' : 'dark'),
  });
}
