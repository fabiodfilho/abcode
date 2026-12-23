/**
 * Motor e interface 100% acessível (WCAG 2.5.7 — ZERO drag-and-drop obrigatório)
 * para Problemas de Parsons com controle de ordem, indentação em múltiplos de 4 espaços
 * e feedback pedagógico específico para distratores.
 */

/**
 * Avalia a solução montada pelo estudante em um Problema de Parsons.
 * @param {Array<{id: string, indent: number}>} placedBlocks
 * @param {Array<{id: string, code: string, indent: number, correct_order?: number, distractor?: boolean, feedback?: string}>} specBlocks
 */
export function evaluateParsonsSolution(placedBlocks, specBlocks) {
  const byId = new Map(specBlocks.map((b) => [b.id, b]));
  const expected = specBlocks
    .filter((b) => !b.distractor)
    .sort((a, b) => (a.correct_order ?? 0) - (b.correct_order ?? 0));

  if (!Array.isArray(placedBlocks) || placedBlocks.length === 0) {
    return {
      passed: false,
      feedback: 'Adicione os blocos na área de montagem antes de verificar.',
      distractorHit: null,
      indentErrors: [],
      orderErrors: [],
    };
  }

  // 1. Verifica distratores usados
  for (const placed of placedBlocks) {
    const spec = byId.get(placed.id);
    if (spec?.distractor) {
      return {
        passed: false,
        feedback:
          spec.feedback ||
          `O bloco "${spec.code}" é um distrator (contém um erro clássico). Remova-o e escolha a alternativa correta.`,
        distractorHit: spec,
        indentErrors: [],
        orderErrors: [],
      };
    }
  }

  // 2. Verifica quantidade de blocos corretos
  if (placedBlocks.length !== expected.length) {
    const missing = expected.length - placedBlocks.length;
    return {
      passed: false,
      feedback:
        missing > 0
          ? `Ainda faltam ${missing} ${missing === 1 ? 'bloco' : 'blocos'} para completar a solução.`
          : 'Há blocos extras na montagem. Revise se algum bloco foi duplicado.',
      distractorHit: null,
      indentErrors: [],
      orderErrors: [],
    };
  }

  // 3. Verifica ordem e indentação linha a linha
  const orderErrors = [];
  const indentErrors = [];

  for (let i = 0; i < expected.length; i += 1) {
    const want = expected[i];
    const got = placedBlocks[i];
    if (got.id !== want.id) {
      orderErrors.push({ position: i + 1, expectedCode: want.code, actualId: got.id });
    } else if ((got.indent ?? 0) !== (want.indent ?? 0)) {
      indentErrors.push({
        position: i + 1,
        code: want.code,
        expectedIndent: want.indent ?? 0,
        actualIndent: got.indent ?? 0,
      });
    }
  }

  if (orderErrors.length > 0) {
    const first = orderErrors[0];
    return {
      passed: false,
      feedback: `A ordem na linha ${first.position} ainda não está certa. Pense em qual instrução precisa acontecer antes nessa posição.`,
      distractorHit: null,
      indentErrors,
      orderErrors,
    };
  }

  if (indentErrors.length > 0) {
    const first = indentErrors[0];
    const direction = first.actualIndent < first.expectedIndent ? 'aumente (+4)' : 'diminua (-4)';
    return {
      passed: false,
      feedback: `A ordem está correta! Ajuste a indentação da linha ${first.position} ("${first.code}"): ${direction} o recuo para ${first.expectedIndent} espaços.`,
      distractorHit: null,
      indentErrors,
      orderErrors,
    };
  }

  return {
    passed: true,
    feedback: 'Excelente! Todos os blocos estão na ordem e na indentação exatas (sem distratores).',
    distractorHit: null,
    indentErrors: [],
    orderErrors: [],
  };
}

function deterministicShuffle(blocks) {
  const copy = [...blocks];
  // Embaralhamento determinístico leve para evitar que venha já resolvido sem depender de Math.random instável
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = (i * 7 + 3) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Monta o componente interativo de Problema de Parsons 100% operável por teclado e mouse.
 */
export function mountParsonsProblem(container, parsonsSpec, { doc = document, onSolved } = {}) {
  if (!container || !parsonsSpec?.blocks?.length) {
    return null;
  }

  const allBlocks = deterministicShuffle(parsonsSpec.blocks);
  let placed = [];
  let solved = false;

  container.textContent = '';

  const liveRegion = doc.createElement('div');
  liveRegion.className = 'sr-only';
  liveRegion.setAttribute('aria-live', 'polite');
  liveRegion.setAttribute('aria-atomic', 'true');

  function announce(msg) {
    liveRegion.textContent = '';
    window.setTimeout(() => {
      liveRegion.textContent = msg;
    }, 20);
  }

  const layout = doc.createElement('div');
  layout.className = 'grid grid-cols-1 gap-4 lg:grid-cols-2';

  const bankCol = doc.createElement('div');
  bankCol.className = 'rounded-2xl border border-line bg-canvas p-4 contrast:border-hc-line contrast:bg-hc-canvas';
  const bankTitle = doc.createElement('h4');
  bankTitle.className = 'text-[13px] font-semibold tracking-[0.02em] text-ink uppercase contrast:text-hc-ink';
  bankTitle.textContent = '1. Blocos disponíveis (adicione os necessários)';
  const bankList = doc.createElement('ul');
  bankList.className = 'mt-3 flex flex-col gap-2';
  bankCol.append(bankTitle, bankList);

  const stageCol = doc.createElement('div');
  stageCol.className = 'rounded-2xl border border-line bg-surface p-4 contrast:border-hc-line contrast:bg-hc-surface';
  const stageTitle = doc.createElement('h4');
  stageTitle.className = 'text-[13px] font-semibold tracking-[0.02em] text-ink uppercase contrast:text-hc-ink';
  stageTitle.textContent = '2. Sua montagem (ajuste ordem e indentação)';
  const stageList = doc.createElement('ol');
  stageList.className = 'mt-3 flex flex-col gap-2.5';
  stageCol.append(stageTitle, stageList);

  layout.append(bankCol, stageCol);

  const actionsBar = doc.createElement('div');
  actionsBar.className = 'mt-4 flex flex-wrap items-center gap-3';

  const verifyBtn = doc.createElement('button');
  verifyBtn.type = 'button';
  verifyBtn.className =
    'btn-pill-primary min-h-[44px] cursor-pointer rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
  verifyBtn.textContent = 'Verificar montagem';

  const resetBtn = doc.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className =
    'btn-tactile min-h-[44px] cursor-pointer rounded-full border border-line bg-canvas px-4 py-2 text-[13px] font-medium text-ink hover:border-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  resetBtn.textContent = 'Limpar montagem';

  const feedbackBox = doc.createElement('div');
  feedbackBox.setAttribute('role', 'status');
  feedbackBox.setAttribute('aria-live', 'polite');
  feedbackBox.className = 'mt-3 hidden rounded-xl border px-4 py-3 text-[13.5px] font-medium';

  actionsBar.append(verifyBtn, resetBtn);
  container.append(liveRegion, layout, actionsBar, feedbackBox);

  function render() {
    const placedIds = new Set(placed.map((p) => p.id));

    bankList.textContent = '';
    const available = allBlocks.filter((b) => !placedIds.has(b.id));
    if (available.length === 0) {
      const empty = doc.createElement('li');
      empty.className = 'text-[13px] text-sub contrast:text-hc-sub';
      empty.textContent = 'Todos os blocos foram movidos para a montagem.';
      bankList.append(empty);
    } else {
      for (const block of available) {
        const li = doc.createElement('li');
        li.className =
          'flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 contrast:border-hc-line contrast:bg-hc-surface';

        const codeEl = doc.createElement('code');
        codeEl.setAttribute('lang', 'en');
        codeEl.className = 'font-mono text-[13px] text-ink contrast:text-hc-ink';
        codeEl.textContent = block.code;

        const addBtn = doc.createElement('button');
        addBtn.type = 'button';
        addBtn.className =
          'btn-tactile min-h-[36px] cursor-pointer rounded-full bg-aura-sky/90 px-3 py-1 text-[12px] font-semibold text-ink';
        addBtn.setAttribute('aria-label', `Adicionar bloco ${block.code}`);
        addBtn.textContent = '+ Adicionar';
        addBtn.addEventListener('click', () => {
          placed.push({ id: block.id, code: block.code, indent: 0 });
          announce(`Bloco adicionado na linha ${placed.length}, indentação 0 espaços.`);
          render();
        });

        li.append(codeEl, addBtn);
        bankList.append(li);
      }
    }

    stageList.textContent = '';
    if (placed.length === 0) {
      const empty = doc.createElement('li');
      empty.className =
        'rounded-xl border border-dashed border-line p-4 text-center text-[13px] text-sub contrast:border-hc-line contrast:text-hc-sub';
      empty.textContent = 'Use o botão "+ Adicionar" para montar seu código linha por linha com teclado ou mouse.';
      stageList.append(empty);
      return;
    }

    placed.forEach((item, idx) => {
      const li = doc.createElement('li');
      li.className =
        'flex flex-col gap-2 rounded-xl border border-line bg-canvas p-3 contrast:border-hc-line contrast:bg-hc-canvas';

      const codeRow = doc.createElement('div');
      codeRow.className = 'flex items-center justify-between gap-2';

      const codeWrap = doc.createElement('div');
      codeWrap.className = 'flex items-center gap-2 overflow-x-auto';
      codeWrap.style.paddingLeft = `${item.indent * 6}px`;

      const lineTag = doc.createElement('span');
      lineTag.className =
        'inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-line/80 px-1.5 text-[10.5px] font-semibold text-ink contrast:bg-hc-surface contrast:text-hc-ink';
      lineTag.textContent = String(idx + 1);

      const codeEl = doc.createElement('code');
      codeEl.setAttribute('lang', 'en');
      codeEl.className = 'font-mono text-[13px] font-medium text-ink contrast:text-hc-ink';
      codeEl.textContent = item.code;

      codeWrap.append(lineTag, codeEl);

      const indentBadge = doc.createElement('span');
      indentBadge.className = 'shrink-0 text-[11px] font-medium text-sub contrast:text-hc-sub';
      indentBadge.textContent = `${item.indent} esp.`;

      codeRow.append(codeWrap, indentBadge);

      const controls = doc.createElement('div');
      controls.className = 'flex flex-wrap items-center gap-1.5';

      function makeCtrl(label, ariaLabel, disabled, onClick) {
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.disabled = disabled;
        btn.setAttribute('aria-label', ariaLabel);
        btn.className =
          'btn-tactile min-h-[32px] cursor-pointer rounded-lg border border-line bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink disabled:cursor-not-allowed disabled:opacity-40 contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
        btn.textContent = label;
        btn.addEventListener('click', onClick);
        return btn;
      }

      controls.append(
        makeCtrl('↑ Acima', `Mover linha ${idx + 1} acima`, idx === 0, () => {
          [placed[idx - 1], placed[idx]] = [placed[idx], placed[idx - 1]];
          announce(`Bloco movido para a linha ${idx}.`);
          render();
        }),
        makeCtrl('↓ Abaixo', `Mover linha ${idx + 1} abaixo`, idx === placed.length - 1, () => {
          [placed[idx + 1], placed[idx]] = [placed[idx], placed[idx + 1]];
          announce(`Bloco movido para a linha ${idx + 2}.`);
          render();
        }),
        makeCtrl('→ +4', `Indentar linha ${idx + 1} em +4 espaços`, item.indent >= 12, () => {
          item.indent = Math.min(12, item.indent + 4);
          announce(`Linha ${idx + 1} indentada para ${item.indent} espaços (nível ${item.indent / 4}).`);
          render();
        }),
        makeCtrl('← -4', `Desindentar linha ${idx + 1} em -4 espaços`, item.indent <= 0, () => {
          item.indent = Math.max(0, item.indent - 4);
          announce(`Linha ${idx + 1} recuada para ${item.indent} espaços (nível ${item.indent / 4}).`);
          render();
        }),
        makeCtrl('Remover', `Remover linha ${idx + 1}`, false, () => {
          placed.splice(idx, 1);
          announce(`Bloco removido da montagem.`);
          render();
        }),
      );

      li.append(codeRow, controls);
      stageList.append(li);
    });
  }

  verifyBtn.addEventListener('click', () => {
    const result = evaluateParsonsSolution(placed, parsonsSpec.blocks);
    feedbackBox.classList.remove(
      'hidden',
      'bg-aura-mint',
      'text-[#14532d]',
      'border-[#166534]/25',
      'bg-aura-rose',
      'text-[#881337]',
      'border-[#9f1239]/25',
    );
    if (result.passed) {
      solved = true;
      feedbackBox.classList.add('bg-aura-mint', 'text-[#14532d]', 'border-[#166534]/25');
      feedbackBox.textContent = `[PASSOU] ${result.feedback}`;
      onSolved?.(result);
    } else {
      feedbackBox.classList.add('bg-aura-rose', 'text-[#881337]', 'border-[#9f1239]/25');
      feedbackBox.textContent = `[AJUSTE NECESSÁRIO] ${result.feedback}`;
    }
  });

  resetBtn.addEventListener('click', () => {
    placed = [];
    feedbackBox.classList.add('hidden');
    announce('Montagem limpa.');
    render();
  });

  render();

  return Object.freeze({
    isSolved: () => solved,
    getPlaced: () => placed.map((p) => ({ ...p })),
  });
}
