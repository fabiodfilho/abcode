import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import htmlIncludes from './tools/vite/html-includes.js';
import { collectPages } from './tools/vite/pages.js';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const clientDir = fileURLToPath(new URL('./client', import.meta.url));

/** Permite acessar /como-funciona, /aula, /dashboard e /admin sem .html também no vite dev/preview. */
function cleanRoutesPlugin() {
  const routes = new Map([
    ['/como-funciona', '/how-it-works.html'],
    ['/aula', '/aula.html'],
    ['/dashboard', '/dashboard.html'],
    ['/admin', '/admin.html'],
  ]);
  const rewrite = (req, _res, next) => {
    if (req.url) {
      const [pathname, query = ''] = req.url.split('?');
      if (routes.has(pathname)) {
        req.url = `${routes.get(pathname)}${query ? `?${query}` : ''}`;
      }
    }
    next();
  };
  return {
    name: 'abcode:clean-routes',
    configureServer(server) {
      server.middlewares.use(rewrite);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewrite);
    },
  };
}

export default defineConfig({
  root: clientDir,
  envDir: rootDir,
  publicDir: 'public',
  plugins: [
    cleanRoutesPlugin(),
    htmlIncludes({ partialsDir: fileURLToPath(new URL('./client/src/partials', import.meta.url)) }),
    tailwindcss(),
  ],
  build: {
    outDir: fileURLToPath(new URL('./dist', import.meta.url)),
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: collectPages(clientDir),
    },
  },
  server: {
    open: '/home.html',
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    open: '/home.html',
  },
});
