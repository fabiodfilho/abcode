// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { loadConfig } from '../../server/config/env.js';
import { createDatabase } from '../../server/database/connection.js';
import { seedDatabase } from '../../server/database/seed.js';
import { isSafeMediaUrl } from '../../server/middleware/validate.js';

let db;
let server;
let baseUrl;
let adminToken;

async function req(path, { method = 'GET', body, token, extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

beforeAll(async () => {
  db = createDatabase(':memory:');
  seedDatabase(db);
  const app = createApp(db, { staticDir: '', enableRateLimit: true, authRateLimitMax: 4 });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  const login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@abcode.com.br', password: 'Admin@123' },
  });
  adminToken = login.data.token;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('Security hardening', () => {
  it('rejeita inicialização em produção sem JWT_SECRET forte (32+ chars)', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'curta' })).toThrow(/JWT_SECRET/);
    const ok = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6q7r8',
    });
    expect(ok.nodeEnv).toBe('production');
  });

  it('envia cabeçalhos HTTP de segurança e no-store em rotas sensíveis', async () => {
    const res = await req('/api/auth/me', { token: adminToken });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('cache-control')).toContain('no-store');
    expect(res.headers.get('x-powered-by')).toBeNull();
  });

  it('bloqueia esquemas perigosos (javascript:, data:, http:, path traversal) em URLs de mídia', async () => {
    expect(isSafeMediaUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeMediaUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeMediaUrl('http://insecure.example/video.mp4')).toBe(false);
    expect(isSafeMediaUrl('/audio/../../etc/passwd')).toBe(false);
    expect(isSafeMediaUrl('//evil.com/x.mp4')).toBe(false);
    expect(isSafeMediaUrl('/audio/python.mp3')).toBe(true);
    expect(isSafeMediaUrl('https://www.youtube.com/watch?v=S9uPNppGsGo')).toBe(true);

    const coursesRes = await req('/api/courses');
    const courseId = coursesRes.data.courses[0].id;

    const xssLesson = await req('/api/lessons', {
      method: 'POST',
      token: adminToken,
      body: {
        course_id: courseId,
        title: 'Aula maliciosa',
        lesson_order: 99,
        video_url: 'javascript:alert(1)',
        content: 'Teste',
        transcript: 'Teste',
      },
    });
    expect(xssLesson.status).toBe(400);

    const badTheme = await req('/api/courses', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Curso Invalido',
        slug: 'curso-invalido',
        description: 'Teste',
        theme_color: 'mesh-python" onclick="alert(1)',
      },
    });
    expect(badTheme.status).toBe(400);
  });

  it('bloqueia requisições mutáveis cross-site por Origin, Referer, Sec-Fetch-Site e cookie sem origem (CSRF guard)', async () => {
    const crossOrigin = await req('/api/auth/logout', {
      method: 'POST',
      extraHeaders: { Origin: 'https://evil.example.com' },
    });
    expect(crossOrigin.status).toBe(403);

    const crossReferer = await req('/api/auth/logout', {
      method: 'POST',
      extraHeaders: { Referer: 'https://evil.example.com/attack' },
    });
    expect(crossReferer.status).toBe(403);

    const crossFetchSite = await req('/api/auth/logout', {
      method: 'POST',
      extraHeaders: { 'Sec-Fetch-Site': 'cross-site' },
    });
    expect(crossFetchSite.status).toBe(403);

    const cookieWithoutOrigin = await req('/api/auth/logout', {
      method: 'POST',
      extraHeaders: { Cookie: `abcode_token=${adminToken}` },
    });
    expect(cookieWithoutOrigin.status).toBe(403);
  });

  it('exige senha mínima de 8 caracteres no cadastro e aplica rate limit em tentativas repetidas', async () => {
    const weak = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Fraca', email: 'fraca@abcode.com.br', password: '123456' },
    });
    expect(weak.status).toBe(400);

    // Força excesso de tentativas no login para acionar 429
    let got429 = false;
    for (let i = 0; i < 6; i += 1) {
      const attempt = await req('/api/auth/login', {
        method: 'POST',
        body: { email: 'admin@abcode.com.br', password: 'WrongPassword!' },
      });
      if (attempt.status === 429) {
        got429 = true;
        expect(attempt.headers.get('retry-after')).toBeTruthy();
        break;
      }
    }
    expect(got429).toBe(true);
  });
});
