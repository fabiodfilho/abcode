import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../src/config/constants.js';
import { createAuthService, isValidEmail, validatePassword } from '../../src/services/auth.js';
import { createStorageAdapter } from '../../src/services/storage.js';

function createTestAuth() {
  const persistentStorage = createStorageAdapter(null);
  const tempStorage = createStorageAdapter(null);
  return {
    auth: createAuthService({ persistentStorage, tempStorage }),
    persistentStorage,
    tempStorage,
  };
}

describe('auth service', () => {
  it('valida formatos de e-mail e senha', () => {
    expect(isValidEmail('aluno@abcode.org')).toBe(true);
    expect(isValidEmail('invalido@')).toBe(false);
    expect(validatePassword('12345').valid).toBe(false);
    expect(validatePassword('123456').valid).toBe(true);
  });

  it('registra usuário sem salvar senha em texto puro e permite login', async () => {
    const { auth, persistentStorage } = createTestAuth();

    const reg = await auth.register({ email: 'Aluno@ABCode.org', password: 'segredo123' });
    expect(reg).toEqual({ ok: true, email: 'aluno@abcode.org' });

    const storedUsers = persistentStorage.getJson(STORAGE_KEYS.USERS);
    expect(storedUsers).toHaveLength(1);
    expect(storedUsers[0].passwordHash).toBeTruthy();
    expect(storedUsers[0].passwordHash).not.toContain('segredo123');
    expect(storedUsers[0].senha).toBeUndefined();

    const duplicate = await auth.register({ email: 'aluno@abcode.org', password: 'outrasenha' });
    expect(duplicate.ok).toBe(false);

    const badLogin = await auth.login({ email: 'aluno@abcode.org', password: 'errada' });
    expect(badLogin.ok).toBe(false);

    const okLogin = await auth.login({ email: 'ALUNO@abcode.org', password: 'segredo123', remember: true });
    expect(okLogin).toEqual({ ok: true, email: 'aluno@abcode.org' });
    expect(auth.getSession()?.email).toBe('aluno@abcode.org');
  });

  it('respeita a opção "lembrar" entre storage persistente e de sessão', async () => {
    const { auth, persistentStorage, tempStorage } = createTestAuth();
    await auth.register({ email: 'dev@abcode.org', password: 'password1' });

    await auth.login({ email: 'dev@abcode.org', password: 'password1', remember: false });
    expect(tempStorage.getJson(STORAGE_KEYS.SESSION)?.email).toBe('dev@abcode.org');
    expect(persistentStorage.getJson(STORAGE_KEYS.SESSION)).toBeNull();

    await auth.login({ email: 'dev@abcode.org', password: 'password1', remember: true });
    expect(persistentStorage.getJson(STORAGE_KEYS.SESSION)?.email).toBe('dev@abcode.org');
    expect(tempStorage.getJson(STORAGE_KEYS.SESSION)).toBeNull();

    auth.logout();
    expect(auth.getSession()).toBeNull();
  });

  it('migra automaticamente usuários legados em texto puro para formato com hash', async () => {
    const { auth, persistentStorage } = createTestAuth();
    persistentStorage.setJson(STORAGE_KEYS.LEGACY_USERS, [{ email: 'legacy@abcode.org', senha: 'oldpassword' }]);

    const loginResult = await auth.login({ email: 'legacy@abcode.org', password: 'oldpassword' });
    expect(loginResult.ok).toBe(true);
    expect(persistentStorage.getItem(STORAGE_KEYS.LEGACY_USERS)).toBeNull();
    expect(persistentStorage.getJson(STORAGE_KEYS.USERS)).toHaveLength(1);
  });
});
