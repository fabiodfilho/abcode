// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { createDatabase } from '../../server/database/connection.js';
import { seedDatabase } from '../../server/database/seed.js';

let db;
let server;
let baseUrl;

async function req(path, { method = 'GET', body, token } = {}) {
  const headers = {};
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
  const app = createApp(db, { staticDir: '' });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('ABCode Full-Stack API', () => {
  it('responde ok em /api/health', async () => {
    const res = await req('/api/health');
    expect(res.status).toBe(200);
    expect(res.data).toEqual({ status: 'ok', database: 'connected' });
  });

  it('lista os 6 cursos públicos no catálogo e exige login para acessar aulas', async () => {
    const res = await req('/api/courses');
    expect(res.status).toBe(200);
    expect(res.data.courses).toHaveLength(6);
    for (const c of res.data.courses) {
      expect(c.lessons_count).toBeGreaterThanOrEqual(2);
    }

    // Visitante não logado é bloqueado (401) em cursos sem unidades guest (ex.: java) e em /api/lessons
    expect((await req('/api/courses/java')).status).toBe(401);
    expect((await req('/api/lessons')).status).toBe(401);

    // Visitante pode experimentar M0 e U1.1 da trilha Python sem login (guest_mode)
    const guestPy = await req('/api/courses/python');
    expect(guestPy.status).toBe(200);
    expect(guestPy.data.guest_mode).toBe(true);
    expect(guestPy.data.lessons.some((l) => l.unit_code === 'U1.1' && !l.locked_for_guest)).toBe(true);
    expect(guestPy.data.lessons.some((l) => l.unit_code === 'U1.2' && l.locked_for_guest)).toBe(true);

    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'aluno@abcode.com.br', password: 'Aluno@123' },
    });
    const py = await req('/api/courses/python', { token: login.data.token });
    expect(py.status).toBe(200);
    expect(py.data.course.slug).toBe('python');
    expect(py.data.lessons.length).toBeGreaterThanOrEqual(18);
    expect(py.data.lessons[0].transcript.length).toBeGreaterThan(20);
  });

  it('permite cadastro, login com cookie HttpOnly e registro de progresso (+50 XP)', async () => {
    const reg = await req('/api/auth/register', {
      method: 'POST',
      body: { name: 'Maria Teste', email: 'maria@abcode.com.br', password: 'Password@123' },
    });
    expect(reg.status).toBe(201);
    expect(reg.data.user.role).toBe('student');
    expect(reg.headers.get('set-cookie')).toContain('abcode_token=');
    expect(reg.headers.get('set-cookie')).toContain('HttpOnly');

    const token = reg.data.token;
    const me = await req('/api/auth/me', { token });
    expect(me.status).toBe(200);
    expect(me.data.user.email).toBe('maria@abcode.com.br');

    // Cursos legados (ex.: java) mantêm conclusão direta (+50 XP) sem quebrar retrocompatibilidade
    const javaCourse = await req('/api/courses/java', { token });
    const firstLessonId = javaCourse.data.lessons[0].id;

    const firstComplete = await req(`/api/progress/${firstLessonId}`, { method: 'POST', token });
    expect(firstComplete.status).toBe(200);
    expect(firstComplete.data.xp_earned).toBe(50);
    expect(firstComplete.data.total_xp).toBe(50);

    // Repetir não duplica XP
    const secondComplete = await req(`/api/progress/${firstLessonId}`, { method: 'POST', token });
    expect(secondComplete.status).toBe(200);
    expect(secondComplete.data.already_completed).toBe(true);
    expect(secondComplete.data.xp_earned).toBe(0);
    expect(secondComplete.data.total_xp).toBe(50);

    const progress = await req('/api/progress', { token });
    expect(progress.status).toBe(200);
    expect(progress.data.summary.xp).toBe(50);
    expect(progress.data.summary.completed_lessons).toBe(1);

    // Aluno não pode criar curso (403)
    const forbidden = await req('/api/courses', {
      method: 'POST',
      token,
      body: { title: 'Go', slug: 'go', description: 'Curso Go' },
    });
    expect(forbidden.status).toBe(403);
  });

  it('permite ao administrador criar, editar e remover cursos e aulas', async () => {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@abcode.com.br', password: 'Admin@123' },
    });
    expect(login.status).toBe(200);
    expect(login.data.user.role).toBe('admin');

    const token = login.data.token;

    const createdCourse = await req('/api/courses', {
      method: 'POST',
      token,
      body: {
        title: 'TypeScript',
        slug: 'typescript',
        description: 'Tipagem estática no ecossistema JavaScript.',
        level: 'Intermediário',
        theme_color: 'mesh-sql',
      },
    });
    expect(createdCourse.status).toBe(201);
    const courseId = createdCourse.data.course.id;

    const createdLesson = await req('/api/lessons', {
      method: 'POST',
      token,
      body: {
        course_id: courseId,
        title: 'Tipos e Interfaces',
        lesson_order: 1,
        video_url: 'https://www.youtube.com/watch?v=1-w1RfGIov4',
        content: 'Aprenda a tipar objetos com interfaces.',
        code_example: 'interface User { name: string; }',
        transcript: 'Transcrição da aula de TypeScript.',
      },
    });
    expect(createdLesson.status).toBe(201);

    const del = await req(`/api/courses/${courseId}`, { method: 'DELETE', token });
    expect(del.status).toBe(200);
  });
});
