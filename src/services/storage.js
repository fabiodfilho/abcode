/**
 * Abstração segura de armazenamento (localStorage / sessionStorage) com
 * fallback em memória quando o storage do navegador não está disponível
 * (ex.: modo privado restrito ou cota excedida).
 */
export function createStorageAdapter(backend) {
  const memoryFallback = new Map();

  function getItem(key) {
    try {
      if (backend) {
        return backend.getItem(key);
      }
    } catch {
      // Fallback silencioso para memória
    }
    return memoryFallback.has(key) ? memoryFallback.get(key) : null;
  }

  function setItem(key, value) {
    try {
      if (backend) {
        backend.setItem(key, value);
        return true;
      }
    } catch {
      // Fallback silencioso para memória
    }
    memoryFallback.set(key, String(value));
    return false;
  }

  function removeItem(key) {
    try {
      if (backend) {
        backend.removeItem(key);
      }
    } catch {
      // Ignora erro de backend
    }
    memoryFallback.delete(key);
  }

  function getJson(key, defaultValue = null) {
    const raw = getItem(key);
    if (raw === null || raw === '') {
      return defaultValue;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return defaultValue;
    }
  }

  function setJson(key, value) {
    try {
      return setItem(key, JSON.stringify(value));
    } catch {
      return false;
    }
  }

  return Object.freeze({
    getItem,
    setItem,
    removeItem,
    getJson,
    setJson,
  });
}

function resolveBrowserStorage(kind) {
  try {
    return typeof window !== 'undefined' ? window[kind] : null;
  } catch {
    return null;
  }
}

export const localStore = createStorageAdapter(resolveBrowserStorage('localStorage'));
export const sessionStore = createStorageAdapter(resolveBrowserStorage('sessionStorage'));
