import { api } from '../services/api.js';
import { markActiveNavLinks } from './motion.js';

/**
 * Consulta /api/auth/me (fonte única de verdade da sessão) e atualiza
 * dinamicamente o bloco de conta no cabeçalho, ocultando Entrar e Cadastrar
 * quando autenticado.
 */
export async function initHeaderAuth({ doc = document, authApi = api.auth } = {}) {
  const guestEls = doc.querySelectorAll('[data-auth-guest]');
  const userSlot = doc.querySelector('[data-auth-user]');
  if (!userSlot) {
    return null;
  }

  function showGuestState() {
    guestEls.forEach((el) => {
      el.hidden = false;
      el.classList.remove('hidden');
    });
    userSlot.hidden = true;
    userSlot.classList.add('hidden');
    userSlot.classList.remove('flex');
    userSlot.textContent = '';
  }

  try {
    const { user } = await authApi.me();
    if (!user) {
      showGuestState();
      return null;
    }

    guestEls.forEach((el) => {
      el.hidden = true;
      el.classList.add('hidden');
    });

    userSlot.hidden = false;
    userSlot.classList.remove('hidden');
    userSlot.classList.add('flex');
    userSlot.textContent = '';

    const firstName = String(user.name || user.email || 'Aluno').split(' ')[0];

    const dashLink = doc.createElement('a');
    dashLink.href = '/dashboard';
    dashLink.className =
      'nav-link rounded-full px-3.5 py-1.5 font-medium text-ink-nav hover:bg-ink/5 hover:text-ink max-[760px]:hidden contrast:text-hc-sub contrast:hover:bg-hc-ink/10 contrast:hover:text-hc-ink';
    dashLink.textContent = 'Dashboard';
    userSlot.append(dashLink);

    if (user.role === 'admin' || user.role === 'instructor') {
      const adminLink = doc.createElement('a');
      adminLink.href = '/admin';
      adminLink.className =
        'nav-link btn-tactile rounded-full bg-aura-lilac px-3 py-1.5 text-[12px] font-semibold text-ink hover:opacity-90 max-[760px]:hidden contrast:border contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
      adminLink.textContent = user.role === 'admin' ? 'Admin' : 'Gestão';
      userSlot.append(adminLink);
    }

    const userBadge = doc.createElement('a');
    userBadge.href = '/dashboard';
    userBadge.className =
      'btn-tactile inline-flex items-center gap-1.5 rounded-full bg-aura-yellow/90 px-3.5 py-1.5 text-[12.5px] font-semibold text-ink hover:opacity-90 contrast:border contrast:border-hc-line contrast:bg-hc-surface contrast:text-hc-ink';
    userBadge.textContent = `${firstName} · ${user.xp ?? 0} XP`;
    userSlot.append(userBadge);

    const logoutBtn = doc.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className =
      'btn-pill-primary inline-flex cursor-pointer items-center justify-center rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white contrast:bg-hc-ink contrast:text-hc-canvas';
    logoutBtn.textContent = 'Sair';
    logoutBtn.addEventListener('click', async () => {
      try {
        await authApi.logout();
      } finally {
        window.location.href = '/home.html';
      }
    });
    userSlot.append(logoutBtn);

    markActiveNavLinks({ doc });
    return user;
  } catch {
    showGuestState();
    return null;
  }
}
