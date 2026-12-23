/**
 * Controlador client-side do Web Worker Pyodide com lazy loading,
 * proteção de timeout contra laços infinitos (~3s) e registro opcional de Service Worker
 * para cache de arquivos imutáveis do Pyodide em redes móveis.
 */

const EXECUTION_TIMEOUT_MS = 3200;
const FIRST_LOAD_TIMEOUT_MS = 35000;

export function registerPyodideServiceWorker() {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  navigator.serviceWorker.register('/sw.js').catch(() => {
    /* SW opcional — falha silenciosa se ambiente não suportar */
  });
}

export function createPythonRunner({ onStatus } = {}) {
  let worker = null;
  let isReady = false;
  let seq = 0;

  function spawnWorker() {
    if (worker) {
      worker.terminate();
    }
    isReady = false;
    worker = new Worker('/workers/pyodide-worker.js');
    return worker;
  }

  function runRequest(payload) {
    return new Promise((resolve) => {
      const currentWorker = worker || spawnWorker();
      const id = ++seq;
      const timeoutMs = isReady ? EXECUTION_TIMEOUT_MS : FIRST_LOAD_TIMEOUT_MS;
      let settled = false;

      const timer = window.setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        spawnWorker();
        resolve({
          ok: false,
          stdout: '',
          stderr: '',
          error:
            'RuntimeError: Tempo limite de 3 segundos atingido (possível laço infinito). O ambiente Python foi reiniciado com segurança.',
          tests: [],
          timedOut: true,
        });
      }, timeoutMs);

      function handleMessage(event) {
        const data = event.data || {};
        if (data.type === 'status') {
          onStatus?.(data.message);
          return;
        }
        if (data.id !== id) {
          return;
        }
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        currentWorker.removeEventListener('message', handleMessage);
        currentWorker.removeEventListener('error', handleError);
        isReady = true;
        onStatus?.('Motor Python pronto no navegador.');
        resolve({
          ok: !data.error,
          stdout: data.stdout || '',
          stderr: data.stderr || '',
          error: data.error || '',
          tests: Array.isArray(data.tests) ? data.tests : [],
          timedOut: false,
        });
      }

      function handleError(err) {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        currentWorker.removeEventListener('message', handleMessage);
        currentWorker.removeEventListener('error', handleError);
        spawnWorker();
        resolve({
          ok: false,
          stdout: '',
          stderr: '',
          error: `RuntimeError: Falha ao carregar o motor Python (${err?.message || 'verifique sua conexão'}).`,
          tests: [],
          timedOut: false,
        });
      }

      currentWorker.addEventListener('message', handleMessage);
      currentWorker.addEventListener('error', handleError);
      currentWorker.postMessage({ id, ...payload });
    });
  }

  return Object.freeze({
    warmup() {
      registerPyodideServiceWorker();
      return runRequest({ type: 'warmup' });
    },
    run(code, { inputs = [] } = {}) {
      return runRequest({ type: 'run', code, inputs });
    },
    runTests(code, tests, { inputs = [] } = {}) {
      return runRequest({ type: 'test', code, tests, inputs });
    },
    destroy() {
      if (worker) {
        worker.terminate();
        worker = null;
      }
    },
  });
}
