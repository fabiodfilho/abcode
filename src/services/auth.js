import { STORAGE_KEYS, VALIDATION } from '../config/constants.js';
import { constantTimeEqual, generateSalt, hashPassword } from './crypto.js';
import { localStore, sessionStore } from './storage.js';

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidEmail(email) {
  const normalized = normalizeEmail(email);
  return (
    normalized.length > 0 &&
    normalized.length <= VALIDATION.MAX_EMAIL_LENGTH &&
    VALIDATION.EMAIL_REGEX.test(normalized)
  );
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < VALIDATION.MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `A senha deve ter pelo menos ${VALIDATION.MIN_PASSWORD_LENGTH} caracteres.`,
    };
  }
  if (password.length > VALIDATION.MAX_PASSWORD_LENGTH) {
    return {
      valid: false,
      error: `A senha deve ter no máximo ${VALIDATION.MAX_PASSWORD_LENGTH} caracteres.`,
    };
  }
  return { valid: true };
}

/**
 * Serviço de autenticação client-side com injeção de dependência para testes.
 * Migra automaticamente registros legados (`usuarios` em texto puro) para
 * o formato com salt + SHA-256 na primeira leitura.
 */
export function createAuthService({ persistentStorage = localStore, tempStorage = sessionStore } = {}) {
  function readUsers() {
    const users = persistentStorage.getJson(STORAGE_KEYS.USERS, []);
    return Array.isArray(users) ? users : [];
  }

  function writeUsers(users) {
    persistentStorage.setJson(STORAGE_KEYS.USERS, users);
  }

  async function migrateLegacyUsers() {
    const legacy = persistentStorage.getJson(STORAGE_KEYS.LEGACY_USERS, null);
    if (!Array.isArray(legacy) || legacy.length === 0) {
      return;
    }

    const current = readUsers();
    const existingEmails = new Set(current.map((u) => normalizeEmail(u.email)));

    for (const item of legacy) {
      const email = normalizeEmail(item?.email);
      const senha = typeof item?.senha === 'string' ? item.senha : '';
      if (!email || !senha || existingEmails.has(email)) {
        continue;
      }
      const salt = generateSalt();
      const passwordHash = await hashPassword(senha, salt);
      current.push({
        email,
        salt,
        passwordHash,
        createdAt: new Date().toISOString(),
      });
      existingEmails.add(email);
    }

    writeUsers(current);
    persistentStorage.removeItem(STORAGE_KEYS.LEGACY_USERS);
  }

  async function register({ email, password, remember = false }) {
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      return { ok: false, error: 'Por favor, insira um e-mail válido.' };
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      return { ok: false, error: passwordCheck.error };
    }

    await migrateLegacyUsers();
    const users = readUsers();
    if (users.some((user) => normalizeEmail(user.email) === normalizedEmail)) {
      return { ok: false, error: 'E-mail já cadastrado.' };
    }

    const salt = generateSalt();
    const passwordHash = await hashPassword(password, salt);
    users.push({
      email: normalizedEmail,
      salt,
      passwordHash,
      createdAt: new Date().toISOString(),
    });
    writeUsers(users);

    if (remember) {
      saveSession(normalizedEmail, true);
    }

    return { ok: true, email: normalizedEmail };
  }

  async function login({ email, password, remember = false }) {
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      return { ok: false, error: 'Por favor, insira um e-mail válido.' };
    }

    if (typeof password !== 'string' || password.length === 0) {
      return { ok: false, error: 'Por favor, insira sua senha.' };
    }

    await migrateLegacyUsers();
    const users = readUsers();
    const user = users.find((entry) => normalizeEmail(entry.email) === normalizedEmail);
    if (!user || !user.salt || !user.passwordHash) {
      return { ok: false, error: 'Credenciais inválidas!' };
    }

    const candidateHash = await hashPassword(password, user.salt);
    if (!constantTimeEqual(candidateHash, user.passwordHash)) {
      return { ok: false, error: 'Credenciais inválidas!' };
    }

    saveSession(normalizedEmail, remember);
    return { ok: true, email: normalizedEmail };
  }

  function saveSession(email, remember) {
    const payload = { email, authenticatedAt: new Date().toISOString() };
    if (remember) {
      persistentStorage.setJson(STORAGE_KEYS.SESSION, payload);
      tempStorage.removeItem(STORAGE_KEYS.SESSION);
    } else {
      tempStorage.setJson(STORAGE_KEYS.SESSION, payload);
      persistentStorage.removeItem(STORAGE_KEYS.SESSION);
    }
  }

  function getSession() {
    return persistentStorage.getJson(STORAGE_KEYS.SESSION, null) ?? tempStorage.getJson(STORAGE_KEYS.SESSION, null);
  }

  function logout() {
    persistentStorage.removeItem(STORAGE_KEYS.SESSION);
    tempStorage.removeItem(STORAGE_KEYS.SESSION);
  }

  return Object.freeze({
    register,
    login,
    getSession,
    logout,
  });
}

export const authService = createAuthService();
