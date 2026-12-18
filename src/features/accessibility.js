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
  const contrastBtn = bar.querySelector('[data-a11y-action="toggle-contrast"]');
  const dyslexiaBtn = bar.querySelector('[data-a11y-action="toggle-dyslexia"]');
  const vlibrasBtn = bar.querySelector('[data-a11y-action="toggle-vlibras"]');
  const readBtn = bar.querySelector('[data-a11y-action="read"]');
  const pauseBtn = bar.querySelector('[data-a11y-action="pause"]');
  const resumeBtn = bar.querySelector('[data-a11y-action="resume"]');

  let currentScale = 1;

  function adjustFontSize(multiplier, persist = true) {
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
    if (persist) {
      storage.setItem(EXTRA_KEYS.FONT_RATIO, String(currentScale));
    }
    return currentScale;
  }

  // Restaura escala de fonte salva se diferente de 1
  const savedScale = Number.parseFloat(storage.getItem(EXTRA_KEYS.FONT_RATIO) || '1');
  if (Number.isFinite(savedScale) && savedScale !== 1 && savedScale >= FONT_SCALE.MIN_RATIO && savedScale <= FONT_SCALE.MAX_RATIO) {
    adjustFontSize(savedScale, false);
  }

  function applyTheme(isLight) {
    doc.body.classList.toggle('light-theme', isLight);
    if (contrastBtn) {
      contrastBtn.setAttribute('aria-pressed', String(isLight));
    }
  }

  function applyDyslexia(enabled) {
    doc.body.classList.toggle('dyslexia-font', enabled);
    if (dyslexiaBtn) {
      dyslexiaBtn.setAttribute('aria-pressed', String(enabled));
    }
  }

  let isLightTheme = storage.getItem(STORAGE_KEYS.THEME_LIGHT) === 'true';
  applyTheme(isLightTheme);

  let isDyslexia = storage.getItem(EXTRA_KEYS.DYSLEXIA) === 'true';
  applyDyslexia(isDyslexia);

  let isVLibras = storage.getItem(EXTRA_KEYS.VLIBRAS) === 'true';
  if (vlibrasBtn) {
    vlibrasBtn.setAttribute('aria-pressed', String(isVLibras));
  }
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
    vlibrasBtn.setAttribute('aria-pressed', String(isVLibras));
    storage.setItem(EXTRA_KEYS.VLIBRAS, String(isVLibras));
    setVLibrasVisible(isVLibras, { doc, win });
  });

  // Leitura em voz alta (Web Speech API pt-BR + suporte a audiodescrição .mp3 da página)
  let isReading = false;
  let isPaused = false;
  let activeAudio = null;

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
