/* eslint-env serviceworker */
/**
 * Service Worker enxuto do ABCode para cachear apenas artefatos versionados
 * e imutáveis do Pyodide (cdn.jsdelivr.net/pyodide/) em redes móveis.
 * Nunca faz cache de /api/* para preservar autenticação e progresso em tempo real.
 */

const PYODIDE_CACHE = 'abcode-pyodide-v0-27-5';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith('abcode-pyodide-') && key !== PYODIDE_CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const url = event.request.url;
  if (event.request.method !== 'GET') {
    return;
  }
  if (!url.startsWith('https://cdn.jsdelivr.net/pyodide/')) {
    return;
  }

  event.respondWith(
    caches.open(PYODIDE_CACHE).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (cached) {
        return cached;
      }
      const response = await fetch(event.request);
      if (response && response.ok) {
        cache.put(event.request, response.clone());
      }
      return response;
    }),
  );
});
