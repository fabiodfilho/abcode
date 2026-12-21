import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';

const INCLUDE_PATTERN = /<!--\s*@include\s+([\w./-]+)((?:\s+[\w-]+="[^"]*")*)\s*-->/g;
const ATTRIBUTE_PATTERN = /([\w-]+)="([^"]*)"/g;
const VARIABLE_PATTERN = /\{\{\s*([\w-]+)\s*\}\}/g;
const ENV_PATTERN = /%(VITE_[A-Z0-9_]+)%/g;
const MAX_DEPTH = 10;

export class HtmlIncludeError extends Error {
  constructor(message) {
    super(`[html-includes] ${message}`);
    this.name = 'HtmlIncludeError';
  }
}

function parseAttributes(source) {
  const params = {};
  for (const [, key, value] of source.matchAll(ATTRIBUTE_PATTERN)) {
    params[key] = value;
  }
  return params;
}

function escapeAttribute(value) {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

export function renderIncludes(html, options, stack = []) {
  const { partialsDir, env = {}, readFile = (path) => readFileSync(path, 'utf8') } = options;

  if (stack.length > MAX_DEPTH) {
    throw new HtmlIncludeError(`profundidade máxima excedida: ${stack.join(' -> ')}`);
  }

  return html.replace(INCLUDE_PATTERN, (_match, name, rawAttributes) => {
    const file = resolve(partialsDir, name);
    if (!file.startsWith(resolve(partialsDir) + sep)) {
      throw new HtmlIncludeError(`partial fora do diretório permitido: ${name}`);
    }
    if (stack.includes(file)) {
      throw new HtmlIncludeError(`include circular detectado: ${[...stack, file].join(' -> ')}`);
    }
    if (!options.readFile && !existsSync(file)) {
      throw new HtmlIncludeError(`partial não encontrado: ${name}`);
    }

    const params = parseAttributes(rawAttributes);
    const content = readFile(file)
      .replace(VARIABLE_PATTERN, (_m, key) => {
        if (!(key in params)) {
          throw new HtmlIncludeError(`parâmetro "${key}" ausente ao incluir ${name}`);
        }
        return escapeAttribute(params[key]);
      })
      .replace(ENV_PATTERN, (_m, key) => {
        if (!(key in env) || env[key] === '') {
          throw new HtmlIncludeError(`variável de ambiente ${key} não definida (usada em ${name})`);
        }
        return escapeAttribute(String(env[key]));
      });

    return renderIncludes(content, options, [...stack, file]);
  });
}

export default function htmlIncludes({ partialsDir }) {
  let env = {};

  return {
    name: 'abcode:html-includes',

    configResolved(config) {
      env = config.env;
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return renderIncludes(html, { partialsDir, env });
      },
    },

    configureServer(server) {
      server.watcher.add(partialsDir);
      server.watcher.on('change', (file) => {
        if (!relative(partialsDir, file).startsWith('..')) {
          server.ws.send({ type: 'full-reload' });
        }
      });
    },
  };
}
