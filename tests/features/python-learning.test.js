import { describe, expect, it, vi } from 'vitest';
import { initAccessibility, preprocessPythonForSpeech } from '../../client/src/features/accessibility.js';
import { renderWeeklyLearningMap } from '../../client/src/features/learning-map.js';
import { evaluateParsonsSolution, mountParsonsProblem } from '../../client/src/features/parsons.js';
import {
  SUPPORTED_EXCEPTIONS,
  createErrorStreakTracker,
  translatePythonError,
} from '../../client/src/features/python-error-translator.js';
import { openWeekQuizModal, openWeekStoryModal } from '../../client/src/features/week-quiz.js';
import { createStorageAdapter } from '../../client/src/services/storage.js';

describe('Tradutor Pedagógico das 20 Exceções Python (pt-BR)', () => {
  it('traduz todas as 20 exceções obrigatórias com o quê, onde, próximo passo e cartão de apoio', () => {
    expect(SUPPORTED_EXCEPTIONS).toHaveLength(20);

    for (const exc of SUPPORTED_EXCEPTIONS) {
      const tb = `Traceback (most recent call last):\n  File "<exec>", line 4, in <module>\n    x = 1 / 0\n        ^~~~~\n${exc}: detalhe técnico de exemplo`;
      const result = translatePythonError(tb);
      expect(result.errorType).toBe(exc);
      expect(result.lineNumber).toBe(4);
      expect(result.what.length).toBeGreaterThan(15);
      expect(result.where).toContain('linha 4');
      expect(result.nextStep.length).toBeGreaterThan(15);
      expect(result.caretHighlight).toContain('^~~~~');
      expect(result.supportCard.code.length).toBeGreaterThan(10);
    }
  });

  it('aciona Cartão de Apoio Focalizado após 3 erros consecutivos do mesmo tipo e zera no sucesso', () => {
    const tracker = createErrorStreakTracker(3);
    expect(tracker.recordError('NameError').showSupportCard).toBe(false);
    expect(tracker.recordError('NameError').showSupportCard).toBe(false);
    const third = tracker.recordError('NameError');
    expect(third.count).toBe(3);
    expect(third.showSupportCard).toBe(true);

    // Outro tipo reinicia contagem
    expect(tracker.recordError('TypeError').count).toBe(1);
    tracker.reset();
    expect(tracker.getState().count).toBe(0);
  });
});

describe('Motor e Interface Acessível de Problemas de Parsons (WCAG 2.5.7)', () => {
  const u23Blocks = [
    { id: 'b1', code: 'if velocidade < 10:', indent: 0, correct_order: 0 },
    { id: 'b2', code: 'status = "Lenta"', indent: 4, correct_order: 1 },
    { id: 'b3', code: 'elif velocidade <= 49:', indent: 0, correct_order: 2 },
    { id: 'b4', code: 'status = "Moderada"', indent: 4, correct_order: 3 },
    { id: 'b5', code: 'else:', indent: 0, correct_order: 4 },
    { id: 'b6', code: 'status = "Rápida"', indent: 4, correct_order: 5 },
    {
      id: 'd1',
      code: 'else velocidade >= 50:',
      indent: 0,
      distractor: true,
      feedback: 'Erro clássico! O else nunca recebe condição em Python.',
    },
  ];

  it('detecta distrator, ordem incorreta, indentação incorreta e aprova solução exata', () => {
    const withDistractor = evaluateParsonsSolution([{ id: 'd1', indent: 0 }], u23Blocks);
    expect(withDistractor.passed).toBe(false);
    expect(withDistractor.feedback).toContain('else nunca recebe condição');

    const wrongIndent = evaluateParsonsSolution(
      [
        { id: 'b1', indent: 0 },
        { id: 'b2', indent: 0 },
        { id: 'b3', indent: 0 },
        { id: 'b4', indent: 4 },
        { id: 'b5', indent: 0 },
        { id: 'b6', indent: 4 },
      ],
      u23Blocks,
    );
    expect(wrongIndent.passed).toBe(false);
    expect(wrongIndent.feedback).toContain('indentação');

    const correct = evaluateParsonsSolution(
      [
        { id: 'b1', indent: 0 },
        { id: 'b2', indent: 4 },
        { id: 'b3', indent: 0 },
        { id: 'b4', indent: 4 },
        { id: 'b5', indent: 0 },
        { id: 'b6', indent: 4 },
      ],
      u23Blocks,
    );
    expect(correct.passed).toBe(true);
  });

  it('monta controles 100% operáveis por teclado/botões sem drag-and-drop obrigatório', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const onSolved = vi.fn();

    mountParsonsProblem(
      host,
      {
        prompt: 'Monte o código.',
        blocks: [
          { id: 'a', code: 'if True:', indent: 0, correct_order: 0 },
          { id: 'b', code: 'print("ok")', indent: 4, correct_order: 1 },
        ],
      },
      { doc: document, onSolved },
    );

    // Adiciona blocos clicando nos botões acessíveis
    const addA = host.querySelector('button[aria-label="Adicionar bloco if True:"]');
    addA.click();
    const addB = host.querySelector('button[aria-label="Adicionar bloco print(\\"ok\\")"]') ||
      Array.from(host.querySelectorAll('button')).find((b) => b.getAttribute('aria-label')?.includes('print'));
    addB.click();

    // Indenta a linha 2 em +4 espaços
    const indentBtn = host.querySelector('button[aria-label="Indentar linha 2 em +4 espaços"]');
    indentBtn.click();

    // Verifica montagem
    const verifyBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Verificar montagem');
    verifyBtn.click();

    expect(onSolved).toHaveBeenCalledTimes(1);
    host.remove();
  });
});

describe('Pré-processador Python para Leitura em Voz Alta e 3 Temas Auditados', () => {
  it('converte operadores Python em texto legível para síntese de voz pt-BR', () => {
    const spoken = preprocessPythonForSpeech('if x != 0 and x <= 10: total += x // 2');
    expect(spoken).toContain('diferente de');
    expect(spoken).toContain('menor ou igual a');
    expect(spoken).toContain('soma e atribui');
    expect(spoken).toContain('divisão inteira');
  });

  it('alterna os 3 temas auditados e ativa Modo Leitura Estruturada', () => {
    document.documentElement.className = '';
    document.body.className = '';
    document.body.innerHTML = `
      <div data-a11y-bar>
        <button data-a11y-action="toggle-comfort-dark" aria-pressed="false"></button>
        <button data-a11y-action="toggle-contrast" aria-pressed="false"></button>
        <button data-a11y-action="toggle-dyslexia" aria-pressed="false"></button>
        <button data-a11y-action="speech-rate">1x</button>
      </div>
    `;

    const storage = createStorageAdapter(null);
    const ctrl = initAccessibility({ doc: document, win: window, storage });

    expect(ctrl.getThemeMode()).toBe('editorial-light');

    document.querySelector('[data-a11y-action="toggle-comfort-dark"]').click();
    expect(ctrl.getThemeMode()).toBe('comfort-dark');
    expect(document.documentElement.classList.contains('comfort-dark')).toBe(true);

    document.querySelector('[data-a11y-action="toggle-contrast"]').click();
    expect(ctrl.getThemeMode()).toBe('high-contrast');
    expect(document.documentElement.classList.contains('comfort-dark')).toBe(false);
    expect(document.documentElement.classList.contains('high-contrast')).toBe(true);

    document.querySelector('[data-a11y-action="toggle-dyslexia"]').click();
    expect(document.documentElement.classList.contains('structured-reading')).toBe(true);

    const rateBtn = document.querySelector('[data-a11y-action="speech-rate"]');
    rateBtn.click();
    expect(rateBtn.textContent).toBe('1.25x');
  });
});

describe('Mapa Visual em S, Alternador Lista Detalhada, Storytelling e Quiz Semanal', () => {
  const sampleWeek = {
    week_number: 1,
    module_id: 'm0',
    title: 'Semana 1 · Primeiros Passos sem Barreiras',
    subtitle: 'Ambiente acessível e primeiro programa',
    district_name: 'Praça das Boas-Vindas',
    emblem: 'Chave da Praça Aberta',
    estimated_label: '1h 30m',
    theme_accent: 'sky',
    skills: ['Acessibilidade', 'print()'],
    unit_codes: ['U0.1', 'U0.2'],
    storytelling: {
      opening_title: 'A Chegada à Cidade Aberta',
      bito_role: 'Anfitrião da Praça',
      mission_goal: 'Ajustar seu espaço e emitir seu primeiro comando Python.',
      closing_celebration: 'Praça iluminada com sucesso!',
      scenes: [
        { title: 'Cena 1', text: 'Bem-vindo à Cidade Aberta.', bito_quote: 'Vamos começar sem barreiras!' },
        { title: 'Cena 2', text: 'Cada semana traz prática real.', bito_quote: 'No seu ritmo.' },
      ],
    },
    quiz: {
      title: 'Quiz da Semana 1',
      passing_percent: 60,
      mastery_points: 40,
      questions: [
        {
          id: 'q1',
          type: 'choice',
          prompt: 'Qual comando exibe texto no terminal em Python?',
          code: 'print("Olá")',
          options: [
            { id: 'a', label: 'print()', correct: true, explanation: 'print() envia texto para a saída padrão.' },
            { id: 'b', label: 'echo()', correct: false, explanation: 'echo não é função padrão de Python.' },
            { id: 'c', label: 'show()', correct: false, explanation: 'show() não existe nativamente em Python.' },
            { id: 'd', label: 'write()', correct: false, explanation: 'Use print() para exibir no terminal.' },
          ],
        },
      ],
    },
  };

  const sampleLessons = [
    { id: 1, unit_code: 'U0.1', title: 'Seu espaço acessível', completed: true, estimated_minutes: 30, payload: { mastery_points: 20 } },
    { id: 2, unit_code: 'U0.2', title: 'Primeiro programa', completed: false, estimated_minutes: 35, payload: { mastery_points: 30 } },
  ];

  it('renderiza Mapa Visual em S e alterna para Lista Detalhada preservando callbacks', () => {
    const host = document.createElement('div');
    document.body.append(host);
    const onOpenStory = vi.fn();
    const onOpenUnit = vi.fn();
    const onOpenQuiz = vi.fn();

    renderWeeklyLearningMap({
      container: host,
      weeks: [sampleWeek],
      lessons: sampleLessons,
      guestMode: true,
      onOpenStory,
      onOpenUnit,
      onOpenQuiz,
      doc: document,
    });

    expect(host.querySelector('.ab-s-trail-board')).toBeTruthy();
    expect(host.querySelectorAll('.ab-s-node-btn').length).toBe(4); // Story + 2 units + Quiz

    // Verifica rótulos claros para leitores de tela ("Unidade 1", nunca "U0.1") e ícones SVG (zero emojis)
    const unitBtn = Array.from(host.querySelectorAll('.ab-s-node-btn')).find((b) =>
      b.getAttribute('aria-label')?.includes('Unidade 1 da Semana 1'),
    );
    expect(unitBtn).toBeTruthy();
    expect(unitBtn.querySelector('svg')).toBeTruthy();
    expect(host.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);

    // Alterna para modo Lista
    const listBtn = Array.from(host.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Lista');
    listBtn.click();
    expect(host.querySelector('.ab-s-trail-board')).toBeNull();
    expect(host.textContent).toContain('História da Semana 1');
    expect(host.textContent).toContain('Unidade 1 — Seu espaço acessível');
    expect(host.textContent).toContain('Quiz da Semana 1');

    host.remove();
  });

  it('executa leitor de Storytelling e Quiz Visual (guest) sem cronômetro e sem emojis', async () => {
    const onStoryCompleted = vi.fn();
    const onStartFirstUnit = vi.fn();
    openWeekStoryModal(sampleWeek, { doc: document, guestMode: true, onStoryCompleted, onStartFirstUnit });

    const modal = document.getElementById('ab-week-story-modal');
    expect(modal).toBeTruthy();
    expect(modal.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    const nextStoryBtn = Array.from(modal.querySelectorAll('button')).find((b) => b.textContent.includes('Próxima cena'));
    nextStoryBtn.click();
    const startBtn = Array.from(modal.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Iniciar Unidade 1 da Semana 1'),
    );
    startBtn.click();
    expect(onStoryCompleted).toHaveBeenCalledWith(1);
    expect(onStartFirstUnit).toHaveBeenCalledTimes(1);

    const onQuizFinished = vi.fn();
    openWeekQuizModal(sampleWeek, { doc: document, guestMode: true, onQuizFinished });
    const quizModal = document.getElementById('ab-week-quiz-modal');
    expect(quizModal).toBeTruthy();
    expect(quizModal.textContent).toContain('01 / 01');
    expect(quizModal.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);

    // Seleciona alternativa correta (opção A com ícone SVG)
    quizModal.querySelector('[data-quiz-option-btn="a"]').click();
    expect(quizModal.textContent).toContain('Correto:');

    const finishBtn = Array.from(quizModal.querySelectorAll('button')).find((b) => b.textContent.includes('Ver resultado'));
    finishBtn.click();
    await new Promise((r) => setTimeout(r, 10));

    expect(onQuizFinished).toHaveBeenCalledTimes(1);
    expect(quizModal.textContent).toContain('Semana 1 aprovada');
    quizModal.remove();
  });
});
