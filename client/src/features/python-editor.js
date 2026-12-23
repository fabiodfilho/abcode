import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { HighlightStyle, bracketMatching, indentUnit, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState } from '@codemirror/state';
import { EditorView, drawSelection, highlightActiveLine, keymap, lineNumbers } from '@codemirror/view';
import { tags } from '@lezer/highlight';

const EARCONS_KEY = 'abcode:earcons';

/**
 * Paletas auditadas para daltonismo e WCAG AA/AAA (Claro Editorial, Escuro Confortável e Alto Contraste >= 7:1).
 */
const LIGHT_HIGHLIGHT = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword], color: '#5b21b6', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: '#0f5132' },
  { tag: [tags.number, tags.bool], color: '#9a3412' },
  { tag: [tags.comment], color: '#52525b', fontStyle: 'normal' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: '#1d4ed8', fontWeight: '600' },
  { tag: [tags.operator], color: '#111111', fontWeight: '600' },
]);

const DARK_HIGHLIGHT = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword], color: '#c4b5fd', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: '#86efac' },
  { tag: [tags.number, tags.bool], color: '#fdba74' },
  { tag: [tags.comment], color: '#a1a1aa', fontStyle: 'normal' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: '#7dd3fc', fontWeight: '600' },
  { tag: [tags.operator], color: '#f4f4f5' },
]);

const HC_HIGHLIGHT = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword], color: '#ffe600', fontWeight: '700' },
  { tag: [tags.string, tags.special(tags.string)], color: '#7dffb3', fontWeight: '600' },
  { tag: [tags.number, tags.bool], color: '#7dd3fc', fontWeight: '700' },
  { tag: [tags.comment], color: '#d4d4d8', fontStyle: 'normal' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName)], color: '#ffffff', fontWeight: '700' },
  { tag: [tags.operator], color: '#ffffff', fontWeight: '700' },
]);

function buildThemeExtension(mode) {
  if (mode === 'high-contrast') {
    return [
      EditorView.theme(
        {
          '&': { backgroundColor: '#000000', color: '#ffffff', fontSize: '0.95rem' },
          '.cm-content': { caretColor: '#ffe600', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
          '.cm-gutters': { backgroundColor: '#0a0a0a', color: '#d4d4d8', borderRight: '1px solid #ffffff' },
          '.cm-activeLine': { backgroundColor: 'rgba(255, 230, 0, 0.14)' },
          '.cm-activeLineGutter': { backgroundColor: 'rgba(255, 230, 0, 0.22)', color: '#ffe600' },
          '.cm-line': {
            backgroundImage: 'repeating-linear-gradient(to right, rgba(255, 255, 255, 0.22) 0 1px, transparent 1px 4ch)',
            backgroundSize: '4ch 100%',
            backgroundPosition: '6px 0',
          },
          '&.cm-focused': { outline: '2.5px solid #ffe600', outlineOffset: '2px' },
        },
        { dark: true },
      ),
      syntaxHighlighting(HC_HIGHLIGHT),
    ];
  }

  if (mode === 'dark') {
    return [
      EditorView.theme(
        {
          '&': { backgroundColor: '#16161a', color: '#f4f4f5', fontSize: '0.95rem' },
          '.cm-content': { caretColor: '#fef08a', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
          '.cm-gutters': { backgroundColor: '#111115', color: '#a1a1aa', borderRight: '1px solid #27272a' },
          '.cm-activeLine': { backgroundColor: 'rgba(255, 255, 255, 0.06)' },
          '.cm-activeLineGutter': { backgroundColor: 'rgba(255, 255, 255, 0.09)', color: '#ffffff' },
          '.cm-line': {
            backgroundImage: 'repeating-linear-gradient(to right, rgba(255, 255, 255, 0.1) 0 1px, transparent 1px 4ch)',
            backgroundSize: '4ch 100%',
            backgroundPosition: '6px 0',
          },
          '&.cm-focused': { outline: '2px solid #93c5fd', outlineOffset: '2px' },
        },
        { dark: true },
      ),
      syntaxHighlighting(DARK_HIGHLIGHT),
    ];
  }

  return [
    EditorView.theme({
      '&': { backgroundColor: '#ffffff', color: '#111111', fontSize: '0.95rem' },
      '.cm-content': { caretColor: '#111111', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
      '.cm-gutters': { backgroundColor: '#f7f6f2', color: '#5c5c5c', borderRight: '1px solid #e7e4dc' },
      '.cm-activeLine': { backgroundColor: 'rgba(17, 17, 17, 0.04)' },
      '.cm-activeLineGutter': { backgroundColor: 'rgba(17, 17, 17, 0.07)', color: '#111111' },
      '.cm-line': {
        backgroundImage: 'repeating-linear-gradient(to right, rgba(17, 17, 17, 0.11) 0 1px, transparent 1px 4ch)',
        backgroundSize: '4ch 100%',
        backgroundPosition: '6px 0',
      },
      '&.cm-focused': { outline: '2px solid #111111', outlineOffset: '2px' },
    }),
    syntaxHighlighting(LIGHT_HIGHLIGHT),
  ];
}

function getIndentSpaces(lineText) {
  const match = String(lineText || '').match(/^([ \t]*)/);
  if (!match) {
    return 0;
  }
  let spaces = 0;
  for (const ch of match[1]) {
    spaces += ch === '\t' ? 4 : 1;
  }
  return spaces;
}

function findParentBlock(doc, lineNumber) {
  const currentIndent = getIndentSpaces(doc.line(lineNumber).text);
  for (let ln = lineNumber - 1; ln >= 1; ln -= 1) {
    const text = doc.line(ln).text;
    const trimmed = text.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const indent = getIndentSpaces(text);
    if (indent < currentIndent && trimmed.endsWith(':')) {
      return `dentro de "${trimmed.slice(0, 48)}" (linha ${ln})`;
    }
  }
  return 'no nível raiz do arquivo';
}

/**
 * Earcons opt-in de indentação usando Web Audio API (desligados por padrão — WCAG 1.4.2).
 */
function createIndentationEarcons() {
  let audioCtx = null;
  let enabled = false;
  try {
    enabled = window.localStorage?.getItem(EARCONS_KEY) === 'true';
  } catch {
    enabled = false;
  }

  const FREQS = [261.63, 329.63, 392.0, 523.25, 659.25]; // C4, E4, G4, C5, E5

  function playForSpaces(spaces) {
    if (!enabled) {
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      return;
    }
    try {
      if (!audioCtx) {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      const level = Math.min(FREQS.length - 1, Math.floor(spaces / 4));
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = FREQS[level];
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.085);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.09);
    } catch {
      /* Web Audio indisponível */
    }
  }

  return {
    isEnabled: () => enabled,
    setEnabled(next) {
      enabled = Boolean(next);
      try {
        window.localStorage?.setItem(EARCONS_KEY, String(enabled));
      } catch {
        /* ignore */
      }
    },
    playForSpaces,
  };
}

export function detectEditorTheme(doc = document) {
  const root = doc.documentElement;
  if (root.classList.contains('high-contrast') || root.classList.contains('light-theme')) {
    return 'high-contrast';
  }
  if (root.classList.contains('comfort-dark')) {
    return 'dark';
  }
  return 'light';
}

/**
 * Monta o editor CodeMirror 6 acessível para Python com:
 * - 3 paletas sincronizadas com o tema global
 * - Esc + Tab e Ctrl+M (escape explícito de Tab — WCAG 2.1.2)
 * - Alt+1 anunciando linha, indentação e bloco pai em aria-live="assertive"
 * - Ctrl+Enter para executar código
 * - Earcons opt-in de indentação
 */
export function createPythonEditor(
  hostEl,
  { initialCode = '', onRun, onChange, doc = document, ariaLabel = 'Editor de código Python' } = {},
) {
  const themeCompartment = new Compartment();
  const tabCompartment = new Compartment();
  const earcons = createIndentationEarcons();

  let tabCaptureEnabled = true;
  let lastAnnouncedLine = 1;

  // Região aria-live="assertive" para atalho Alt+1 e troca Ctrl+M
  const liveAssertive = doc.createElement('div');
  liveAssertive.className = 'sr-only';
  liveAssertive.setAttribute('aria-live', 'assertive');
  liveAssertive.setAttribute('aria-atomic', 'true');
  hostEl.parentElement?.append(liveAssertive);

  function announce(message) {
    liveAssertive.textContent = '';
    window.setTimeout(() => {
      liveAssertive.textContent = message;
    }, 15);
  }

  function announcePosition(view) {
    const pos = view.state.selection.main.head;
    const line = view.state.doc.lineAt(pos);
    const spaces = getIndentSpaces(line.text);
    const level = Math.floor(spaces / 4);
    const parent = findParentBlock(view.state.doc, line.number);
    announce(`Linha ${line.number}, indentação nível ${level} (${spaces} espaços), ${parent}.`);
    earcons.playForSpaces(spaces);
  }

  function toggleTabCapture(view) {
    tabCaptureEnabled = !tabCaptureEnabled;
    view.dispatch({
      effects: tabCompartment.reconfigure(tabCaptureEnabled ? keymap.of([indentWithTab]) : []),
    });
    announce(
      tabCaptureEnabled
        ? 'Captura de Tab ativada: Tab insere 4 espaços. Pressione Ctrl+M ou Esc e depois Tab para sair do editor.'
        : 'Captura de Tab desativada: Tab move o foco para fora do editor.',
    );
    return true;
  }

  const customKeymap = keymap.of([
    {
      key: 'Mod-Enter',
      run: () => {
        onRun?.();
        return true;
      },
    },
    {
      key: 'Alt-i',
      run: (view) => {
        announcePosition(view);
        return true;
      },
    },
    {
      key: 'Alt-1',
      run: (view) => {
        announcePosition(view);
        return true;
      },
    },
    {
      key: 'Ctrl-m',
      run: toggleTabCapture,
    },
    {
      key: 'Escape',
      run: (view) => {
        if (tabCaptureEnabled) {
          tabCaptureEnabled = false;
          view.dispatch({ effects: tabCompartment.reconfigure([]) });
          announce('Escape pressionado: agora pressione Tab para sair do editor.');
          return true;
        }
        return false;
      },
    },
  ]);

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      onChange?.(update.state.doc.toString());
    }
    if (update.selectionSet) {
      const line = update.state.doc.lineAt(update.state.selection.main.head);
      if (line.number !== lastAnnouncedLine) {
        lastAnnouncedLine = line.number;
        earcons.playForSpaces(getIndentSpaces(line.text));
      }
    }
  });

  const view = new EditorView({
    state: EditorState.create({
      doc: initialCode,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        drawSelection(),
        history(),
        bracketMatching(),
        indentUnit.of('    '),
        python(),
        customKeymap,
        tabCompartment.of(keymap.of([indentWithTab])),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        themeCompartment.of(buildThemeExtension(detectEditorTheme(doc))),
        EditorView.contentAttributes.of({
          'aria-label': ariaLabel,
          lang: 'en',
          spellcheck: 'false',
        }),
        updateListener,
      ],
    }),
    parent: hostEl,
  });

  // Reativa captura de Tab ao focar o editor novamente após Esc
  view.contentDOM.addEventListener('focus', () => {
    if (!tabCaptureEnabled) {
      tabCaptureEnabled = true;
      view.dispatch({ effects: tabCompartment.reconfigure(keymap.of([indentWithTab])) });
    }
  });

  function syncTheme(mode = detectEditorTheme(doc)) {
    view.dispatch({ effects: themeCompartment.reconfigure(buildThemeExtension(mode)) });
  }

  return Object.freeze({
    view,
    getCode: () => view.state.doc.toString(),
    setCode(nextCode) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: String(nextCode || '') },
      });
    },
    syncTheme,
    announcePosition: () => announcePosition(view),
    isEarconsEnabled: () => earcons.isEnabled(),
    setEarconsEnabled: (enabled) => earcons.setEnabled(enabled),
    destroy() {
      view.destroy();
      liveAssertive.remove();
    },
  });
}
