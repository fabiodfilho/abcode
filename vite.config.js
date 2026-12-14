import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import htmlIncludes from './tools/vite/html-includes.js';
import { collectPages } from './tools/vite/pages.js';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root: rootDir,
  publicDir: 'public',
  plugins: [htmlIncludes({ partialsDir: fileURLToPath(new URL('./src/partials', import.meta.url)) }), tailwindcss()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      input: collectPages(rootDir),
    },
  },
  server: {
    open: '/home.html',
  },
  preview: {
    open: '/home.html',
  },
});
