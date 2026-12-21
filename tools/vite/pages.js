import { readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export const PAGE_DIRECTORIES = ['.', 'pags_cursos'];
const IGNORED_DIRECTORIES = new Set(['node_modules', 'dist', 'public', 'src', 'server', 'data', 'tests', 'tools', 'docs']);

function walk(directory, recursive) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      return recursive && !IGNORED_DIRECTORIES.has(entry.name) && !entry.name.startsWith('.')
        ? walk(fullPath, recursive)
        : [];
    }
    return entry.name.endsWith('.html') ? [fullPath] : [];
  });
}

export function collectPages(rootDir) {
  const files = PAGE_DIRECTORIES.flatMap((dir) => walk(join(rootDir, dir), dir !== '.'));
  return Object.fromEntries(
    files.map((file) => [relative(rootDir, file).replaceAll('\\', '/').replace(/\.html$/, ''), file]),
  );
}
