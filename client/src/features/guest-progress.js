import { api } from '../services/api.js';

export const GUEST_PROGRESS_KEY = 'abcode:guestPythonProgress';
export const DIRECT_MODE_KEY = 'abcode:directMode';
const D0_RECORDED_KEY = 'abcode:d0Recorded';

function safeStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadGuestProgressMap() {
  const store = safeStorage();
  if (!store) {
    return {};
  }
  try {
    const raw = store.getItem(GUEST_PROGRESS_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function getGuestUnitProgress(unitCode) {
  if (!unitCode) {
    return null;
  }
  const map = loadGuestProgressMap();
  return map[unitCode] || null;
}

export function saveGuestUnitProgress(unitCode, patch) {
  if (!unitCode) {
    return null;
  }
  const store = safeStorage();
  if (!store) {
    return null;
  }
  const map = loadGuestProgressMap();
  const prev = map[unitCode] || {
    unit_code: unitCode,
    predict_done: 0,
    predict_choice: '',
    run_done: 0,
    investigate_done: 0,
    modify_done: 0,
    parsons_done: 0,
    make_done: 0,
    selected_make_option: '',
    best_code: '',
    completed: false,
  };
  const next = {
    ...prev,
    ...patch,
    unit_code: unitCode,
    updated_at: new Date().toISOString(),
  };
  map[unitCode] = next;
  try {
    store.setItem(GUEST_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    /* quota cheia */
  }
  return next;
}

export function clearGuestProgress() {
  const store = safeStorage();
  if (!store) {
    return;
  }
  try {
    store.removeItem(GUEST_PROGRESS_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * Migra progresso local de M0 e U1.1 para o SQLite após login/cadastro.
 */
export async function migrateGuestProgressIfPresent({ progressApi = api.progress } = {}) {
  const map = loadGuestProgressMap();
  const entries = Object.values(map).filter((item) => item && typeof item.unit_code === 'string');
  if (entries.length === 0) {
    return { migrated: 0 };
  }
  try {
    const res = await progressApi.migrateGuest(entries);
    clearGuestProgress();
    return { migrated: res?.migrated_count || entries.length };
  } catch {
    return { migrated: 0 };
  }
}

export function isDirectModeEnabled() {
  const store = safeStorage();
  return store?.getItem(DIRECT_MODE_KEY) === 'true';
}

export function setDirectModeEnabled(enabled) {
  const store = safeStorage();
  try {
    store?.setItem(DIRECT_MODE_KEY, String(Boolean(enabled)));
  } catch {
    /* ignore */
  }
}

export function recordAnonymousD0RunOnce(unitCode) {
  try {
    if (window.sessionStorage?.getItem(D0_RECORDED_KEY) === '1') {
      return;
    }
    window.sessionStorage?.setItem(D0_RECORDED_KEY, '1');
  } catch {
    /* ignore */
  }
  api.learning.recordD0Event({ event_type: 'd0_guest_run', unit_code: unitCode || 'U0.2' }).catch(() => {});
}
