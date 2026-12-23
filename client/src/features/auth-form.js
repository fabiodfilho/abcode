import { api } from '../services/api.js';
import { migrateGuestProgressIfPresent } from './guest-progress.js';
import { setButtonLoading } from './motion.js';

/**
 * Controla os formulários de Login (`data-auth-form="login"`) e
 * Cadastro (`data-auth-form="register"`) integrados à API REST `/api/auth/*`.
 */
export function initAuthForm({
  doc = document,
  authApi = api.auth,
  navigate = (url) => {
    window.location.href = url;
  },
} = {}) {
  const form = doc.querySelector('[data-auth-form]');
  if (!form) {
    return;
  }

  const mode = form.getAttribute('data-auth-form');
  const nameFieldWrap = form.querySelector('[data-register-only]');
  if (nameFieldWrap && mode === 'register') {
    nameFieldWrap.classList.remove('hidden');
  }

  const statusBox = form.querySelector('[data-auth-status]');
  const submitBtn = form.querySelector('button[type="submit"]');

  function showStatus(message, type) {
    if (!statusBox) {
      return;
    }
    statusBox.textContent = message;
    statusBox.classList.remove('hidden', 'bg-aura-rose', 'text-[#9f1239]', 'bg-aura-mint', 'text-[#166534]');
    if (type === 'error') {
      statusBox.classList.add('bg-aura-rose', 'text-[#9f1239]');
    } else {
      statusBox.classList.add('bg-aura-mint', 'text-[#166534]');
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const nameInput = form.querySelector('input[name="name"]');
    const emailInput = form.querySelector('input[name="email"]');
    const passwordInput = form.querySelector('input[name="password"]');
    const rememberInput = form.querySelector('input[name="remember"]');

    const payload = {
      name: nameInput?.value?.trim() || '',
      email: emailInput?.value?.trim() || '',
      password: passwordInput?.value || '',
      remember: Boolean(rememberInput?.checked),
    };

    if (submitBtn) {
      setButtonLoading(submitBtn, true, mode === 'register' ? 'Cadastrando...' : 'Entrando...');
    }

    try {
      const response = mode === 'register' ? await authApi.register(payload) : await authApi.login(payload);
      const migration = await migrateGuestProgressIfPresent();
      const role = response?.user?.role;
      const defaultTarget = role === 'admin' || role === 'instructor' ? '/admin' : '/dashboard';
      const rawNext = new URLSearchParams(window.location.search).get('next') || '';
      let safeNext = '';
      if (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('\\')) {
        try {
          const parsed = new URL(rawNext, window.location.origin);
          if (parsed.origin === window.location.origin) {
            safeNext = `${parsed.pathname}${parsed.search}${parsed.hash}`;
          }
        } catch {
          safeNext = '';
        }
      }
      const target = safeNext || defaultTarget;
      const migratedNote =
        migration.migrated > 0 ? ` Seu progresso local (${migration.migrated} unidade(s)) foi sincronizado.` : '';
      showStatus(
        `${mode === 'register' ? 'Cadastro realizado com sucesso!' : 'Login realizado com sucesso!'}${migratedNote} Redirecionando...`,
        'success',
      );
      window.setTimeout(() => navigate(target), 450);
    } catch (err) {
      showStatus(err?.message || 'Não foi possível concluir a autenticação.', 'error');
      if (submitBtn) {
        setButtonLoading(submitBtn, false);
      }
    }
  });
}
