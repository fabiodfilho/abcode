// @vitest-environment node
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HtmlIncludeError, renderIncludes } from '../../tools/vite/html-includes.js';
import { collectPages } from '../../tools/vite/pages.js';

describe('html-includes plugin', () => {
  const partialsDir = resolve('/virtual/partials');
  const files = new Map([
    [resolve(partialsDir, 'head.html'), '<title>{{title}}</title><form action="%VITE_ACTION%"></form>'],
    [resolve(partialsDir, 'outer.html'), '<div><!-- @include inner.html label="Ok" --></div>'],
    [resolve(partialsDir, 'inner.html'), '<span>{{label}}</span>'],
    [resolve(partialsDir, 'cycleA.html'), '<!-- @include cycleB.html -->'],
    [resolve(partialsDir, 'cycleB.html'), '<!-- @include cycleA.html -->'],
  ]);
  const readFile = (p) => {
    if (!files.has(p)) {
      throw new Error(`ENOENT: ${p}`);
    }
    return files.get(p);
  };

  it('resolve includes, parâmetros com escape e variáveis de ambiente', () => {
    const result = renderIncludes('<!-- @include head.html title="ABCode & <Dev>" -->', {
      partialsDir,
      env: { VITE_ACTION: 'https://formsubmit.co/test' },
      readFile,
    });
    expect(result).toBe('<title>ABCode &amp; &lt;Dev></title><form action="https://formsubmit.co/test"></form>');
  });

  it('suporta includes aninhados', () => {
    const result = renderIncludes('<!-- @include outer.html -->', { partialsDir, readFile });
    expect(result).toBe('<div><span>Ok</span></div>');
  });

  it('bloqueia path traversal e includes circulares', () => {
    expect(() => renderIncludes('<!-- @include ../secret.html -->', { partialsDir, readFile })).toThrow(
      HtmlIncludeError,
    );
    expect(() => renderIncludes('<!-- @include cycleA.html -->', { partialsDir, readFile })).toThrow(HtmlIncludeError);
  });

  it('falha quando parâmetro obrigatório ou env não está definido', () => {
    expect(() => renderIncludes('<!-- @include head.html -->', { partialsDir, env: {}, readFile })).toThrow(
      HtmlIncludeError,
    );
    expect(() =>
      renderIncludes('<!-- @include head.html title="Ok" -->', { partialsDir, env: {}, readFile }),
    ).toThrow(HtmlIncludeError);
  });
});

describe('collectPages', () => {
  it('descobre todas as páginas publicadas sem incluir partials de src/', () => {
    const clientDir = resolve(process.cwd(), 'client');
    const pages = collectPages(clientDir);

    expect(pages).toHaveProperty('home');
    expect(pages).toHaveProperty('index');
    expect(pages).toHaveProperty('how-it-works');
    expect(pages).toHaveProperty('login');
    expect(pages).toHaveProperty('cadastrar');
    expect(pages).toHaveProperty('pags_cursos/python');
    expect(pages).toHaveProperty('pags_cursos/java/java');
    expect(Object.keys(pages).some((key) => key.startsWith('src/'))).toBe(false);
  });
});
