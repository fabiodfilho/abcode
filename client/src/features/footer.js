import { TEAM_GITHUB_LINKS } from '../config/constants.js';
import { api } from '../services/api.js';

export function pickRandomLink(links = TEAM_GITHUB_LINKS, randomFn = Math.random) {
  if (!Array.isArray(links) || links.length === 0) {
    return null;
  }
  const index = Math.floor(randomFn() * links.length);
  return links[index] ?? links[0];
}

function openAccessibilityBarrierModal(doc = document) {
  const existing = doc.getElementById('ab-a11y-report-modal');
  existing?.remove();

  const params = new URLSearchParams(window.location.search);
  const currentPath = `${window.location.pathname}${window.location.search}`;
  const currentUnit = (params.get('unidade') || '').trim().toUpperCase();

  const overlay = doc.createElement('div');
  overlay.id = 'ab-a11y-report-modal';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Reportar barreira de acessibilidade');
  overlay.className = 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs';

  const card = doc.createElement('div');
  card.className =
    'editorial-card w-full max-w-lg p-6 sm:p-7 contrast:border-2 contrast:border-hc-ink';

  const head = doc.createElement('div');
  head.className = 'flex items-start justify-between gap-3';
  const titleWrap = doc.createElement('div');
  const badge = doc.createElement('span');
  badge.className = 'inline-flex rounded-full bg-aura-sky/90 px-2.5 py-0.5 text-[11px] font-semibold text-ink uppercase';
  badge.textContent = 'Acessibilidade · WCAG 3.2.6';
  const h2 = doc.createElement('h2');
  h2.className = 'mt-2 text-[20px] font-semibold text-ink contrast:text-hc-ink';
  h2.textContent = 'Reportar barreira de acessibilidade';
  titleWrap.append(badge, h2);

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className =
    'btn-tactile min-h-[38px] cursor-pointer rounded-full border border-line bg-canvas px-3.5 py-1 text-[12.5px] font-semibold text-ink contrast:border-hc-line contrast:bg-hc-canvas contrast:text-hc-ink';
  closeBtn.textContent = 'Fechar ✕';
  head.append(titleWrap, closeBtn);

  const intro = doc.createElement('p');
  intro.className = 'mt-2 text-[13.5px] leading-[1.55] text-sub contrast:text-hc-sub';
  intro.textContent =
    'Encontrou algum obstáculo de teclado, leitura de tela, contraste ou Libras? Conte rapidamente — não pedimos dados pessoais.';

  const form = doc.createElement('form');
  form.className = 'mt-4 flex flex-col gap-3.5';

  const descLabel = doc.createElement('label');
  descLabel.className = 'flex flex-col gap-1.5 text-[13px] font-medium text-ink contrast:text-hc-ink';
  descLabel.textContent = 'Descreva a barreira encontrada *';
  const descInput = doc.createElement('textarea');
  descInput.required = true;
  descInput.minLength = 8;
  descInput.maxLength = 600;
  descInput.rows = 3;
  descInput.placeholder = 'Ex.: Botão difícil de alcançar por Tab ou contraste baixo em...';
  descInput.className = 'editorial-input';
  descLabel.append(descInput);

  const librasLabel = doc.createElement('label');
  librasLabel.className = 'flex flex-col gap-1.5 text-[13px] font-medium text-ink contrast:text-hc-ink';
  librasLabel.textContent = 'Link opcional de vídeo em Libras (https://)';
  const librasInput = doc.createElement('input');
  librasInput.type = 'url';
  librasInput.placeholder = 'https://...';
  librasInput.className = 'editorial-input';
  librasLabel.append(librasInput);

  const status = doc.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.className = 'hidden rounded-xl px-3.5 py-2.5 text-[13px] font-medium';

  const submitBtn = doc.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className =
    'btn-pill-primary min-h-[44px] cursor-pointer rounded-full bg-ink px-5 py-2.5 text-[13.5px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
  submitBtn.textContent = 'Enviar relato';

  const ghIssueLink = doc.createElement('a');
  ghIssueLink.href = `https://github.com/04julxa/ABCode/issues/new?labels=accessibility&title=${encodeURIComponent(`Acessibilidade: ${currentUnit || currentPath}`)}`;
  ghIssueLink.target = '_blank';
  ghIssueLink.rel = 'noopener noreferrer';
  ghIssueLink.className =
    'text-center text-[12px] font-medium text-sub underline hover:text-ink contrast:text-hc-sub contrast:hover:text-hc-ink';
  ghIssueLink.textContent = 'Ou abrir issue pública com rótulo accessibility no GitHub ↗';

  form.append(descLabel, librasLabel, status, submitBtn, ghIssueLink);

  function close() {
    overlay.remove();
  }
  closeBtn.addEventListener('click', close);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    submitBtn.disabled = true;
    status.classList.remove('hidden', 'bg-aura-mint', 'text-[#14532d]', 'bg-aura-rose', 'text-[#881337]');
    try {
      await api.learning.submitAccessibilityReport({
        page_path: currentPath,
        unit_code: currentUnit,
        description: descInput.value.trim(),
        libras_video_url: librasInput.value.trim(),
      });
      status.classList.add('bg-aura-mint', 'text-[#14532d]');
      status.textContent = 'Relato enviado com sucesso! Obrigado por tornar a ABCode mais acessível.';
      descInput.value = '';
      librasInput.value = '';
      window.setTimeout(close, 1600);
    } catch (err) {
      submitBtn.disabled = false;
      status.classList.add('bg-aura-rose', 'text-[#881337]');
      status.textContent = err?.message || 'Não foi possível enviar o relato agora.';
    }
  });

  card.append(head, intro, form);
  overlay.append(card);
  doc.body.append(overlay);
  descInput.focus();
}

export function initFooter({
  doc = document,
  links = TEAM_GITHUB_LINKS,
  randomFn = Math.random,
  navigate = (url) => {
    window.location.href = url;
  },
} = {}) {
  const button = doc.querySelector('[data-github-redirect]');
  if (button) {
    button.addEventListener('click', (event) => {
      event.preventDefault();
      const target = pickRandomLink(links, randomFn);
      if (target) {
        navigate(target);
      }
    });
  }

  const reportBtn = doc.querySelector('[data-report-a11y-barrier]');
  if (reportBtn) {
    reportBtn.addEventListener('click', () => openAccessibilityBarrierModal(doc));
  }
}
