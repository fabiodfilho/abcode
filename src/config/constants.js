/** Chaves de persistência no navegador. */
export const STORAGE_KEYS = Object.freeze({
  THEME_LIGHT: 'isLightTheme',
  USERS: 'abcode:users',
  LEGACY_USERS: 'usuarios',
  SESSION: 'abcode:session',
  FEEDBACKS: 'abcode:feedbacks',
});

/** Perfis GitHub da equipe ABCode para o botão do rodapé. */
export const TEAM_GITHUB_LINKS = Object.freeze([
  'https://github.com/04julxa',
  'https://github.com/WOOB0T',
  'https://github.com/renatacmantovani',
  'https://github.com/fabiodfilho',
]);

/** Limites de ajuste de fonte na barra de acessibilidade. */
export const FONT_SCALE = Object.freeze({
  STEP_UP: 1.1,
  STEP_DOWN: 0.9,
  MIN_RATIO: 0.7,
  MAX_RATIO: 1.6,
});

/** Regras de validação de entrada. */
export const VALIDATION = Object.freeze({
  EMAIL_REGEX: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
  MIN_PASSWORD_LENGTH: 6,
  MAX_PASSWORD_LENGTH: 128,
  MAX_EMAIL_LENGTH: 254,
  MAX_COMMENT_LENGTH: 2000,
  MIN_RATING: 1,
  MAX_RATING: 5,
});
