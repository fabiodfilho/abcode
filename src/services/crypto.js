/**
 * Utilitários criptográficos client-side via Web Crypto API.
 * Evita salvar senhas em texto puro no localStorage enquanto o projeto
 * ainda opera sem backend dedicado.
 */

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function generateSalt(length = 16) {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

/**
 * Gera hash SHA-256 de `salt:password` usando Web Crypto API.
 * @param {string} password
 * @param {string} salt
 * @returns {Promise<string>}
 */
export async function hashPassword(password, salt) {
  const payload = new TextEncoder().encode(`${salt}:${password}`);
  if (!globalThis.crypto?.subtle) {
    throw new Error('Web Crypto API indisponível neste ambiente.');
  }
  const digest = await globalThis.crypto.subtle.digest('SHA-256', payload);
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Comparação em tempo constante aproximado para strings hexadecimais.
 * @param {string} a
 * @param {string} b
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
