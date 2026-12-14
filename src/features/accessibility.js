import { FONT_SCALE, STORAGE_KEYS } from '../config/constants.js';
import { localStore } from '../services/storage.js';

/**
 * Inicializa a barra de acessibilidade:
 * - Aumento/redução proporcional da fonte com limites seguros
 * - Alternância de tema claro/alto contraste persistida no storage
 * - Leitura da página em voz alta (Web Speech API, pt-BR)
 */
export function initAccessibility({ doc = document, win = window, storage = localStore } = {}) {
  const bar = doc.querySelector('[data-a11y-bar]');
  if (!bar) {
    return null;
  }

  const increaseBtn = bar.querySelector('[data-a11y-action="increase-font"]');
  const decreaseBtn = bar.querySelector('[data-a11y-action="decrease-font"]');
  const contrastBtn = bar.querySelector('[data-a11y-action="toggle-contrast"]');
  const readBtn = bar.querySelector('[data-a11y-action="read"]');
  const pauseBtn = bar.querySelector('[data-a11y-action="pause"]');
  const resumeBtn = bar.querySelector('[data-a11y-action="resume"]');

  let currentScale = 1;

  function adjustFontSize(multiplier) {
    const nextScale = Number((currentScale * multiplier).toFixed(4));
    if (nextScale < FONT_SCALE.MIN_RATIO || nextScale > FONT_SCALE.MAX_RATIO) {
      return currentScale;
    }

    const elements = doc.querySelectorAll('body *');
    elements.forEach((el) => {
      const computed = win.getComputedStyle(el).fontSize;
      const size = Number.parseFloat(computed);
      if (Number.isFinite(size) && size > 0) {
        el.style.fontSize = `${size * multiplier}px`;
      }
    });

    currentScale = nextScale;
    return currentScale;
  }

  function applyTheme(isLight) {
    doc.body.classList.toggle('light-theme', isLight);
    if (contrastBtn) {
      contrastBtn.setAttribute('aria-pressed', String(isLight));
    }
  }

  let isLightTheme = storage.getItem(STORAGE_KEYS.THEME_LIGHT) === 'true';
  applyTheme(isLightTheme);

  increaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_UP));
  decreaseBtn?.addEventListener('click', () => adjustFontSize(FONT_SCALE.STEP_DOWN));
  contrastBtn?.addEventListener('click', () => {
    isLightTheme = !isLightTheme;
    applyTheme(isLightTheme);
    storage.setItem(STORAGE_KEYS.THEME_LIGHT, String(isLightTheme));
  });

  // Leitura em voz alta (Web Speech API)
  let isReading = false;
  let isPaused = false;

  function setReaderState(state) {
    readBtn?.classList.toggle('hidden', state !== 'play');
    pauseBtn?.classList.toggle('hidden', state !== 'pause');
    resumeBtn?.classList.toggle('hidden', state !== 'stopped');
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
    if (isReading || !win.speechSynthesis || typeof win.SpeechSynthesisUtterance !== 'function') {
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
    if (isReading && !isPaused && win.speechSynthesis) {
      win.speechSynthesis.pause();
      isPaused = true;
      setReaderState('stopped');
    }
  }

  function resumeReading() {
    if (isPaused && win.speechSynthesis) {
      win.speechSynthesis.resume();
      isPaused = false;
      setReaderState('pause');
    }
  }

  readBtn?.addEventListener('click', startReading);
  pauseBtn?.addEventListener('click', pauseReading);
  resumeBtn?.addEventListener('click', resumeReading);
  setReaderState('play');

  win.addEventListener('beforeunload', () => {
    if (isReading && win.speechSynthesis) {
      win.speechSynthesis.cancel();
    }
  });

  return Object.freeze({
    adjustFontSize,
    getTheme: () => (isLightTheme ? 'light' : 'dark'),
  });
}
