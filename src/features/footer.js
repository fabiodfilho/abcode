import { TEAM_GITHUB_LINKS } from '../config/constants.js';

export function pickRandomLink(links = TEAM_GITHUB_LINKS, randomFn = Math.random) {
  if (!Array.isArray(links) || links.length === 0) {
    return null;
  }
  const index = Math.floor(randomFn() * links.length);
  return links[index] ?? links[0];
}

/**
 * Conecta o botão do GitHub no rodapé para redirecionar aleatoriamente
 * a um dos perfis da equipe ABCode.
 */
export function initFooter({
  doc = document,
  links = TEAM_GITHUB_LINKS,
  randomFn = Math.random,
  navigate = (url) => {
    window.location.href = url;
  },
} = {}) {
  const button = doc.querySelector('[data-github-redirect]');
  if (!button) {
    return;
  }

  button.addEventListener('click', (event) => {
    event.preventDefault();
    const target = pickRandomLink(links, randomFn);
    if (target) {
      navigate(target);
    }
  });
}
