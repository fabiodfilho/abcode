// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { createDatabase } from '../../server/database/connection.js';
import { seedDatabase } from '../../server/database/seed.js';

let db;
let server;
let baseUrl;
let adminToken;
let instructorToken;
let studentToken;
let adminId;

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
  return { status: res.status, data };
}

beforeAll(async () => {
  db = createDatabase(':memory:');
  seedDatabase(db);
  const app = createApp(db, { staticDir: '', enableRateLimit: false });
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@abcode.com.br', password: 'Admin@123' },
  });
  adminToken = adminLogin.data.token;
  adminId = adminLogin.data.user.id;

  const profLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'professor@abcode.com.br', password: 'Prof@123' },
  });
  instructorToken = profLogin.data.token;

  const stuLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'aluno@abcode.com.br', password: 'Aluno@123' },
  });
  studentToken = stuLogin.data.token;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

describe('Painel de Gestão — RBAC, Usuários, Visibilidade e Links', () => {
  it('permite ao admin criar/listar/filtrar/bloquear usuários e bloqueia student (403)', async () => {
    // Student e instructor não podem acessar /api/users
    expect((await req('/api/users', { token: studentToken })).status).toBe(403);
    expect((await req('/api/users', { token: instructorToken })).status).toBe(403);

    // Admin cria novo professor
    const created = await req('/api/users', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Prof. Carlos Lima',
        email: 'carlos.prof@abcode.com.br',
        password: 'Password@123',
        role: 'instructor',
        specialty: 'Rust & Sistemas',
        bio: 'Especialista em sistemas distribuídos.',
      },
    });
    expect(created.status).toBe(201);
    expect(created.data.user.role).toBe('instructor');
    expect(created.data.user.password_hash).toBeUndefined();
    const newUserId = created.data.user.id;

    // Lista filtrando por role e busca
    const filtered = await req('/api/users?role=instructor&q=Carlos', { token: adminToken });
    expect(filtered.status).toBe(200);
    expect(filtered.data.users).toHaveLength(1);
    expect(filtered.data.users[0].email).toBe('carlos.prof@abcode.com.br');

    // Desativar conta impede login
    const deactivated = await req(`/api/users/${newUserId}`, {
      method: 'PATCH',
      token: adminToken,
      body: { is_active: false },
    });
    expect(deactivated.status).toBe(200);
    expect(deactivated.data.user.is_active).toBe(0);

    const blockedLogin = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'carlos.prof@abcode.com.br', password: 'Password@123' },
    });
    expect(blockedLogin.status).toBe(403);

    // Admin não pode excluir a própria conta
    const selfDel = await req(`/api/users/${adminId}`, { method: 'DELETE', token: adminToken });
    expect(selfDel.status).toBe(400);

    // Excluir usuário criado
    const del = await req(`/api/users/${newUserId}`, { method: 'DELETE', token: adminToken });
    expect(del.status).toBe(200);
  });

  it('oculta curso (is_published = 0) da listagem pública e sala de aula, mantendo visível na gestão', async () => {
    const created = await req('/api/courses', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Docker na Prática',
        slug: 'docker-pratica',
        description: 'Containers e deploy moderno.',
        level: 'Intermediário',
        theme_color: 'mesh-sql',
        is_published: true,
      },
    });
    expect(created.status).toBe(201);
    const courseId = created.data.course.id;

    // Visível no catálogo público inicialmente
    const publicBefore = await req('/api/courses');
    expect(publicBefore.data.courses.some((c) => c.slug === 'docker-pratica')).toBe(true);

    // Oculta curso via PATCH /visibility
    const hidden = await req(`/api/courses/${courseId}/visibility`, {
      method: 'PATCH',
      token: adminToken,
      body: { is_published: false },
    });
    expect(hidden.status).toBe(200);
    expect(hidden.data.course.is_published).toBe(0);

    // Some da listagem pública e bloqueia acesso de aluno (403) e visitante (401) em /api/courses/:slug
    const publicAfter = await req('/api/courses');
    expect(publicAfter.data.courses.some((c) => c.slug === 'docker-pratica')).toBe(false);

    const anonSlug = await req('/api/courses/docker-pratica');
    expect(anonSlug.status).toBe(401);

    const studentSlug = await req('/api/courses/docker-pratica', { token: studentToken });
    expect(studentSlug.status).toBe(403);

    // Admin ainda consegue pré-visualizar o curso oculto
    const adminPreview = await req('/api/courses/docker-pratica', { token: adminToken });
    expect(adminPreview.status).toBe(200);

    // Continua visível no painel de gestão com ?includeHidden=true
    const staffList = await req('/api/courses?includeHidden=true', { token: adminToken });
    expect(staffList.data.courses.some((c) => c.slug === 'docker-pratica' && c.is_published === 0)).toBe(true);

    // Limpeza
    await req(`/api/courses/${courseId}`, { method: 'DELETE', token: adminToken });
  });

  it('cadastra aula com múltiplos links complementares e rejeita URLs inválidas', async () => {
    const coursesRes = await req('/api/courses?includeHidden=true', { token: instructorToken });
    expect(coursesRes.status).toBe(200);
    const pythonCourse = coursesRes.data.courses.find((c) => c.slug === 'python');
    expect(pythonCourse).toBeTruthy();

    // Rejeita link perigoso javascript:
    const badLesson = await req('/api/lessons', {
      method: 'POST',
      token: instructorToken,
      body: {
        course_id: pythonCourse.id,
        title: 'Aula com link inseguro',
        lesson_order: 3,
        video_url: 'https://www.youtube.com/watch?v=S9uPNppGsGo',
        content: 'Conteúdo de teste',
        transcript: 'Transcrição de teste',
        resources: [{ title: 'XSS', url: 'javascript:alert(1)', type: 'link' }],
      },
    });
    expect(badLesson.status).toBe(400);

    // Rejeita link HTTP não-seguro
    const httpLesson = await req('/api/lessons', {
      method: 'POST',
      token: instructorToken,
      body: {
        course_id: pythonCourse.id,
        title: 'Aula com link HTTP',
        lesson_order: 3,
        video_url: 'https://www.youtube.com/watch?v=S9uPNppGsGo',
        content: 'Conteúdo de teste',
        transcript: 'Transcrição de teste',
        resources: [{ title: 'Site inseguro', url: 'http://example.com', type: 'article' }],
      },
    });
    expect(httpLesson.status).toBe(400);

    // Cadastra aula válida com múltiplos links
    const validLesson = await req('/api/lessons', {
      method: 'POST',
      token: instructorToken,
      body: {
        course_id: pythonCourse.id,
        title: 'Boas Práticas e Testes em Python',
        lesson_order: 3,
        video_url: 'https://www.youtube.com/watch?v=S9uPNppGsGo',
        content: 'Aprenda a escrever testes automatizados com pytest.',
        code_example: 'def test_soma():\n    assert 1 + 1 == 2',
        transcript: 'Nesta aula escrevemos testes unitários em Python.',
        resources: [
          { title: 'Repositório da Aula', url: 'https://github.com/pytest-dev/pytest', type: 'github' },
          { title: 'Documentação Pytest', url: 'https://docs.pytest.org/', type: 'docs' },
        ],
      },
    });
    expect(validLesson.status).toBe(201);
    expect(validLesson.data.lesson.resources).toHaveLength(2);

    // Verifica que aparece na sala de aula (/api/courses/python) com nome do professor e links
    const classroom = await req('/api/courses/python', { token: studentToken });
    expect(classroom.status).toBe(200);
    expect(classroom.data.course.instructor_name).toBe('Prof. Ana Souza');
    const savedLesson = classroom.data.lessons.find((l) => l.id === validLesson.data.lesson.id);
    expect(savedLesson.resources).toHaveLength(2);
    expect(savedLesson.resources[0].url).toBe('https://github.com/pytest-dev/pytest');

    // Professor não pode editar curso de outro dono
    const adminOwned = await req('/api/courses', {
      method: 'POST',
      token: adminToken,
      body: {
        title: 'Curso Exclusivo Admin',
        slug: 'curso-admin-only',
        description: 'Vinculado ao admin.',
        instructor_id: adminId,
      },
    });
    const forbiddenEdit = await req(`/api/courses/${adminOwned.data.course.id}`, {
      method: 'PUT',
      token: instructorToken,
      body: { title: 'Tentativa indevida' },
    });
    expect(forbiddenEdit.status).toBe(403);

    // Limpeza
    await req(`/api/lessons/${validLesson.data.lesson.id}`, { method: 'DELETE', token: instructorToken });
    await req(`/api/courses/${adminOwned.data.course.id}`, { method: 'DELETE', token: adminToken });
  });
});
