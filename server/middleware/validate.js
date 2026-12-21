/**
 * Validadores e allowlists centralizados para entrada de dados na API.
 * Previne injeção de esquemas perigosos (javascript:, data:), payloads
 * excessivos e classes CSS arbitrárias.
 */

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const ALLOWED_ROLES = new Set(['student', 'instructor', 'admin']);

export const ALLOWED_THEMES = new Set([
  'mesh-java',
  'mesh-htmlecss',
  'mesh-sql',
  'mesh-python',
  'mesh-javascript',
  'mesh-ruby',
]);

export const ALLOWED_LEVELS = new Set(['Iniciante', 'Intermediário', 'Avançado']);

export const ALLOWED_RESOURCE_TYPES = new Set(['github', 'docs', 'slides', 'article', 'exercise', 'link']);

export function normalizeSlug(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Permite apenas URLs HTTPS ou caminhos relativos seguros (/audio/..., /videos/...).
 * Bloqueia javascript:, data:, vbscript:, file:, //evil.com etc.
 */
export function isSafeMediaUrl(raw, { allowRelative = true } = {}) {
  if (typeof raw !== 'string') {
    return false;
  }
  const value = raw.trim();
  if (!value || value.length > 500) {
    return false;
  }

  if (allowRelative && value.startsWith('/') && !value.startsWith('//')) {
    return /^\/(audio|videos)\/[a-zA-Z0-9._/-]+$/.test(value) && !value.includes('..');
  }

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isSafeExternalUrl(raw) {
  return isSafeMediaUrl(raw, { allowRelative: false });
}

export function sanitizeText(value, maxLength) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.trim().slice(0, maxLength);
}

export function parseBooleanFlag(value, defaultValue = 1) {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  if (value === true || value === 1 || value === '1' || value === 'true') {
    return 1;
  }
  if (value === false || value === 0 || value === '0' || value === 'false') {
    return 0;
  }
  return defaultValue;
}

/**
 * Valida lista de materiais/links complementares da aula.
 * Cada item exige título (1-120 chars) e URL HTTPS válida.
 */
export function validateResources(raw) {
  if (raw === undefined || raw === null) {
    return { ok: true, resources: [] };
  }

  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'Lista de materiais complementares em formato inválido.' };
    }
  }

  if (!Array.isArray(list)) {
    return { ok: false, error: 'Os links complementares devem ser enviados como uma lista.' };
  }

  if (list.length > 15) {
    return { ok: false, error: 'Limite máximo de 15 links complementares por aula.' };
  }

  const sanitized = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Item de link complementar inválido.' };
    }
    const title = sanitizeText(item.title, 120);
    const url = sanitizeText(item.url, 500);
    const type = sanitizeText(item.type, 24).toLowerCase() || 'link';

    if (!title) {
      return { ok: false, error: 'Todo link complementar precisa de um título.' };
    }
    if (!isSafeExternalUrl(url)) {
      return {
        ok: false,
        error: `URL inválida no material "${title}". Utilize apenas links HTTPS seguros.`,
      };
    }
    sanitized.push({
      title,
      url,
      type: ALLOWED_RESOURCE_TYPES.has(type) ? type : 'link',
    });
  }

  return { ok: true, resources: sanitized };
}

export function parseResourcesJson(rawJson) {
  if (typeof rawJson !== 'string' || !rawJson.trim()) {
    return [];
  }
  try {
    const parsed = JSON.parse(rawJson);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
