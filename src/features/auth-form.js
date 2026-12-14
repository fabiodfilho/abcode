import { authService as defaultAuthService } from '../services/auth.js';

/**
 * Controla os formulários de Login (`data-auth-form="login"`) e
 * Cadastro (`data-auth-form="register"`).
 */
export function initAuthForm({
  doc = document,
  auth = defaultAuthService,
  notify = (message) => window.alert(message),
  navigate = (url) => {
    window.location.href = url;
  },
} = {}) {
  const form = doc.querySelector('[data-auth-form]');
  if (!form) {
    return;
  }

  const mode = form.getAttribute('data-auth-form');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const emailInput = form.querySelector('input[name="email"]');
    const passwordInput = form.querySelector('input[name="password"]');
    const rememberInput = form.querySelector('input[name="remember"]');

    const payload = {
      email: emailInput?.value ?? '',
      password: passwordInput?.value ?? '',
      remember: Boolean(rememberInput?.checked),
    };

    try {
      if (mode === 'register') {
        const result = await auth.register(payload);
        if (!result.ok) {
          notify(result.error);
          return;
        }
        notify('Cadastro realizado com sucesso!');
        navigate('/login.html');
        return;
      }

      const result = await auth.login(payload);
      if (!result.ok) {
        notify(result.error);
        return;
      }
      notify('Login realizado com sucesso!');
      navigate('/home.html');
    } catch {
      notify('Não foi possível concluir a operação. Tente novamente.');
    }
  });
}
