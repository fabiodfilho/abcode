import { api } from '../services/api.js';
import {
  getGuestUnitProgress,
  isDirectModeEnabled,
  recordAnonymousD0RunOnce,
  saveGuestUnitProgress,
  setDirectModeEnabled,
} from './guest-progress.js';
import { createIcon, formatUnitLabel } from './icons.js';
import { replayAnimation, setButtonLoading, showFloatingToast, spawnXpFloat } from './motion.js';
import { mountParsonsProblem } from './parsons.js';
import { createPythonRunner } from './pyodide-runner.js';
import { createPythonEditor } from './python-editor.js';
import { createErrorStreakTracker, translatePythonError } from './python-error-translator.js';

const COMPETENCY_LABELS = Object.freeze({
  leitura_rastreamento: 'Leitura e Rastreamento',
  logica_fluxo: 'Lógica e Fluxo',
  depuracao_testes: 'Depuração e Testes',
  estruturas_dados: 'Estruturas de Dados',
  arquitetura_projetos: 'Arquitetura de Projetos',
  colaboracao_aberta: 'Colaboração Aberta',
});

/**
 * Renderiza texto em Português Claro com suporte seguro a **negrito** e `código` sem innerHTML inseguro.
 */
function renderFormattedProse(container, rawText, doc = document) {
  container.textContent = '';
  const paragraphs = String(rawText || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    const p = doc.createElement('p');
    p.className = 'ab-prose-block text-[15px] leading-[1.68] text-ink/90 contrast:text-hc-ink';

    const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match = tokenRegex.exec(para);
    while (match) {
      if (match.index > lastIndex) {
        p.append(doc.createTextNode(para.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = doc.createElement('strong');
        strong.className = 'font-semibold text-ink contrast:text-hc-ink';
        strong.textContent = token.slice(2, -2);
        p.append(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = doc.createElement('code');
        code.setAttribute('lang', 'en');
        code.className =
          'rounded-md border border-line bg-canvas px-1.5 py-0.5 font-mono text-[0.9em] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
        code.textContent = token.slice(1, -1);
        p.append(code);
      }
      lastIndex = match.index + token.length;
      match = tokenRegex.exec(para);
    }
    if (lastIndex < para.length) {
      p.append(doc.createTextNode(para.slice(lastIndex)));
    }
    container.append(p);
  }
}

function parseInputLines(raw) {
  const str = String(raw || '');
  if (!str.trim()) {
    return [];
  }
  return str.replace(/\r\n/g, '\n').split('\n');
}

function renderTranslatedError(
  host,
  rawError,
  streakTracker,
  currentCode,
  { doc = document, onToast, getGlossary } = {},
) {
  host.textContent = '';
  if (!rawError) {
    host.classList.add('hidden');
    return null;
  }

  const translated = translatePythonError(rawError);
  const streak = streakTracker.recordError(translated.errorType);

  host.classList.remove('hidden');
  host.className =
    'mt-3 rounded-2xl border border-[#9f1239]/30 bg-aura-rose/65 p-4 text-[13.5px] text-ink contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink';

  const heading = doc.createElement('p');
  heading.className = 'font-semibold text-[#881337] contrast:text-hc-ink';
  heading.textContent = `[ERRO · ${translated.errorType}] ${translated.what}`;

  const where = doc.createElement('p');
  where.className = 'mt-1.5 text-[13px] font-medium text-ink contrast:text-hc-ink';
  where.textContent = `Onde: ${translated.where}`;

  const next = doc.createElement('p');
  next.className = 'mt-1.5 text-[13px] text-ink/90 contrast:text-hc-sub';
  next.textContent = `Próximo passo: ${translated.nextStep}`;

  host.append(heading, where);

  if (translated.caretHighlight) {
    const caretPre = doc.createElement('pre');
    caretPre.setAttribute('lang', 'en');
    caretPre.className =
      'mt-2 overflow-x-auto rounded-xl bg-[#111111] p-3 font-mono text-[12px] leading-[1.45] text-[#f7f6f2]';
    caretPre.textContent = translated.caretHighlight;
    host.append(caretPre);
  }

  host.append(next);

  // Link para o sinal em Libras do tipo de erro (PDF p. 56)
  if (typeof getGlossary === 'function') {
    const errGlossaryWrap = doc.createElement('div');
    errGlossaryWrap.className = 'mt-2.5';
    const errLibrasBtn = doc.createElement('button');
    errLibrasBtn.type = 'button';
    errLibrasBtn.className =
      'btn-tactile min-h-[34px] cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-semibold text-ink contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
    errLibrasBtn.textContent = `Ver definição e sinal em Libras de ${translated.errorType}`;
    const errLibrasDetail = doc.createElement('div');
    errLibrasDetail.className =
      'mt-2 hidden rounded-xl border border-line bg-surface p-3 text-[12.5px] text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
    errLibrasBtn.addEventListener('click', async () => {
      const map = await getGlossary();
      const key = translated.errorType.toLowerCase();
      const rec = map.get(key) || map.get('depuracao');
      errLibrasDetail.textContent = '';
      errLibrasDetail.classList.remove('hidden');
      const def = doc.createElement('p');
      def.textContent = rec
        ? `${rec.term}: ${rec.definition_plain}`
        : `${translated.errorType}: ${translated.what}`;
      const status = doc.createElement('p');
      status.className = 'mt-1 font-medium text-sub contrast:text-hc-sub';
      if (rec?.libras_video_url) {
        const a = doc.createElement('a');
        a.href = rec.libras_video_url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.className = 'underline text-ink contrast:text-hc-ink';
        a.textContent = 'Assistir ao sinal-termo em Libras (~15s) ↗';
        status.append(a);
      } else {
        status.textContent = `Libras: ${rec?.libras_status || 'Sinal em gravação pela comunidade'}`;
      }
      errLibrasDetail.append(def, status);
    });
    errGlossaryWrap.append(errLibrasBtn, errLibrasDetail);
    host.append(errGlossaryWrap);
  }

  const rawDetails = doc.createElement('details');
  rawDetails.className = 'mt-2.5 text-[12px]';
  const rawSummary = doc.createElement('summary');
  rawSummary.className = 'cursor-pointer font-medium text-sub underline contrast:text-hc-sub';
  rawSummary.textContent = 'Ver mensagem original do Python';
  const rawPre = doc.createElement('pre');
  rawPre.setAttribute('lang', 'en');
  rawPre.className = 'mt-2 overflow-x-auto rounded-xl bg-[#111111] p-3 font-mono text-[11.5px] text-[#f7f6f2]';
  rawPre.textContent = String(rawError);
  rawDetails.append(rawSummary, rawPre);
  host.append(rawDetails);

  // Cartão de Apoio Focalizado após 3 erros consecutivos do mesmo tipo
  if (streak.showSupportCard) {
    const supportCard = doc.createElement('div');
    supportCard.className =
      'mt-3 rounded-xl border border-ink/25 bg-surface p-4 contrast:border-hc-ink contrast:bg-hc-surface';

    const sTitle = doc.createElement('p');
    sTitle.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
    sTitle.textContent = `Cartão de Apoio (${streak.count}x ${translated.errorType}) — ${translated.supportCard.title}`;

    const sNote = doc.createElement('p');
    sNote.className = 'mt-1 text-[12.5px] text-sub contrast:text-hc-sub';
    sNote.textContent = 'Errar faz parte do processo. Compare seu código com este mini exemplo comentado por submetas:';

    const sPre = doc.createElement('pre');
    sPre.setAttribute('lang', 'en');
    sPre.className = 'mt-2 overflow-x-auto rounded-xl bg-[#111111] p-3 font-mono text-[12px] text-[#f7f6f2]';
    sPre.textContent = translated.supportCard.code;

    const copyBtn = doc.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className =
      'btn-tactile mt-2.5 min-h-[36px] cursor-pointer rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[12px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    copyBtn.textContent = 'Copiar código + erro para pedir ajuda';
    copyBtn.addEventListener('click', async () => {
      const report = `Erro (${translated.errorType}): ${translated.what}\n${translated.where}\n\nCódigo:\n${currentCode}\n\nTraceback:\n${rawError}`;
      try {
        await navigator.clipboard.writeText(report);
        onToast?.('Código e erro copiados com sucesso.', 'success');
      } catch {
        onToast?.('Não foi possível copiar automaticamente.', 'error');
      }
    });

    supportCard.append(sTitle, sNote, sPre, copyBtn);
    host.append(supportCard);
  }

  return translated;
}

function renderTestResults(host, tests, { doc = document } = {}) {
  host.textContent = '';
  if (!Array.isArray(tests) || tests.length === 0) {
    host.classList.add('hidden');
    return false;
  }

  host.classList.remove('hidden');
  const passedCount = tests.filter((t) => t.passed).length;
  const allPassed = passedCount === tests.length;

  const summary = doc.createElement('div');
  summary.className = `rounded-xl border px-4 py-2.5 text-[13px] font-semibold ${
    allPassed
      ? 'border-[#166534]/30 bg-aura-mint text-[#14532d] contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink'
      : 'border-[#9f1239]/25 bg-aura-rose/70 text-[#881337] contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink'
  }`;
  summary.textContent = allPassed
    ? `[PASSOU] Todos os ${tests.length} testes passaram!`
    : `[ATENÇÃO] ${passedCount} de ${tests.length} testes passaram. Veja os detalhes abaixo:`;

  const ul = doc.createElement('ul');
  ul.className = 'mt-2.5 flex flex-col gap-2';

  for (const t of tests) {
    const li = doc.createElement('li');
    li.className =
      'rounded-xl border border-line bg-canvas px-3.5 py-2.5 text-[12.5px] contrast:border-hc-line contrast:bg-hc-canvas';

    const top = doc.createElement('div');
    top.className = 'flex flex-wrap items-center justify-between gap-2';

    const badge = doc.createElement('span');
    badge.className = t.passed
      ? 'inline-flex items-center gap-1.5 font-semibold text-[#14532d] contrast:text-hc-ink'
      : 'inline-flex items-center gap-1.5 font-semibold text-[#881337] contrast:text-hc-ink';
    badge.append(
      createIcon(t.passed ? 'check' : 'close', { size: 13, strokeWidth: 2.5, doc }),
      doc.createTextNode(t.passed ? `[PASSOU] ${t.label}` : `[FALHOU] ${t.label}`),
    );

    top.append(badge);
    li.append(top);

    if (t.visible === false && !t.passed) {
      const hiddenNote = doc.createElement('p');
      hiddenNote.className = 'mt-1 text-[12px] text-sub contrast:text-hc-sub';
      hiddenNote.textContent =
        'Teste adicional de validação não passou — revise valores de fronteira e casos extremos.';
      li.append(hiddenNote);
    } else if (!t.passed) {
      const diff = doc.createElement('p');
      diff.className = 'mt-1 font-mono text-[12px] text-sub contrast:text-hc-sub';
      diff.setAttribute('lang', 'en');
      if (t.error) {
        diff.textContent = `Erro: ${t.error}`;
      } else {
        diff.textContent = `Esperado: ${JSON.stringify(t.expected)} | Obtido: ${JSON.stringify(t.actual)}`;
      }
      li.append(diff);
    }

    ul.append(li);
  }

  host.append(summary, ul);
  return allPassed;
}

/**
 * Monta um bloco reutilizável de editor CodeMirror 6 + barra acessível (Esc+Tab, Alt+1, Earcons, inputs, Run/Tests).
 */
function buildPythonWorkbench({
  doc = document,
  ariaLabel,
  initialCode,
  tests = [],
  allowInputs = true,
  runner,
  editorsRegistry,
  getGlossary,
  onAfterRun,
  onTestsEvaluated,
  onErrorRecorded,
  onToast,
}) {
  const wrap = doc.createElement('div');
  wrap.className = 'mt-3 flex flex-col gap-3';

  // Aviso obrigatório WCAG 2.1.2 (escape explícito de Tab)
  const keyboardHelp = doc.createElement('p');
  keyboardHelp.className =
    'rounded-xl border border-line bg-canvas px-3.5 py-2 text-[12.5px] text-sub contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-sub';
  keyboardHelp.textContent =
    'Atalhos do editor: pressione Esc e depois Tab (ou Ctrl+M) para sair do editor pelo teclado · Alt+I anuncia linha, indentação e bloco · Ctrl+Enter executa.';

  const toolbar = doc.createElement('div');
  toolbar.className = 'flex flex-wrap items-center justify-between gap-2';

  const leftBtns = doc.createElement('div');
  leftBtns.className = 'flex flex-wrap items-center gap-2';

  const runBtn = doc.createElement('button');
  runBtn.type = 'button';
  runBtn.className =
    'btn-pill-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-[13px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
  runBtn.append(createIcon('play', { size: 13, doc }), doc.createTextNode('Executar (Ctrl+Enter)'));

  const testBtn = doc.createElement('button');
  testBtn.type = 'button';
  testBtn.className =
    'btn-tactile inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-ink bg-aura-mint/85 px-4 py-2 text-[13px] font-semibold text-ink contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
  testBtn.append(createIcon('check', { size: 14, strokeWidth: 2.4, doc }), doc.createTextNode('Rodar testes'));
  if (!tests || tests.length === 0) {
    testBtn.classList.add('hidden');
  }

  const resetBtn = doc.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className =
    'btn-tactile min-h-[44px] cursor-pointer rounded-full border border-line bg-canvas px-4 py-2 text-[12.5px] font-medium text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  resetBtn.textContent = 'Restaurar';

  leftBtns.append(runBtn, testBtn, resetBtn);

  const rightBtns = doc.createElement('div');
  rightBtns.className = 'flex flex-wrap items-center gap-2';

  const earconsBtn = doc.createElement('button');
  earconsBtn.type = 'button';
  earconsBtn.className =
    'btn-tactile inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';

  const announceBtn = doc.createElement('button');
  announceBtn.type = 'button';
  announceBtn.className =
    'btn-tactile min-h-[38px] cursor-pointer rounded-full border border-line bg-canvas px-3 py-1.5 text-[12px] font-medium text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  announceBtn.textContent = 'Anunciar linha (Alt+I)';

  rightBtns.append(earconsBtn, announceBtn);
  toolbar.append(leftBtns, rightBtns);

  const editorHost = doc.createElement('div');
  editorHost.className =
    'overflow-hidden rounded-2xl border border-line bg-surface contrast:border-hc-ink contrast:bg-hc-canvas';

  let inputsField = null;
  let inputsDetails = null;
  if (allowInputs) {
    inputsDetails = doc.createElement('details');
    inputsDetails.className =
      'rounded-xl border border-line bg-canvas px-3.5 py-2 text-[12.5px] contrast:border-hc-line contrast:bg-hc-canvas';
    const summary = doc.createElement('summary');
    summary.className = 'cursor-pointer font-medium text-ink contrast:text-hc-ink';
    summary.textContent = 'Entradas opcionais para input() (uma por linha)';
    inputsField = doc.createElement('textarea');
    inputsField.rows = 2;
    inputsField.placeholder = 'Ex.: Ana\n25';
    inputsField.setAttribute('aria-label', 'Entradas opcionais para a função input em Python');
    inputsField.className =
      'mt-2 w-full rounded-xl border border-line bg-surface p-2.5 font-mono text-[12.5px] text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
    inputsDetails.append(summary, inputsField);
  }

  const pyStatus = doc.createElement('p');
  pyStatus.setAttribute('role', 'status');
  pyStatus.setAttribute('aria-live', 'polite');
  pyStatus.className = 'hidden text-[12px] font-medium text-sub contrast:text-hc-sub';

  const outputWrap = doc.createElement('div');
  outputWrap.setAttribute('role', 'region');
  outputWrap.setAttribute('aria-label', 'Saída do código Python');
  outputWrap.setAttribute('aria-live', 'polite');
  outputWrap.className = 'hidden rounded-2xl border border-line bg-[#111111] p-4 text-[#f7f6f2]';

  const outputLabel = doc.createElement('p');
  outputLabel.className = 'text-[11px] font-semibold tracking-[0.04em] text-white/70 uppercase';
  outputLabel.textContent = 'Saída do programa';
  const outputPre = doc.createElement('pre');
  outputPre.setAttribute('lang', 'en');
  outputPre.className = 'mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-[13px] leading-[1.55] text-[#f7f6f2]';
  outputWrap.append(outputLabel, outputPre);

  const errorHost = doc.createElement('div');
  errorHost.setAttribute('role', 'alert');
  errorHost.className = 'hidden';

  const testsHost = doc.createElement('div');
  testsHost.setAttribute('role', 'status');
  testsHost.setAttribute('aria-live', 'polite');
  testsHost.className = 'hidden';

  const streakTracker = createErrorStreakTracker(3);
  let activeTests = tests;
  let activeStarter = initialCode;

  async function executeCode() {
    setButtonLoading(runBtn, true, 'Executando...');
    pyStatus.classList.remove('hidden');
    pyStatus.textContent = 'Executando código Python no navegador...';
    errorHost.classList.add('hidden');

    const code = editor.getCode();
    const inputs = parseInputLines(inputsField?.value || '');
    const result = await runner.run(code, { inputs });
    setButtonLoading(runBtn, false);
    pyStatus.textContent = result.ok ? 'Execução concluída.' : 'Execução terminou com erro.';

    if (result.stdout) {
      outputWrap.classList.remove('hidden');
      outputPre.textContent = result.stdout;
    } else if (result.ok) {
      outputWrap.classList.remove('hidden');
      outputPre.textContent = '(Código executado sem saída impressa no terminal)';
    } else {
      outputWrap.classList.add('hidden');
    }

    if (!result.ok && result.error) {
      const translated = renderTranslatedError(errorHost, result.error, streakTracker, code, {
        doc,
        onToast,
        getGlossary,
      });
      if (translated) {
        onErrorRecorded?.(translated.errorType);
      }
    } else {
      streakTracker.reset();
      onAfterRun?.({ code, stdout: result.stdout });
    }
  }

  async function executeTests() {
    if (!activeTests || activeTests.length === 0) {
      return;
    }
    setButtonLoading(testBtn, true, 'Testando...');
    pyStatus.classList.remove('hidden');
    pyStatus.textContent = 'Avaliando testes automatizados no navegador...';
    errorHost.classList.add('hidden');

    const code = editor.getCode();
    const inputs = parseInputLines(inputsField?.value || '');
    const result = await runner.runTests(code, activeTests, { inputs });
    setButtonLoading(testBtn, false);

    if (result.stdout) {
      outputWrap.classList.remove('hidden');
      outputPre.textContent = result.stdout;
    } else {
      outputWrap.classList.add('hidden');
    }

    if (result.error) {
      pyStatus.textContent = 'Corrija o erro abaixo antes de rodar os testes novamente.';
      testsHost.classList.add('hidden');
      const translated = renderTranslatedError(errorHost, result.error, streakTracker, code, {
        doc,
        onToast,
        getGlossary,
      });
      if (translated) {
        onErrorRecorded?.(translated.errorType);
      }
      return;
    }

    streakTracker.reset();
    const allPassed = renderTestResults(testsHost, result.tests, { doc });
    pyStatus.textContent = allPassed
      ? 'Todos os testes passaram!'
      : 'Alguns testes precisam de ajuste. Veja a lista abaixo.';
    onTestsEvaluated?.({ allPassed, code, tests: result.tests });
  }

  const editor = createPythonEditor(editorHost, {
    initialCode,
    ariaLabel,
    doc,
    onRun: executeCode,
  });
  editorsRegistry.push(editor);

  function syncEarconsLabel() {
    const enabled = editor.isEarconsEnabled();
    earconsBtn.setAttribute('aria-pressed', String(enabled));
    earconsBtn.textContent = '';
    earconsBtn.append(
      createIcon(enabled ? 'volumeOn' : 'volumeOff', { size: 14, doc }),
      doc.createTextNode(enabled ? 'Tons de indentação: Ligado' : 'Tons de indentação: Desligado'),
    );
  }
  syncEarconsLabel();

  earconsBtn.addEventListener('click', () => {
    editor.setEarconsEnabled(!editor.isEarconsEnabled());
    syncEarconsLabel();
  });

  announceBtn.addEventListener('click', () => {
    editor.announcePosition();
  });

  runBtn.addEventListener('click', executeCode);
  testBtn.addEventListener('click', executeTests);
  resetBtn.addEventListener('click', () => {
    editor.setCode(activeStarter);
    errorHost.classList.add('hidden');
    testsHost.classList.add('hidden');
  });

  wrap.append(keyboardHelp, toolbar, editorHost);
  if (inputsDetails) {
    wrap.append(inputsDetails);
  }
  wrap.append(pyStatus, outputWrap, errorHost, testsHost);

  return Object.freeze({
    element: wrap,
    editor,
    setContext({ starterCode, nextTests }) {
      activeStarter = starterCode || '';
      activeTests = Array.isArray(nextTests) ? nextTests : [];
      editor.setCode(activeStarter);
      testBtn.classList.toggle('hidden', activeTests.length === 0);
      errorHost.classList.add('hidden');
      testsHost.classList.add('hidden');
      outputWrap.classList.add('hidden');
    },
    setStatusMessage(msg) {
      pyStatus.classList.remove('hidden');
      pyStatus.textContent = msg;
    },
  });
}

/**
 * Controlador da Sala de Aula Interativa do Método ABCode (unidades interactive_primm).
 */
export function createInteractiveClassroomController({
  stageContainer,
  onUnitCompleted,
  onNeedAuthReload,
  doc = document,
} = {}) {
  let editors = [];
  let glossaryCache = null;
  let currentRunner = null;

  function ensureRunner(onStatus) {
    if (!currentRunner) {
      currentRunner = createPythonRunner({ onStatus });
      currentRunner.warmup().catch(() => {});
    }
    return currentRunner;
  }

  function destroyEditors() {
    for (const ed of editors) {
      ed.destroy();
    }
    editors = [];
  }

  // Sincroniza paleta CodeMirror 6 sempre que o usuário mudar o tema global
  window.addEventListener('abcode:themechange', () => {
    for (const ed of editors) {
      ed.syncTheme();
    }
  });

  async function ensureGlossary() {
    if (glossaryCache) {
      return glossaryCache;
    }
    try {
      const res = await api.learning.glossary();
      glossaryCache = new Map((res?.terms || []).map((t) => [t.slug, t]));
    } catch {
      glossaryCache = new Map();
    }
    return glossaryCache;
  }

  function renderLockedGuestCard(lesson, nextTarget) {
    destroyEditors();
    stageContainer.textContent = '';

    const card = doc.createElement('div');
    card.className = 'editorial-card p-8 text-center sm:p-10';

    const unitLabel = formatUnitLabel(lesson.unit_code, { includeWeek: true });

    const badge = doc.createElement('span');
    badge.className =
      'inline-flex rounded-full bg-aura-yellow px-3 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-ink uppercase';
    badge.textContent = `${unitLabel.full} · Continuação da trilha`;

    const h2 = doc.createElement('h2');
    h2.className = 'mt-4 text-[25px] leading-[1.15] font-medium tracking-[-0.025em] text-ink contrast:text-hc-ink';
    h2.textContent = `Crie sua conta gratuita para abrir ${unitLabel.short}: ${lesson.title}`;

    const p = doc.createElement('p');
    p.className = 'mx-auto mt-2.5 max-w-xl text-[14.5px] leading-[1.6] text-sub contrast:text-hc-sub';
    p.textContent =
      'A Semana 1 completa e a Unidade 1 da Semana 2 ficam abertas sem cadastro para você testar o editor Python. Crie sua conta gratuita para liberar todas as 8 semanas, os quizzes e o Portfólio Vivo.';

    const actions = doc.createElement('div');
    actions.className = 'mt-6 flex flex-wrap items-center justify-center gap-3';

    const regLink = doc.createElement('a');
    regLink.href = `/cadastrar.html?next=${encodeURIComponent(nextTarget)}`;
    regLink.className =
      'btn-pill-primary inline-flex min-h-[44px] items-center rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
    regLink.textContent = 'Criar conta gratuita e sincronizar';

    const loginLink = doc.createElement('a');
    loginLink.href = `/login.html?next=${encodeURIComponent(nextTarget)}`;
    loginLink.className =
      'btn-tactile inline-flex min-h-[44px] items-center rounded-full border border-line bg-canvas px-6 py-2.5 text-[13.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    loginLink.textContent = 'Já tenho conta';

    actions.append(regLink, loginLink);
    card.append(badge, h2, p, actions);
    stageContainer.append(card);
  }

  async function renderUnit({ lesson, guestMode, hasPrev, hasNext, onPrev, onNext }) {
    destroyEditors();
    stageContainer.textContent = '';

    const nextTarget = `${window.location.pathname}${window.location.search}`;
    if (lesson.locked_for_guest || !lesson.payload) {
      renderLockedGuestCard(lesson, nextTarget);
      return;
    }

    const payload = lesson.payload;
    const unitCode = lesson.unit_code || payload.unit_code || '';
    const unitDisplay = formatUnitLabel(unitCode, { fallbackOrder: lesson.lesson_order || 1, includeWeek: true });
    const guestLocal = guestMode ? getGuestUnitProgress(unitCode) : null;
    const initialStep = guestMode ? guestLocal || {} : lesson.step_progress || {};

    const stepState = {
      predict_done: Boolean(initialStep.predict_done || lesson.completed),
      predict_choice: initialStep.predict_choice || '',
      run_done: Boolean(initialStep.run_done || lesson.completed),
      investigate_done: Boolean(initialStep.investigate_done || lesson.completed),
      modify_done: Boolean(initialStep.modify_done || lesson.completed),
      parsons_done: Boolean(initialStep.parsons_done || lesson.completed),
      make_done: Boolean(initialStep.make_done || lesson.completed),
      selected_make_option: initialStep.selected_make_option || payload.make_challenge?.options?.[0]?.id || '',
      best_code: initialStep.best_code || '',
      hints_used: initialStep.hints_used || 0,
    };

    if (guestMode && guestLocal?.completed) {
      lesson.completed = true;
    }

    async function persistStep(patch) {
      Object.assign(stepState, patch);
      if (guestMode) {
        saveGuestUnitProgress(unitCode, {
          predict_done: stepState.predict_done ? 1 : 0,
          predict_choice: stepState.predict_choice,
          run_done: stepState.run_done ? 1 : 0,
          investigate_done: stepState.investigate_done ? 1 : 0,
          modify_done: stepState.modify_done ? 1 : 0,
          parsons_done: stepState.parsons_done ? 1 : 0,
          make_done: stepState.make_done ? 1 : 0,
          selected_make_option: stepState.selected_make_option,
          best_code: stepState.best_code,
          completed: Boolean(lesson.completed),
        });
      } else {
        try {
          await api.progress.saveStep(lesson.id, patch);
        } catch (err) {
          if (err?.status === 401) {
            onNeedAuthReload?.();
          }
        }
      }
      updateEvidenceChecklist();
    }

    const root = doc.createElement('div');
    root.className = 'flex flex-col gap-6';
    stageContainer.append(root);

    // Banner de visitante (M0 e U1.1 sem login)
    if (guestMode) {
      const guestBanner = doc.createElement('div');
      guestBanner.className =
        'flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/20 bg-aura-yellow/75 px-5 py-3.5 text-[13.5px] text-ink contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
      const gText = doc.createElement('p');
      gText.className = 'font-medium';
      gText.textContent =
        'Modo visitante: Semana 1 e Unidade 1 da Semana 2 abertas sem cadastro. Seu progresso fica salvo neste navegador até criar conta.';
      const gLink = doc.createElement('a');
      gLink.href = `/cadastrar.html?next=${encodeURIComponent(nextTarget)}`;
      gLink.className =
        'btn-tactile inline-flex min-h-[38px] items-center rounded-full bg-ink px-4 py-1.5 text-[12.5px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
      gLink.textContent = 'Criar conta e sincronizar';
      guestBanner.append(gText, gLink);
      root.append(guestBanner);
    }

    // 1. Cabeçalho da Unidade (Feed-up + Tempo honesto + Modo Direto ao Ponto)
    const headerCard = doc.createElement('article');
    headerCard.className = 'editorial-card p-6 sm:p-7';

    const topMeta = doc.createElement('div');
    topMeta.className = 'flex flex-wrap items-center justify-between gap-3';

    const badgesWrap = doc.createElement('div');
    badgesWrap.className = 'flex flex-wrap items-center gap-2';

    const codeBadge = doc.createElement('span');
    codeBadge.className =
      'inline-flex rounded-full bg-aura-sky/90 px-3 py-1 text-[11.5px] font-semibold tracking-[0.04em] text-ink uppercase';
    codeBadge.textContent = `${unitDisplay.short} · ${payload.estimated_minutes || 25} min`;

    const masteryBadge = doc.createElement('span');
    masteryBadge.className =
      'inline-flex rounded-full bg-aura-lilac/85 px-3 py-1 text-[11.5px] font-semibold text-ink';
    const compNames = (payload.competencies || []).map((c) => COMPETENCY_LABELS[c] || c).join(' · ');
    masteryBadge.textContent = `+${payload.mastery_points || 30} Maestria (${compNames})`;

    const doneBadge = doc.createElement('span');
    doneBadge.className = `inline-flex items-center gap-1 rounded-full bg-aura-mint px-3 py-1 text-[11.5px] font-semibold text-[#14532d] contrast:border contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink ${lesson.completed ? '' : 'hidden'}`;
    doneBadge.append(createIcon('check', { size: 12, strokeWidth: 2.5, doc }), doc.createTextNode('Unidade concluída'));

    badgesWrap.append(codeBadge, masteryBadge, doneBadge);

    // Alternador Modo Direto ao Ponto (oculta narrativa do Bito)
    const directToggle = doc.createElement('button');
    directToggle.type = 'button';
    directToggle.className =
      'btn-tactile min-h-[38px] cursor-pointer rounded-full border border-line bg-canvas px-3.5 py-1.5 text-[12px] font-semibold text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';

    const bitoElements = [];
    function syncDirectModeUI() {
      const enabled = isDirectModeEnabled();
      directToggle.setAttribute('aria-pressed', String(enabled));
      directToggle.textContent = enabled ? 'Modo Direto ao Ponto: Ativo' : 'Modo Direto ao Ponto';
      for (const el of bitoElements) {
        el.classList.toggle('hidden', enabled);
      }
    }
    directToggle.addEventListener('click', () => {
      setDirectModeEnabled(!isDirectModeEnabled());
      syncDirectModeUI();
    });

    topMeta.append(badgesWrap, directToggle);

    const h2 = doc.createElement('h2');
    h2.className = 'mt-3 text-[24px] leading-[1.18] font-semibold tracking-[-0.025em] text-ink contrast:text-hc-ink';
    h2.textContent = `${unitDisplay.short} — ${lesson.title}`;

    const ratioNote = doc.createElement('p');
    ratioNote.className = 'mt-1 text-[12.5px] font-medium text-sub contrast:text-hc-sub';
    ratioNote.textContent = payload.active_ratio_note || 'Prática ativa guiada — Método ABCode';

    const feedUpBox = doc.createElement('div');
    feedUpBox.className =
      'mt-4 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
    const feedUpLabel = doc.createElement('p');
    feedUpLabel.className = 'text-[11px] font-semibold tracking-[0.05em] text-sub uppercase contrast:text-hc-sub';
    feedUpLabel.textContent = 'Objetivo desta unidade';
    const feedUpText = doc.createElement('p');
    feedUpText.className = 'mt-1 text-[14.5px] font-medium leading-[1.55] text-ink contrast:text-hc-ink';
    feedUpText.textContent = payload.feed_up;
    feedUpBox.append(feedUpLabel, feedUpText);

    headerCard.append(topMeta, h2, ratioNote, feedUpBox);

    // Nota metacognitiva (Deslauriers et al., 2019 — PDF p. 9)
    if (payload.active_learning_note) {
      const alBox = doc.createElement('div');
      alBox.className =
        'mt-3 rounded-2xl border border-line bg-aura-mint/35 p-4 text-[13.5px] leading-[1.58] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
      alBox.textContent = payload.active_learning_note;
      headerCard.append(alBox);
    }

    root.append(headerCard);

    // Sondagem diagnóstica sem nota + 3 microtarefas de teclado + meta semanal editável (M0 — PDF p. 32)
    if (payload.diagnostic_onboarding) {
      const diag = payload.diagnostic_onboarding;
      const diagCard = doc.createElement('section');
      diagCard.className = 'editorial-card p-6 sm:p-7';

      const dBadge = doc.createElement('span');
      dBadge.className =
        'inline-flex rounded-full bg-aura-sky/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
      dBadge.textContent = 'Ambientação · Sem nota';

      const dTitle = doc.createElement('h3');
      dTitle.className = 'mt-2 text-[19px] font-semibold text-ink contrast:text-hc-ink';
      dTitle.textContent = diag.title;

      const dDesc = doc.createElement('p');
      dDesc.className = 'mt-1 text-[13.5px] text-sub contrast:text-hc-sub';
      dDesc.textContent = diag.description;

      diagCard.append(dBadge, dTitle, dDesc);

      if (Array.isArray(diag.keyboard_microtasks) && diag.keyboard_microtasks.length > 0) {
        const tasksBox = doc.createElement('div');
        tasksBox.className =
          'mt-4 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
        const tasksTitle = doc.createElement('p');
        tasksTitle.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
        tasksTitle.textContent = '3 microtarefas guiadas apenas por teclado (marque ao concluir):';
        const tasksList = doc.createElement('div');
        tasksList.className = 'mt-2.5 flex flex-col gap-2';
        diag.keyboard_microtasks.forEach((taskText, idx) => {
          const label = doc.createElement('label');
          label.className = 'flex cursor-pointer items-start gap-2.5 text-[13px] text-ink contrast:text-hc-ink';
          const cb = doc.createElement('input');
          cb.type = 'checkbox';
          cb.className = 'mt-0.5 h-4 w-4 cursor-pointer accent-ink';
          cb.id = `m0-microtask-${idx}`;
          const span = doc.createElement('span');
          span.textContent = taskText;
          label.append(cb, span);
          tasksList.append(label);
        });
        tasksBox.append(tasksTitle, tasksList);
        diagCard.append(tasksBox);
      }

      // Escolha rápida de meta semanal editável direto no M0 (PDF p. 32)
      const goalBox = doc.createElement('div');
      goalBox.className =
        'mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
      const goalLabel = doc.createElement('label');
      goalLabel.htmlFor = 'm0-weekly-goal-select';
      goalLabel.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
      goalLabel.textContent = 'Defina sua meta semanal (editável a qualquer hora):';
      const goalSelect = doc.createElement('select');
      goalSelect.id = 'm0-weekly-goal-select';
      goalSelect.className = 'editorial-input max-w-[190px] py-1.5 text-[13px]';
      for (const n of [2, 3, 5]) {
        const opt = doc.createElement('option');
        opt.value = String(n);
        opt.textContent = `${n} sessões / semana`;
        if (n === 3) opt.selected = true;
        goalSelect.append(opt);
      }
      const goalBtn = doc.createElement('button');
      goalBtn.type = 'button';
      goalBtn.className =
        'btn-tactile min-h-[38px] cursor-pointer rounded-full bg-ink px-4 py-1.5 text-[12.5px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
      goalBtn.textContent = 'Salvar meta';
      goalBtn.addEventListener('click', async () => {
        const target = Number.parseInt(goalSelect.value, 10);
        if (guestMode) {
          try {
            window.localStorage?.setItem('abcode:weeklyGoalDraft', String(target));
          } catch {
            /* ignore */
          }
          showFloatingToast(`Meta de ${target} sessões/semana salva neste navegador!`, { type: 'success' });
          return;
        }
        try {
          await api.progress.updateGoal(target);
          showFloatingToast(`Meta semanal definida para ${target} sessões/semana!`, { type: 'success' });
        } catch (err) {
          showFloatingToast(err?.message || 'Não foi possível salvar a meta.', { type: 'error' });
        }
      });
      goalBox.append(goalLabel, goalSelect, goalBtn);
      diagCard.append(goalBox);

      root.append(diagCard);
    }

    // 2. Aquecimento de Revisão Espaçada (M2+)
    if (Array.isArray(payload.spaced_warmup) && payload.spaced_warmup.length > 0) {
      const warmupCard = doc.createElement('section');
      warmupCard.className = 'editorial-card p-6';

      const wBadge = doc.createElement('span');
      wBadge.className = 'inline-flex rounded-full bg-aura-peach/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
      wBadge.textContent = 'Aquecimento · Revisão espaçada';
      const wTitle = doc.createElement('h3');
      wTitle.className = 'mt-2 text-[18px] font-semibold text-ink contrast:text-hc-ink';
      wTitle.textContent = 'Relembre antes de avançar';
      warmupCard.append(wBadge, wTitle);

      for (const q of payload.spaced_warmup) {
        const qBox = doc.createElement('div');
        qBox.className = 'mt-3 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
        const qPrompt = doc.createElement('p');
        qPrompt.className = 'text-[14px] font-medium text-ink contrast:text-hc-ink';
        qPrompt.textContent = q.prompt;
        const optsWrap = doc.createElement('div');
        optsWrap.className = 'mt-3 flex flex-col gap-2';
        const fb = doc.createElement('p');
        fb.setAttribute('role', 'status');
        fb.setAttribute('aria-live', 'polite');
        fb.className = 'mt-3 hidden rounded-xl px-3.5 py-2.5 text-[13px] font-medium';

        for (const opt of q.options) {
          const btn = doc.createElement('button');
          btn.type = 'button';
          btn.className =
            'btn-tactile min-h-[40px] cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-left text-[13.5px] text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
          btn.textContent = opt.label;
          btn.addEventListener('click', () => {
            fb.classList.remove('hidden', 'bg-aura-mint', 'text-[#14532d]', 'bg-aura-yellow', 'text-ink');
            if (opt.correct) {
              fb.classList.add('bg-aura-mint', 'text-[#14532d]');
              fb.textContent = `Correto! ${q.feedback}`;
            } else {
              fb.classList.add('bg-aura-yellow', 'text-ink');
              fb.textContent = `Quase lá! ${q.feedback}`;
            }
          });
          optsWrap.append(btn);
        }

        qBox.append(qPrompt, optsWrap, fb);
        warmupCard.append(qBox);
      }

      root.append(warmupCard);
    }

    // 3. Problema Cotidiano (PBL) + Texto Interativo em Português Claro + Glossário Bilíngue
    const theoryCard = doc.createElement('section');
    theoryCard.className = 'editorial-card p-6 sm:p-7';

    const tBadge = doc.createElement('span');
    tBadge.className = 'inline-flex rounded-full bg-aura-yellow/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
    tBadge.textContent = '1. Entenda em Português Claro';

    const tTitle = doc.createElement('h3');
    tTitle.className = 'mt-2 text-[20px] font-semibold tracking-[-0.02em] text-ink contrast:text-hc-ink';
    tTitle.textContent = 'Situação real e conceito';

    const pblBox = doc.createElement('div');
    pblBox.className =
      'mt-3 rounded-2xl border border-line bg-canvas p-4 text-[14.5px] leading-[1.6] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    const pblStrong = doc.createElement('strong');
    pblStrong.textContent = 'Problema cotidiano: ';
    pblBox.append(pblStrong, doc.createTextNode(payload.context_pbl));

    theoryCard.append(tBadge, tTitle, pblBox);

    if (payload.narrative_bito) {
      const bitoBox = doc.createElement('div');
      bitoBox.className =
        'mt-3 flex items-start gap-3 rounded-2xl border border-line bg-aura-sky/35 p-4 text-[13.5px] leading-[1.55] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
      const bitoAvatar = doc.createElement('span');
      bitoAvatar.setAttribute('aria-hidden', 'true');
      bitoAvatar.className =
        'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-ink text-[12px] font-bold text-white contrast:border contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
      bitoAvatar.textContent = 'B';
      const bitoBody = doc.createElement('p');
      const bitoName = doc.createElement('strong');
      bitoName.textContent = 'Bito: ';
      bitoBody.append(bitoName, doc.createTextNode(payload.narrative_bito));
      bitoBox.append(bitoAvatar, bitoBody);
      bitoElements.push(bitoBox);
      theoryCard.append(bitoBox);
    }

    const explanationDiv = doc.createElement('div');
    explanationDiv.className = 'mt-4 flex flex-col gap-3';
    renderFormattedProse(explanationDiv, payload.explanation, doc);
    theoryCard.append(explanationDiv);

    if (payload.notional_machine) {
      const nmBox = doc.createElement('div');
      nmBox.className =
        'mt-4 rounded-2xl border-l-4 border-ink bg-canvas p-4 text-[14px] leading-[1.6] text-ink contrast:border-hc-ink contrast:bg-hc-canvas contrast:text-hc-ink';
      const nmLabel = doc.createElement('span');
      nmLabel.className = 'block text-[11px] font-semibold tracking-[0.05em] text-sub uppercase contrast:text-hc-sub';
      nmLabel.textContent = 'Modelo mental (Máquina nocional)';
      const nmText = doc.createElement('p');
      nmText.className = 'mt-1 font-medium';
      nmText.textContent = payload.notional_machine;
      nmBox.append(nmLabel, nmText);
      theoryCard.append(nmBox);
    }

    // Glossário Bilíngue com Libras
    if (Array.isArray(payload.glossary_terms) && payload.glossary_terms.length > 0) {
      const glossaryWrap = doc.createElement('div');
      glossaryWrap.className = 'mt-5 border-t border-line pt-4 contrast:border-hc-line';

      const gTitle = doc.createElement('p');
      gTitle.className = 'text-[12.5px] font-semibold text-ink contrast:text-hc-ink';
      gTitle.textContent = 'Glossário bilíngue (Português Claro + Libras) — clique ou foque um termo:';

      const chipsRow = doc.createElement('div');
      chipsRow.className = 'mt-2.5 flex flex-wrap gap-2';

      const glossaryDetail = doc.createElement('div');
      glossaryDetail.setAttribute('role', 'region');
      glossaryDetail.setAttribute('aria-live', 'polite');
      glossaryDetail.className =
        'mt-3 hidden rounded-2xl border border-line bg-canvas p-4 text-[13.5px] contrast:border-hc-line contrast:bg-hc-canvas';

      const glossaryMap = await ensureGlossary();
      for (const termKey of payload.glossary_terms) {
        const chip = doc.createElement('button');
        chip.type = 'button';
        chip.className =
          'btn-tactile min-h-[34px] cursor-pointer rounded-full border border-line bg-canvas px-3 py-1 font-mono text-[12.5px] font-medium text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
        chip.textContent = termKey;
        chip.addEventListener('click', () => {
          const rec = glossaryMap.get(termKey);
          glossaryDetail.textContent = '';
          glossaryDetail.classList.remove('hidden');

          const termHead = doc.createElement('p');
          termHead.className = 'font-semibold text-ink contrast:text-hc-ink';
          termHead.textContent = rec ? `${rec.term}${rec.python_keyword ? ` (${rec.python_keyword})` : ''}` : termKey;

          const termDef = doc.createElement('p');
          termDef.className = 'mt-1 text-ink/90 contrast:text-hc-ink';
          termDef.textContent =
            rec?.definition_plain || 'Termo técnico de Python explicado nesta unidade.';

          glossaryDetail.append(termHead, termDef);

          if (rec?.example_code) {
            const ex = doc.createElement('pre');
            ex.setAttribute('lang', 'en');
            ex.className = 'mt-2 overflow-x-auto rounded-xl bg-[#111111] p-2.5 font-mono text-[12px] text-[#f7f6f2]';
            ex.textContent = rec.example_code;
            glossaryDetail.append(ex);
          }

          const librasNote = doc.createElement('div');
          librasNote.className = 'mt-2.5 text-[12.5px] font-medium text-sub contrast:text-hc-sub';
          if (rec?.libras_video_url) {
            const link = doc.createElement('a');
            link.href = rec.libras_video_url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.className = 'underline text-ink contrast:text-hc-ink';
            link.textContent = 'Assistir ao sinal-termo em Libras (~15s) ↗';
            librasNote.append(link);
          } else {
            librasNote.textContent = `Libras: ${rec?.libras_status || 'Sinal em gravação pela comunidade'}`;
          }
          glossaryDetail.append(librasNote);
        });
        chipsRow.append(chip);
      }

      glossaryWrap.append(gTitle, chipsRow, glossaryDetail);
      theoryCard.append(glossaryWrap);
    }

    root.append(theoryCard);

    // 4. Microvídeo Opcional (<= 6 min, expansível, nunca autoplay nem obrigatório)
    if (payload.micro_video) {
      const videoCard = doc.createElement('section');
      videoCard.className = 'editorial-card p-6';

      const details = doc.createElement('details');
      const summary = doc.createElement('summary');
      summary.className =
        'flex cursor-pointer flex-wrap items-center justify-between gap-2 text-[15px] font-semibold text-ink contrast:text-hc-ink';
      const mins = Math.max(1, Math.round((payload.micro_video.duration_seconds || 240) / 60));
      summary.textContent = `Microvídeo opcional (<= ${mins} min): ${payload.micro_video.title}`;

      const body = doc.createElement('div');
      body.className = 'mt-4 flex flex-col gap-3 border-t border-line pt-4 contrast:border-hc-line';

      let videoEl = null;
      if (payload.micro_video.url) {
        videoEl = doc.createElement('video');
        videoEl.controls = true;
        videoEl.preload = 'metadata';
        videoEl.className = 'aspect-video w-full rounded-2xl bg-black';
        videoEl.src = payload.micro_video.url;
        if (payload.micro_video.captions_vtt) {
          const track = doc.createElement('track');
          track.kind = 'captions';
          track.srclang = 'pt-BR';
          track.label = 'Português (BR)';
          track.src = payload.micro_video.captions_vtt;
          track.default = true;
          videoEl.append(track);
        }
        body.append(videoEl);
      } else {
        const notice = doc.createElement('p');
        notice.className =
          'rounded-xl border border-line bg-canvas p-3.5 text-[13.5px] text-sub contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-sub';
        notice.textContent =
          payload.micro_video.status ||
          'Microvídeo opcional em gravação pela comunidade — todo o conteúdo completo está disponível em texto interativo acima.';
        body.append(notice);
      }

      if (Array.isArray(payload.micro_video.transcript_segments) && payload.micro_video.transcript_segments.length > 0) {
        const segTitle = doc.createElement('p');
        segTitle.className = 'text-[12.5px] font-semibold text-ink contrast:text-hc-ink';
        segTitle.textContent = 'Transcrição por trechos (clique para ir ao instante):';
        const segList = doc.createElement('ul');
        segList.className = 'flex flex-col gap-1.5';

        for (const seg of payload.micro_video.transcript_segments) {
          const li = doc.createElement('li');
          const segBtn = doc.createElement('button');
          segBtn.type = 'button';
          segBtn.className =
            'btn-tactile flex w-full cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-canvas px-3 py-2 text-left text-[13px] text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
          const timeBadge = doc.createElement('span');
          timeBadge.className = 'shrink-0 rounded-md bg-ink px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white';
          timeBadge.textContent = seg.time;
          const textSpan = doc.createElement('span');
          textSpan.textContent = seg.text;
          segBtn.append(timeBadge, textSpan);
          segBtn.addEventListener('click', () => {
            if (videoEl) {
              const parts = String(seg.time || '0:0').split(':').map(Number);
              const secs = parts.length === 2 ? parts[0] * 60 + parts[1] : 0;
              videoEl.currentTime = secs;
              videoEl.focus();
            }
          });
          li.append(segBtn);
          segList.append(li);
        }
        body.append(segTitle, segList);
      }

      details.append(summary, body);
      videoCard.append(details);
      root.append(videoCard);
    }

    // 5. Exemplo Resolvido (Subgoal Labeling + Tabela HTML Semântica de Rastreamento)
    if (payload.worked_example) {
      const weCard = doc.createElement('section');
      weCard.className = 'editorial-card p-6 sm:p-7';

      const weBadge = doc.createElement('span');
      weBadge.className = 'inline-flex rounded-full bg-aura-mint/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
      weBadge.textContent = '2. Exemplo resolvido com submetas';

      const weHeader = doc.createElement('div');
      weHeader.className = 'mt-2 flex flex-wrap items-center justify-between gap-2';
      const weTitle = doc.createElement('h3');
      weTitle.className = 'text-[19px] font-semibold text-ink contrast:text-hc-ink';
      weTitle.textContent = payload.worked_example.title;

      const copyExampleBtn = doc.createElement('button');
      copyExampleBtn.type = 'button';
      copyExampleBtn.className =
        'dafi-pill-aura btn-tactile min-h-[36px] cursor-pointer rounded-full px-3.5 py-1 text-[12px] font-semibold text-ink contrast:border contrast:border-hc-line contrast:text-hc-ink';
      copyExampleBtn.textContent = 'Copiar código';
      copyExampleBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(payload.worked_example.code || '');
          copyExampleBtn.textContent = 'Copiado';
          window.setTimeout(() => {
            copyExampleBtn.textContent = 'Copiar código';
          }, 1800);
        } catch {
          showFloatingToast('Não foi possível copiar o exemplo.', { type: 'error' });
        }
      });

      weHeader.append(weTitle, copyExampleBtn);

      const codePre = doc.createElement('pre');
      codePre.setAttribute('lang', 'en');
      codePre.className =
        'mt-3 overflow-x-auto rounded-2xl bg-[#111111] p-5 font-mono text-[13.5px] leading-[1.6] text-[#f7f6f2]';
      const codeEl = doc.createElement('code');
      codeEl.textContent = payload.worked_example.code;
      codePre.append(codeEl);

      weCard.append(weBadge, weHeader, codePre);

      const trace = payload.worked_example.trace_table;
      if (trace?.rows?.length) {
        const tableWrap = doc.createElement('div');
        tableWrap.className = 'mt-5 overflow-x-auto rounded-2xl border border-line contrast:border-hc-line';

        const table = doc.createElement('table');
        table.className = 'w-full border-collapse text-left text-[13px]';

        const caption = doc.createElement('caption');
        caption.className =
          'border-b border-line bg-canvas px-4 py-2.5 text-left text-[12.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
        caption.textContent = trace.caption;

        const thead = doc.createElement('thead');
        thead.className = 'bg-canvas text-[11.5px] uppercase text-sub contrast:bg-hc-canvas contrast:text-hc-sub';
        const trHead = doc.createElement('tr');
        for (const col of ['Passo', 'Linha', 'Ação / Teste', 'Resultado', 'Estado das variáveis', 'Próximo']) {
          const th = doc.createElement('th');
          th.setAttribute('scope', 'col');
          th.className = 'border-b border-line px-3 py-2 font-semibold contrast:border-hc-line';
          th.textContent = col;
          trHead.append(th);
        }
        thead.append(trHead);

        const tbody = doc.createElement('tbody');
        for (const r of trace.rows) {
          const tr = doc.createElement('tr');
          tr.className = 'border-b border-line/70 last:border-b-0 contrast:border-hc-line';
          const cells = [String(r.step), String(r.line), r.action, r.result, r.state, r.next];
          cells.forEach((val, ci) => {
            const td = doc.createElement('td');
            td.className = `px-3 py-2.5 align-top text-ink contrast:text-hc-ink ${ci === 4 ? 'font-mono text-[12px]' : ''}`;
            td.textContent = val;
            tr.append(td);
          });
          tbody.append(tr);
        }

        table.append(caption, thead, tbody);
        tableWrap.append(table);
        weCard.append(tableWrap);
      }

      root.append(weCard);
    }

    // 6. Bancada PRIMM (Prever -> Executar -> Investigar -> Modificar)
    const primmCard = doc.createElement('section');
    primmCard.className = 'editorial-card p-6 sm:p-7';

    const pBadge = doc.createElement('span');
    pBadge.className = 'inline-flex rounded-full bg-aura-lilac/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
    pBadge.textContent = '3. Bancada PRIMM';

    const pTitle = doc.createElement('h3');
    pTitle.className = 'mt-2 text-[20px] font-semibold text-ink contrast:text-hc-ink';
    pTitle.textContent = 'Prever, Executar, Investigar e Modificar';

    // 6.1 Prever (Predict)
    const predictBox = doc.createElement('div');
    predictBox.className = 'mt-4 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
    const predictHeading = doc.createElement('h4');
    predictHeading.className = 'text-[14px] font-semibold text-ink contrast:text-hc-ink';
    predictHeading.textContent = 'Etapa 1 — Prever (registre sua previsão antes de executar)';
    const predictPrompt = doc.createElement('p');
    predictPrompt.className = 'mt-1.5 text-[14px] leading-[1.55] text-ink/90 contrast:text-hc-ink';
    predictPrompt.textContent = payload.primm.predict.prompt;

    const predictOpts = doc.createElement('div');
    predictOpts.className = 'mt-3 flex flex-col gap-2';

    const predictFb = doc.createElement('p');
    predictFb.setAttribute('role', 'status');
    predictFb.setAttribute('aria-live', 'polite');
    predictFb.className = 'mt-3 hidden rounded-xl px-3.5 py-2.5 text-[13px] font-medium';

    const runSection = doc.createElement('div');
    runSection.className = `mt-5 ${stepState.predict_done ? '' : 'hidden'}`;

    const lockedRunNotice = doc.createElement('p');
    lockedRunNotice.className = `mt-3 text-[13px] font-medium text-sub contrast:text-hc-sub ${stepState.predict_done ? 'hidden' : ''}`;
    lockedRunNotice.textContent = 'Escolha uma previsão acima para liberar o editor Python interativo.';

    function showPredictFeedback(opt) {
      predictFb.classList.remove('hidden', 'bg-aura-mint', 'text-[#14532d]', 'bg-aura-yellow', 'text-ink');
      if (opt.correct) {
        predictFb.classList.add('bg-aura-mint', 'text-[#14532d]');
        predictFb.textContent = `Previsão registrada! ${payload.primm.predict.explanation}`;
      } else {
        predictFb.classList.add('bg-aura-yellow', 'text-ink');
        predictFb.textContent = `Previsão registrada — agora execute para ver na prática! ${payload.primm.predict.explanation}`;
      }
      runSection.classList.remove('hidden');
      lockedRunNotice.classList.add('hidden');
    }

    for (const opt of payload.primm.predict.options) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className =
        'btn-tactile min-h-[42px] cursor-pointer rounded-xl border border-line bg-surface px-4 py-2.5 text-left text-[13.5px] text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        showPredictFeedback(opt);
        persistStep({ predict_done: true, predict_choice: opt.id });
      });
      predictOpts.append(btn);
      if (stepState.predict_done && stepState.predict_choice === opt.id) {
        showPredictFeedback(opt);
      }
    }

    predictBox.append(predictHeading, predictPrompt, predictOpts, predictFb, lockedRunNotice);

    // 6.2 Executar + Investigar + Modificar
    const modeTabs = doc.createElement('div');
    modeTabs.className = 'flex flex-wrap gap-2';

    const tabRun = doc.createElement('button');
    tabRun.type = 'button';
    tabRun.className = 'btn-tactile min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-semibold';
    tabRun.textContent = 'Etapa 2 — Executar exemplo';

    const tabModify = doc.createElement('button');
    tabModify.type = 'button';
    tabModify.className = 'btn-tactile min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-semibold';
    tabModify.textContent = 'Etapa 4 — Modificar com testes';

    modeTabs.append(tabRun, tabModify);

    const modeDesc = doc.createElement('p');
    modeDesc.className = 'mt-3 text-[13.5px] leading-[1.55] text-ink contrast:text-hc-ink';

    const runner = ensureRunner((msg) => {
      primmWorkbench?.setStatusMessage(msg);
      makeWorkbench?.setStatusMessage(msg);
    });

    let activePrimmMode = 'run';
    const primmWorkbench = buildPythonWorkbench({
      doc,
      ariaLabel: `Editor Python PRIMM da ${unitDisplay.full}`,
      initialCode: payload.primm.run.starter_code,
      tests: [],
      runner,
      editorsRegistry: editors,
      getGlossary: ensureGlossary,
      onToast: (msg, type) => showFloatingToast(msg, { type }),
      onAfterRun: () => {
        if (guestMode) {
          recordAnonymousD0RunOnce(unitCode);
        }
        persistStep({ run_done: true, clear_error: true, increment_attempt: true });
      },
      onTestsEvaluated: ({ allPassed, code }) => {
        if (guestMode) {
          recordAnonymousD0RunOnce(unitCode);
        }
        if (allPassed) {
          persistStep({ modify_done: true, best_code: code, clear_error: true, increment_attempt: true });
          showFloatingToast('Modificação PRIMM aprovada em todos os testes!', { type: 'success' });
        } else {
          persistStep({ increment_attempt: true });
        }
      },
      onErrorRecorded: (errorType) => {
        persistStep({ error_type: errorType, increment_attempt: true });
      },
    });

    function setPrimmMode(mode) {
      activePrimmMode = mode;
      const isRun = mode === 'run';
      tabRun.className = `btn-tactile min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-semibold ${
        isRun
          ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
          : 'border border-line bg-canvas text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink'
      }`;
      tabModify.className = `btn-tactile min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-[13px] font-semibold ${
        !isRun
          ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
          : 'border border-line bg-canvas text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink'
      }`;
      if (isRun) {
        modeDesc.textContent = payload.primm.run.note || 'Execute o código e compare com a sua previsão.';
        primmWorkbench.setContext({ starterCode: payload.primm.run.starter_code, nextTests: [] });
      } else {
        modeDesc.textContent = payload.primm.modify.prompt;
        primmWorkbench.setContext({
          starterCode: payload.primm.modify.starter_code,
          nextTests: payload.primm.modify.tests || [],
        });
      }
    }

    tabRun.addEventListener('click', () => setPrimmMode('run'));
    tabModify.addEventListener('click', () => setPrimmMode('modify'));
    setPrimmMode(activePrimmMode);

    // 6.3 Investigar
    const invBox = doc.createElement('div');
    invBox.className = 'mt-5 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
    const invTitle = doc.createElement('h4');
    invTitle.className = 'text-[14px] font-semibold text-ink contrast:text-hc-ink';
    invTitle.textContent = 'Etapa 3 — Investigar';
    const invPrompt = doc.createElement('p');
    invPrompt.className = 'mt-1.5 text-[13.5px] text-ink/90 contrast:text-hc-ink';
    invPrompt.textContent = payload.primm.investigate.prompt;
    const invOpts = doc.createElement('div');
    invOpts.className = 'mt-3 flex flex-col gap-2';
    const invFb = doc.createElement('p');
    invFb.setAttribute('role', 'status');
    invFb.setAttribute('aria-live', 'polite');
    invFb.className = 'mt-3 hidden rounded-xl px-3.5 py-2.5 text-[13px] font-medium';

    for (const opt of payload.primm.investigate.options) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.className =
        'btn-tactile min-h-[40px] cursor-pointer rounded-xl border border-line bg-surface px-4 py-2 text-left text-[13.5px] text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        invFb.classList.remove('hidden', 'bg-aura-mint', 'text-[#14532d]', 'bg-aura-yellow', 'text-ink');
        if (opt.correct) {
          invFb.classList.add('bg-aura-mint', 'text-[#14532d]');
          invFb.textContent = `Correto! ${payload.primm.investigate.explanation}`;
          persistStep({ investigate_done: true });
        } else {
          invFb.classList.add('bg-aura-yellow', 'text-ink');
          invFb.textContent = `Revise esse detalhe: ${payload.primm.investigate.explanation}`;
        }
      });
      invOpts.append(btn);
    }
    invBox.append(invTitle, invPrompt, invOpts, invFb);

    runSection.append(modeTabs, modeDesc, primmWorkbench.element, invBox);
    primmCard.append(pBadge, pTitle, predictBox, runSection);
    root.append(primmCard);

    // 7. Problema de Parsons 100% Acessível (WCAG 2.5.7 — Zero drag-and-drop obrigatório)
    if (payload.parsons?.blocks?.length) {
      const parsonsCard = doc.createElement('section');
      parsonsCard.className = 'editorial-card p-6 sm:p-7';

      const paBadge = doc.createElement('span');
      paBadge.className = 'inline-flex rounded-full bg-aura-sky/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
      paBadge.textContent = '4. Problema de Parsons acessível (teclado + mouse)';
      const paTitle = doc.createElement('h3');
      paTitle.className = 'mt-2 text-[19px] font-semibold text-ink contrast:text-hc-ink';
      paTitle.textContent = 'Monte o código na ordem e indentação certas';
      const paPrompt = doc.createElement('p');
      paPrompt.className = 'mt-1.5 text-[14px] leading-[1.55] text-sub contrast:text-hc-sub';
      paPrompt.textContent = payload.parsons.prompt;

      const parsonsHost = doc.createElement('div');
      parsonsHost.className = 'mt-4';

      mountParsonsProblem(parsonsHost, payload.parsons, {
        doc,
        onSolved: () => {
          persistStep({ parsons_done: true });
          showFloatingToast('Problema de Parsons concluído com sucesso!', { type: 'success' });
        },
      });

      parsonsCard.append(paBadge, paTitle, paPrompt, parsonsHost);
      root.append(parsonsCard);
    }

    // 8. Desafio "Make" com escolha autônoma (2-3 opções) + Dicas em 3 níveis + Soluções da Comunidade
    const makeCard = doc.createElement('section');
    makeCard.className = 'editorial-card p-6 sm:p-7';

    const mBadge = doc.createElement('span');
    mBadge.className = 'inline-flex rounded-full bg-aura-peach/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
    mBadge.textContent = '5. Desafio Make · Escolha seu contexto';
    const mTitle = doc.createElement('h3');
    mTitle.className = 'mt-2 text-[20px] font-semibold text-ink contrast:text-hc-ink';
    mTitle.textContent = 'Construa sua própria solução';
    const mPrompt = doc.createElement('p');
    mPrompt.className = 'mt-1.5 text-[14px] leading-[1.55] text-sub contrast:text-hc-sub';
    mPrompt.textContent = payload.make_challenge.prompt;

    const optionsRow = doc.createElement('div');
    optionsRow.className = 'mt-4 flex flex-wrap gap-2';

    const optDescBox = doc.createElement('div');
    optDescBox.className =
      'mt-3 rounded-2xl border border-line bg-canvas p-4 text-[14px] leading-[1.55] text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';

    const visibleTestsBox = doc.createElement('div');
    visibleTestsBox.className = 'mt-3 text-[12.5px] text-sub contrast:text-hc-sub';

    const options = payload.make_challenge.options || [];
    let selectedOption = options.find((o) => o.id === stepState.selected_make_option) || options[0];

    const communityWrap = doc.createElement('div');
    communityWrap.className = `mt-5 border-t border-line pt-4 contrast:border-hc-line ${stepState.make_done || lesson.completed ? '' : 'hidden'}`;

    const makeWorkbench = buildPythonWorkbench({
      doc,
      ariaLabel: `Editor Python do Desafio Make da ${unitDisplay.full}`,
      initialCode: stepState.best_code || selectedOption?.starter_code || '',
      tests: selectedOption?.tests || [],
      runner,
      editorsRegistry: editors,
      getGlossary: ensureGlossary,
      onToast: (msg, type) => showFloatingToast(msg, { type }),
      onAfterRun: () => {
        if (guestMode) {
          recordAnonymousD0RunOnce(unitCode);
        }
      },
      onTestsEvaluated: ({ allPassed, code }) => {
        if (guestMode) {
          recordAnonymousD0RunOnce(unitCode);
        }
        if (allPassed) {
          persistStep({
            make_done: true,
            selected_make_option: selectedOption?.id || '',
            best_code: code,
            clear_error: true,
            increment_attempt: true,
          });
          communityWrap.classList.remove('hidden');
          showFloatingToast('Desafio Make aprovado! Agora você pode concluir a unidade.', { type: 'success' });
        } else {
          persistStep({ increment_attempt: true });
        }
      },
      onErrorRecorded: (errorType) => {
        persistStep({ error_type: errorType, increment_attempt: true });
      },
    });

    function selectMakeOption(opt) {
      selectedOption = opt;
      stepState.selected_make_option = opt.id;
      for (const btn of optionsRow.querySelectorAll('button')) {
        const active = btn.dataset.optionId === opt.id;
        btn.setAttribute('aria-pressed', String(active));
        btn.className = `btn-tactile min-h-[40px] cursor-pointer rounded-full px-4 py-1.5 text-[12.5px] font-semibold ${
          active
            ? 'bg-ink text-white contrast:bg-hc-ink contrast:text-hc-canvas'
            : 'border border-line bg-canvas text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink'
        }`;
      }
      optDescBox.textContent = opt.description;

      const visTests = (opt.tests || []).filter((t) => t.visible !== false);
      const hiddenCount = (opt.tests || []).length - visTests.length;
      visibleTestsBox.textContent = `Casos de teste: ${visTests.length} visíveis (${visTests.map((t) => t.label).join('; ')})${hiddenCount > 0 ? ` + ${hiddenCount} teste adicional de validação.` : '.'}`;

      makeWorkbench.setContext({
        starterCode: opt.starter_code,
        nextTests: opt.tests || [],
      });
    }

    for (const opt of options) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.dataset.optionId = opt.id;
      btn.textContent = opt.title;
      btn.addEventListener('click', () => selectMakeOption(opt));
      optionsRow.append(btn);
    }
    if (selectedOption) {
      selectMakeOption(selectedOption);
    }

    // Dicas graduais em 3 níveis (NUNCA reduzem pontuação)
    const hints = payload.make_challenge.hints || [];
    const hintsWrap = doc.createElement('div');
    hintsWrap.className = 'mt-4 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
    const hintsTop = doc.createElement('div');
    hintsTop.className = 'flex flex-wrap items-center justify-between gap-2';
    const hintsLabel = doc.createElement('p');
    hintsLabel.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
    hintsLabel.textContent = 'Precisa de uma pista? (Usar dicas nunca reduz sua pontuação)';
    const revealHintBtn = doc.createElement('button');
    revealHintBtn.type = 'button';
    revealHintBtn.className =
      'btn-tactile min-h-[36px] cursor-pointer rounded-full border border-line bg-surface px-3.5 py-1 text-[12px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
    const hintsList = doc.createElement('ol');
    hintsList.className = 'mt-2.5 flex flex-col gap-2 text-[13px] text-ink/90 contrast:text-hc-ink';

    let revealedHints = Math.min(hints.length, stepState.hints_used || 0);
    function renderHints() {
      hintsList.textContent = '';
      for (let i = 0; i < revealedHints; i += 1) {
        const li = doc.createElement('li');
        li.className = 'rounded-xl bg-surface px-3.5 py-2 contrast:bg-hc-surface';
        li.textContent = `Dica ${i + 1}: ${hints[i]}`;
        hintsList.append(li);
      }
      if (revealedHints >= hints.length) {
        revealHintBtn.disabled = true;
        revealHintBtn.textContent = 'Todas as 3 dicas exibidas';
      } else {
        revealHintBtn.disabled = false;
        revealHintBtn.textContent = `Revelar dica ${revealedHints + 1} de ${hints.length}`;
      }
    }
    revealHintBtn.addEventListener('click', () => {
      if (revealedHints < hints.length) {
        revealedHints += 1;
        renderHints();
        persistStep({ hints_used: revealedHints });
      }
    });
    renderHints();
    hintsTop.append(hintsLabel, revealHintBtn);
    hintsWrap.append(hintsTop, hintsList);

    // Soluções alternativas da comunidade (liberadas apenas após passar no Make)
    if (Array.isArray(payload.community_solutions) && payload.community_solutions.length > 0) {
      const cDetails = doc.createElement('details');
      const cSummary = doc.createElement('summary');
      cSummary.className = 'cursor-pointer text-[14px] font-semibold text-ink contrast:text-hc-ink';
      cSummary.textContent = `Ver soluções alternativas da comunidade (${payload.community_solutions.length})`;
      const cGrid = doc.createElement('div');
      cGrid.className = 'mt-3 flex flex-col gap-3';
      for (const sol of payload.community_solutions) {
        const box = doc.createElement('div');
        box.className = 'rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
        const sHead = doc.createElement('p');
        sHead.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
        sHead.textContent = `${sol.title} — ${sol.author}`;
        const sPre = doc.createElement('pre');
        sPre.setAttribute('lang', 'en');
        sPre.className = 'mt-2 overflow-x-auto rounded-xl bg-[#111111] p-3.5 font-mono text-[12.5px] text-[#f7f6f2]';
        sPre.textContent = sol.code;
        box.append(sHead, sPre);
        cGrid.append(box);
      }
      cDetails.append(cSummary, cGrid);
      communityWrap.append(cDetails);
    }

    makeCard.append(mBadge, mTitle, mPrompt, optionsRow, optDescBox, visibleTestsBox, makeWorkbench.element, hintsWrap, communityWrap);
    root.append(makeCard);

    // 9. Conclusão por Evidência + Navegação + Micro-Pulso opcional
    const finishCard = doc.createElement('section');
    finishCard.className = 'editorial-card p-6 sm:p-7';

    const fTitle = doc.createElement('h3');
    fTitle.className = 'text-[18px] font-semibold text-ink contrast:text-hc-ink';
    fTitle.textContent = 'Conclusão por evidência verificada';

    const fNote = doc.createElement('p');
    fNote.className = 'mt-1 text-[13.5px] text-sub contrast:text-hc-sub';
    fNote.textContent =
      'No Método ABCode, os Pontos de Maestria são conquistados com prática comprovada (nunca por cliques passivos):';

    const checkList = doc.createElement('ul');
    checkList.className = 'mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3';

    const evPredictEl = doc.createElement('li');
    const evPracticeEl = doc.createElement('li');
    const evMakeEl = doc.createElement('li');
    checkList.append(evPredictEl, evPracticeEl, evMakeEl);

    const navBar = doc.createElement('div');
    navBar.className = 'mt-5 flex flex-wrap items-center justify-between gap-3';

    const prevBtn = doc.createElement('button');
    prevBtn.type = 'button';
    prevBtn.disabled = !hasPrev;
    prevBtn.className =
      'btn-tactile inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2 text-[13px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    prevBtn.textContent = '← Unidade anterior';
    prevBtn.addEventListener('click', () => onPrev?.());

    const completeBtn = doc.createElement('button');
    completeBtn.type = 'button';
    completeBtn.className =
      'btn-pill-primary min-h-[44px] cursor-pointer rounded-full bg-ink px-6 py-2.5 text-[13.5px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-45 contrast:bg-hc-ink contrast:text-hc-canvas';

    const nextBtn = doc.createElement('button');
    nextBtn.type = 'button';
    nextBtn.disabled = !hasNext;
    nextBtn.className =
      'btn-tactile inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-4 py-2 text-[13px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    nextBtn.textContent = 'Próxima unidade →';
    nextBtn.addEventListener('click', () => onNext?.());

    navBar.append(prevBtn, completeBtn, nextBtn);

    // Micro-pulso opcional (2 cliques) exibido após conclusão
    const pulseWrap = doc.createElement('div');
    pulseWrap.className = `mt-5 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas ${lesson.completed ? '' : 'hidden'}`;

    const bitoCelebrate = doc.createElement('p');
    bitoCelebrate.className =
      'mb-3 rounded-xl bg-aura-mint/70 px-3.5 py-2.5 text-[13px] font-medium text-[#14532d] contrast:border contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink';
    bitoCelebrate.textContent =
      'Bito: Missão cumprida com código testado! Cada unidade vencida fortalece seu mapa de competências.';
    bitoElements.push(bitoCelebrate);

    const pulseTitle = doc.createElement('p');
    pulseTitle.className = 'text-[13.5px] font-semibold text-ink contrast:text-hc-ink';
    pulseTitle.textContent = 'Pulso rápido opcional (2 cliques) — como foi esta unidade?';

    const clarityRow = doc.createElement('div');
    clarityRow.className = 'mt-2.5 flex flex-wrap items-center gap-1.5';
    const clarityLabel = doc.createElement('span');
    clarityLabel.className = 'mr-1 text-[12.5px] text-sub contrast:text-hc-sub';
    clarityLabel.textContent = 'Clareza (1–5):';
    clarityRow.append(clarityLabel);

    let selectedClarity = 5;
    let selectedChallenge = 'na_medida';

    const clarityBtns = [];
    for (let n = 1; n <= 5; n += 1) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.dataset.val = String(n);
      b.className =
        'btn-tactile min-h-[34px] min-w-[34px] cursor-pointer rounded-full border border-line bg-surface text-[12.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      b.textContent = String(n);
      b.addEventListener('click', () => {
        selectedClarity = n;
        syncPulseButtons();
      });
      clarityBtns.push(b);
      clarityRow.append(b);
    }

    const challengeRow = doc.createElement('div');
    challengeRow.className = 'mt-2.5 flex flex-wrap items-center gap-2';
    const challengeChoices = [
      { id: 'muito_facil', label: 'Muito fácil' },
      { id: 'na_medida', label: 'Na medida' },
      { id: 'pesado_demais', label: 'Pesado demais' },
    ];
    const challengeBtns = [];
    for (const ch of challengeChoices) {
      const b = doc.createElement('button');
      b.type = 'button';
      b.dataset.val = ch.id;
      b.className =
        'btn-tactile min-h-[34px] cursor-pointer rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      b.textContent = ch.label;
      b.addEventListener('click', () => {
        selectedChallenge = ch.id;
        syncPulseButtons();
      });
      challengeBtns.push(b);
      challengeRow.append(b);
    }

    function syncPulseButtons() {
      for (const b of clarityBtns) {
        const active = Number(b.dataset.val) === selectedClarity;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('bg-ink', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('bg-surface', !active);
      }
      for (const b of challengeBtns) {
        const active = b.dataset.val === selectedChallenge;
        b.setAttribute('aria-pressed', String(active));
        b.classList.toggle('bg-ink', active);
        b.classList.toggle('text-white', active);
        b.classList.toggle('bg-surface', !active);
      }
    }
    syncPulseButtons();

    const blockerInput = doc.createElement('input');
    blockerInput.type = 'text';
    blockerInput.maxLength = 300;
    blockerInput.placeholder = 'Opcional: algo travou ou ficou confuso?';
    blockerInput.setAttribute('aria-label', 'Comentário opcional sobre dificuldades na unidade');
    blockerInput.className =
      'mt-2.5 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-[13px] text-ink contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';

    const sendPulseBtn = doc.createElement('button');
    sendPulseBtn.type = 'button';
    sendPulseBtn.className =
      'btn-tactile mt-2.5 min-h-[38px] cursor-pointer rounded-full bg-ink px-4 py-1.5 text-[12.5px] font-semibold text-white contrast:bg-hc-ink contrast:text-hc-canvas';
    sendPulseBtn.textContent = 'Enviar pulso';
    sendPulseBtn.addEventListener('click', async () => {
      if (guestMode) {
        showFloatingToast('Obrigado! Crie sua conta gratuita para salvar seus feedbacks e histórico.', { type: 'info' });
        return;
      }
      setButtonLoading(sendPulseBtn, true, 'Enviando...');
      try {
        await api.learning.submitPulse({
          lesson_id: lesson.id,
          clarity_rating: selectedClarity,
          challenge_level: selectedChallenge,
          blocker_note: blockerInput.value.trim(),
        });
        setButtonLoading(sendPulseBtn, false);
        sendPulseBtn.disabled = true;
        sendPulseBtn.textContent = 'Pulso registrado';
        showFloatingToast('Obrigado pelo retorno! Isso ajuda a aprimorar a trilha.', { type: 'success' });
      } catch (err) {
        setButtonLoading(sendPulseBtn, false);
        showFloatingToast(err?.message || 'Erro ao enviar pulso.', { type: 'error' });
      }
    });

    pulseWrap.append(bitoCelebrate, pulseTitle, clarityRow, challengeRow, blockerInput, sendPulseBtn);

    function formatEvidencePill(el, ok, label) {
      el.className = `flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12.5px] font-semibold ${
        ok
          ? 'border-[#166534]/30 bg-aura-mint text-[#14532d] contrast:border-hc-ink contrast:bg-hc-surface contrast:text-hc-ink'
          : 'border-line bg-canvas text-sub contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-sub'
      }`;
      el.textContent = '';
      el.append(createIcon(ok ? 'check' : 'circle', { size: 13, strokeWidth: 2.3, doc }), doc.createTextNode(label));
    }

    function updateEvidenceChecklist() {
      const practiceOk = stepState.modify_done || stepState.parsons_done;
      formatEvidencePill(evPredictEl, stepState.predict_done, '1. Previsão PRIMM');
      formatEvidencePill(evPracticeEl, practiceOk, '2. Modificar ou Parsons');
      formatEvidencePill(evMakeEl, stepState.make_done, '3. Testes do Desafio Make');

      const allReady = stepState.predict_done && practiceOk && stepState.make_done;
      if (lesson.completed) {
        completeBtn.disabled = false;
        completeBtn.textContent = 'Unidade concluída';
        doneBadge.classList.remove('hidden');
        pulseWrap.classList.remove('hidden');
      } else {
        completeBtn.disabled = !allReady;
        completeBtn.textContent = allReady
          ? `Concluir unidade (+${payload.mastery_points || 30} Maestria)`
          : 'Complete as 3 evidências para concluir';
      }
    }

    completeBtn.addEventListener('click', async () => {
      if (lesson.completed) {
        showFloatingToast('Esta unidade já foi concluída.', { type: 'info' });
        return;
      }
      if (guestMode) {
        lesson.completed = true;
        saveGuestUnitProgress(unitCode, {
          predict_done: 1,
          run_done: stepState.run_done ? 1 : 0,
          investigate_done: stepState.investigate_done ? 1 : 0,
          modify_done: stepState.modify_done ? 1 : 0,
          parsons_done: stepState.parsons_done ? 1 : 0,
          make_done: 1,
          selected_make_option: stepState.selected_make_option,
          best_code: stepState.best_code,
          completed: true,
        });
        updateEvidenceChecklist();
        spawnXpFloat(completeBtn, `+${payload.mastery_points || 30} Maestria`);
        showFloatingToast(
          'Unidade concluída no modo visitante! Crie sua conta gratuita para migrar seu progresso.',
          { type: 'success' },
        );
        onUnitCompleted?.();
        return;
      }

      setButtonLoading(completeBtn, true, 'Validando evidências...');
      try {
        const res = await api.progress.complete(lesson.id, {
          predict_done: stepState.predict_done,
          modify_done: stepState.modify_done,
          parsons_done: stepState.parsons_done,
          make_done: stepState.make_done,
        });
        lesson.completed = true;
        setButtonLoading(completeBtn, false);
        updateEvidenceChecklist();
        replayAnimation(doneBadge, 'ab-pop');
        if (!res.already_completed) {
          spawnXpFloat(completeBtn, `+${res.mastery_earned || payload.mastery_points || 30} Maestria`);
          showFloatingToast(
            `Unidade concluída! +${res.mastery_earned || res.xp_earned} Pontos de Maestria registrados.`,
            { type: 'success' },
          );
        }
        onUnitCompleted?.();
      } catch (err) {
        setButtonLoading(completeBtn, false);
        showFloatingToast(err?.message || 'Erro ao concluir unidade.', { type: 'error' });
      }
    });

    const isModuleProject = unitCode === 'U0.2' || unitCode === 'U1.4' || unitCode === 'U2.4' || unitCode === 'U3.4' || unitCode === 'U4.4';
    let selfAssessWrap = null;
    if (isModuleProject) {
      selfAssessWrap = doc.createElement('div');
      selfAssessWrap.className =
        'mt-4 rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
      const saTitle = doc.createElement('p');
      saTitle.className = 'text-[13px] font-semibold text-ink contrast:text-hc-ink';
      saTitle.textContent = 'Autoavaliação do Microprojeto:';
      const saItems = [
        'Testei meu código com valores normais e casos de fronteira.',
        'Os nomes de variáveis e funções estão claros em português simples.',
        'Consigo explicar em voz alta (ou por escrito) por que minha solução funciona.',
      ];
      const saList = doc.createElement('div');
      saList.className = 'mt-2 flex flex-col gap-1.5';
      saItems.forEach((text) => {
        const lbl = doc.createElement('label');
        lbl.className = 'flex cursor-pointer items-start gap-2 text-[12.5px] text-ink contrast:text-hc-ink';
        const cb = doc.createElement('input');
        cb.type = 'checkbox';
        cb.className = 'mt-0.5 h-4 w-4 cursor-pointer accent-ink';
        const span = doc.createElement('span');
        span.textContent = text;
        lbl.append(cb, span);
        saList.append(lbl);
      });
      selfAssessWrap.append(saTitle, saList);
    }

    finishCard.append(fTitle, fNote, checkList);
    if (selfAssessWrap) {
      finishCard.append(selfAssessWrap);
    }
    finishCard.append(navBar, pulseWrap);
    root.append(finishCard);

    syncDirectModeUI();
    updateEvidenceChecklist();
  }

  /**
   * Abre o painel acessível de Validação Rápida ("Já sei este módulo") para M1–M4.
   */
  async function openModuleValidationModal(moduleSlug, { guestMode, onValidated } = {}) {
    const existing = doc.getElementById('ab-module-validation-modal');
    existing?.remove();

    let validations;
    try {
      const res = await api.learning.moduleValidations();
      validations = res?.validations || [];
    } catch {
      validations = [];
    }
    const spec = validations.find((v) => v.module_slug === moduleSlug);
    if (!spec) {
      showFloatingToast('Validação rápida indisponível para este módulo.', { type: 'info' });
      return;
    }

    const overlay = doc.createElement('div');
    overlay.id = 'ab-module-validation-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', spec.title);
    overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs';

    const dialog = doc.createElement('div');
    dialog.className =
      'editorial-card max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6 sm:p-7 contrast:border-2 contrast:border-hc-ink';

    const top = doc.createElement('div');
    top.className = 'flex items-start justify-between gap-3';
    const titleWrap = doc.createElement('div');
    const badge = doc.createElement('span');
    badge.className = 'inline-flex rounded-full bg-aura-yellow px-3 py-0.5 text-[11px] font-semibold text-ink uppercase';
    badge.textContent = `Já sei este módulo · ${spec.module_slug.toUpperCase()}`;
    const h3 = doc.createElement('h3');
    h3.className = 'mt-2 text-[20px] font-semibold text-ink contrast:text-hc-ink';
    h3.textContent = spec.title;
    titleWrap.append(badge, h3);

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Fechar validação rápida');
    closeBtn.className =
      'btn-tactile inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border border-line bg-canvas px-3.5 py-1 text-[12.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
    closeBtn.append(doc.createTextNode('Fechar'), createIcon('close', { size: 14, doc }));

    top.append(titleWrap, closeBtn);

    const promptEl = doc.createElement('p');
    promptEl.className = 'mt-2 text-[14px] leading-[1.55] text-sub contrast:text-hc-sub';
    promptEl.textContent = spec.prompt;

    const modalEditors = [];
    const runner = ensureRunner();
    const wb = buildPythonWorkbench({
      doc,
      ariaLabel: `Editor de validação rápida ${spec.module_slug}`,
      initialCode: spec.starter_code,
      tests: spec.tests,
      allowInputs: false,
      runner,
      editorsRegistry: modalEditors,
      onToast: (msg, type) => showFloatingToast(msg, { type }),
      onTestsEvaluated: async ({ allPassed, code }) => {
        if (!allPassed) {
          return;
        }
        if (guestMode) {
          showFloatingToast('Validação aprovada! Crie sua conta gratuita para registrar no seu mapa de competências.', {
            type: 'success',
          });
          return;
        }
        try {
          const res = await api.progress.submitModuleValidation({
            course_slug: 'python',
            module_slug: spec.module_slug,
            validation_type: 'fast_track',
            code_snapshot: code,
            competency: spec.competency,
            mastery_points: spec.mastery_points || 40,
          });
          showFloatingToast(
            res.newly_validated
              ? `Módulo ${spec.module_slug.toUpperCase()} validado! +${res.mastery_earned} Pontos de Maestria.`
              : `Módulo ${spec.module_slug.toUpperCase()} já estava validado.`,
            { type: 'success' },
          );
          onValidated?.(spec.module_slug);
        } catch (err) {
          showFloatingToast(err?.message || 'Erro ao registrar validação.', { type: 'error' });
        }
      },
    });

    function cleanup() {
      for (const ed of modalEditors) {
        ed.destroy();
      }
      overlay.remove();
    }

    closeBtn.addEventListener('click', cleanup);
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        cleanup();
      }
    });

    dialog.append(top, promptEl, wb.element);
    overlay.append(dialog);
    doc.body.append(overlay);
    closeBtn.focus();
  }

  return Object.freeze({
    renderUnit,
    openModuleValidationModal,
    destroy() {
      destroyEditors();
      currentRunner?.destroy();
    },
  });
}
