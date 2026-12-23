// @vitest-environment node
import bcrypt from 'bcryptjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { createDatabase } from '../../server/database/connection.js';
import { seedDatabase } from '../../server/database/seed.js';

const require = createRequire(import.meta.url);
const tempDirs = [];

function createRawLegacyDb(setupSql) {
  const dir = mkdtempSync(join(tmpdir(), 'abcode-mig-'));
  tempDirs.push(dir);
  const dbFile = join(dir, 'legacy.db');

  let raw;
  try {
    const BetterSqlite3 = require('better-sqlite3');
    raw = new BetterSqlite3(dbFile);
  } catch {
    const { DatabaseSync } = require('node:sqlite');
    raw = new DatabaseSync(dbFile);
  }

  raw.exec(setupSql);
  return { dbFile, raw };
}

async function verifyEndpointsAgainstMigratedDb(dbFile) {
  const db = createDatabase(dbFile);
  seedDatabase(db);
  const app = createApp(db, { staticDir: '', enableRateLimit: false });

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function req(path, { method = 'GET', body, token } = {}) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }

  try {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@abcode.com.br', password: 'Admin@123' },
    });
    expect(login.status).toBe(200);
    const token = login.data.token;

    const me = await req('/api/auth/me', { token });
    expect(me.status).toBe(200);
    expect(me.data.user.role).toBe('admin');

    const courses = await req('/api/courses', { token });
    expect(courses.status).toBe(200);
    expect(courses.data.courses.length).toBeGreaterThanOrEqual(1);

    const py = await req('/api/courses/python', { token });
    expect(py.status).toBe(200);
    expect(py.data.course.slug).toBe('python');
    expect(py.data.lessons.length).toBeGreaterThanOrEqual(18);
    expect(py.data.lessons.some((l) => l.unit_code === 'U2.3' && l.lesson_type === 'interactive_primm')).toBe(true);

    // Garante que as novas tabelas pedagógicas e de glossário foram criadas sem perder dados legados
    const glossary = await req('/api/learning/glossary', { token });
    expect(glossary.status).toBe(200);
    expect(glossary.data.terms.length).toBeGreaterThanOrEqual(25);

    const lessons = await req('/api/lessons?includeHidden=true', { token });
    expect(lessons.status).toBe(200);
    expect(lessons.data.lessons.length).toBeGreaterThanOrEqual(1);

    const progress = await req('/api/progress', { token });
    expect(progress.status).toBe(200);

    const users = await req('/api/users', { token });
    expect(users.status).toBe(200);
    expect(users.data.users.some((u) => u.email === 'professor@abcode.com.br')).toBe(true);

    // Garante que novos inserts em lessons funcionam após migração
    const createdLesson = await req('/api/lessons', {
      method: 'POST',
      token,
      body: {
        course_id: py.data.course.id,
        title: 'Aula pós-migração',
        lesson_order: 5,
        video_url: 'https://www.youtube.com/watch?v=S9uPNppGsGo',
        content: 'Conteúdo criado após migração automática.',
        transcript: 'Transcrição de teste.',
        resources: [{ title: 'Docs', url: 'https://docs.python.org/pt-br/3/', type: 'docs' }],
      },
    });
    expect(createdLesson.status).toBe(201);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('Migração automática de bancos SQLite legados', () => {
  it('migra banco legado v2.0 (sem is_published, instructor_id, resources_json, bio, specialty, is_active)', async () => {
    const { dbFile, raw } = createRawLegacyDb(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
        xp INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'Iniciante',
        theme_color TEXT NOT NULL DEFAULT 'mesh-python',
        audio_url TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE lessons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        lesson_order INTEGER NOT NULL DEFAULT 1,
        video_url TEXT NOT NULL,
        content TEXT NOT NULL,
        code_example TEXT DEFAULT '',
        transcript TEXT NOT NULL,
        audio_url TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE user_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        completed_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE (user_id, lesson_id)
      );
    `);

    const adminHash = bcrypt.hashSync('Admin@123', 10);
    raw
      .prepare('INSERT INTO users (name, email, password_hash, role, xp) VALUES (?, ?, ?, ?, ?)')
      .run('Administrador Legado', 'admin@abcode.com.br', adminHash, 'admin', 250);
    const courseInfo = raw
      .prepare('INSERT INTO courses (slug, title, description, level, theme_color) VALUES (?, ?, ?, ?, ?)')
      .run('python', 'Python', 'Curso legado de Python.', 'Iniciante', 'mesh-python');
    raw
      .prepare(
        'INSERT INTO lessons (course_id, title, lesson_order, video_url, content, transcript) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run(
        Number(courseInfo.lastInsertRowid),
        'Aula 1 Legada',
        1,
        'https://www.youtube.com/watch?v=S9uPNppGsGo',
        'Teoria legada',
        'Transcrição legada',
      );
    raw.close();

    await verifyEndpointsAgainstMigratedDb(dbFile);
  });

  it('migra banco legado com order_index, content_html e audio_description_url (volume Docker anterior)', async () => {
    const { dbFile, raw } = createRawLegacyDb(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
        xp INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        level TEXT NOT NULL DEFAULT 'Iniciante',
        audio_url TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE lessons (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
        module_name TEXT NOT NULL DEFAULT 'Módulo 1',
        order_index INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL,
        video_url TEXT NOT NULL,
        content_html TEXT NOT NULL,
        code_example TEXT NOT NULL DEFAULT '',
        transcript TEXT NOT NULL,
        audio_description_url TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE user_progress (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
        completed_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(user_id, lesson_id)
      );
    `);

    const adminHash = bcrypt.hashSync('Admin@123', 10);
    raw
      .prepare('INSERT INTO users (name, email, password_hash, role, xp) VALUES (?, ?, ?, ?, ?)')
      .run('Administrador Antigo', 'admin@abcode.com.br', adminHash, 'admin', 250);
    const courseInfo = raw
      .prepare('INSERT INTO courses (slug, title, description, level) VALUES (?, ?, ?, ?)')
      .run('python', 'Python', 'Curso de Python antigo.', 'Iniciante');
    raw
      .prepare(
        'INSERT INTO lessons (course_id, order_index, title, video_url, content_html, transcript, audio_description_url) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        Number(courseInfo.lastInsertRowid),
        1,
        'Aula 1 Antiga',
        'https://www.youtube.com/watch?v=S9uPNppGsGo',
        'Conteúdo HTML antigo',
        'Transcrição antiga',
        '/audio/python.mp3',
      );
    raw.close();

    await verifyEndpointsAgainstMigratedDb(dbFile);
  });
});
