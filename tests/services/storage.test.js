// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createStorageAdapter } from '../../client/src/services/storage.js';

describe('createStorageAdapter', () => {
  it('armazena e recupera valores JSON com segurança', () => {
    const store = createStorageAdapter(null);
    store.setJson('profile', { name: 'Ana', progress: [0, 2] });
    expect(store.getJson('profile')).toEqual({ name: 'Ana', progress: [0, 2] });
  });

  it('retorna defaultValue quando o JSON armazenado está corrompido', () => {
    const store = createStorageAdapter(null);
    store.setItem('broken', '{invalid-json');
    expect(store.getJson('broken', [])).toEqual([]);
  });

  it('faz fallback em memória quando o backend lança exceção', () => {
    const brokenBackend = {
      getItem() {
        throw new Error('QuotaExceededError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
      removeItem() {
        throw new Error('QuotaExceededError');
      },
    };
    const store = createStorageAdapter(brokenBackend);
    expect(store.setItem('key', 'val')).toBe(false);
    expect(store.getItem('key')).toBe('val');
    store.removeItem('key');
    expect(store.getItem('key')).toBeNull();
  });
});
