import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { config } from '../config/env.js';

const require = createRequire(import.meta.url);

const TABLES_SQL = `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'instructor', 'admin')),
    xp INTEGER NOT NULL DEFAULT 0,
    bio TEXT NOT NULL DEFAULT '',
    specialty TEXT NOT NULL DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'Iniciante',
    theme_color TEXT NOT NULL DEFAULT 'mesh-python',
    audio_url TEXT,
    is_published INTEGER NOT NULL DEFAULT 1,
    instructor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    lesson_order INTEGER NOT NULL DEFAULT 1,
    video_url TEXT NOT NULL,
    content TEXT NOT NULL,
    code_example TEXT DEFAULT '',
    transcript TEXT NOT NULL,
    audio_url TEXT,
    is_published INTEGER NOT NULL DEFAULT 1,
    resources_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, lesson_id)
  );
`;

const INDEXES_SQL = `
  CREATE INDEX IF NOT EXISTS idx_lessons_course_order ON lessons(course_id, lesson_order);
  CREATE INDEX IF NOT EXISTS idx_progress_user ON user_progress(user_id);
  CREATE INDEX IF NOT EXISTS idx_courses_instructor ON courses(instructor_id);
  CREATE INDEX IF NOT EXISTS idx_courses_published ON courses(is_published);
`;

const SLUG_THEME_DEFAULTS = Object.freeze({
  java: 'mesh-java',
  htmlecss: 'mesh-htmlecss',
  sql: 'mesh-sql',
  python: 'mesh-python',
  javascript: 'mesh-javascript',
  ruby: 'mesh-ruby',
});

function getColumnNames(db, table) {
  return new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((col) => col.name));
}

function migrateUsersTable(db) {
  const usersMeta = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  const userCols = getColumnNames(db, 'users');

  if (usersMeta?.sql && !usersMeta.sql.includes("'instructor'")) {
    const bioExpr = userCols.has('bio') ? "COALESCE(bio, '')" : "''";
    const specialtyExpr = userCols.has('specialty') ? "COALESCE(specialty, '')" : "''";
    const activeExpr = userCols.has('is_active') ? 'COALESCE(is_active, 1)' : '1';
    const xpExpr = userCols.has('xp') ? 'COALESCE(xp, 0)' : '0';
    const createdExpr = userCols.has('created_at') ? "COALESCE(created_at, datetime('now'))" : "datetime('now')";

    db.pragma('foreign_keys = OFF');
    const migrateUsers = db.transaction(() => {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE COLLATE NOCASE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'instructor', 'admin')),
          xp INTEGER NOT NULL DEFAULT 0,
          bio TEXT NOT NULL DEFAULT '',
          specialty TEXT NOT NULL DEFAULT '',
          is_active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_new (id, name, email, password_hash, role, xp, bio, specialty, is_active, created_at)
        SELECT id, name, email, password_hash, role, ${xpExpr}, ${bioExpr}, ${specialtyExpr}, ${activeExpr}, ${createdExpr}
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_new RENAME TO users;
      `);
    });
    migrateUsers();
    db.pragma('foreign_keys = ON');
  } else {
    if (!userCols.has('bio')) {
      db.exec("ALTER TABLE users ADD COLUMN bio TEXT NOT NULL DEFAULT ''");
    }
    if (!userCols.has('specialty')) {
      db.exec("ALTER TABLE users ADD COLUMN specialty TEXT NOT NULL DEFAULT ''");
    }
    if (!userCols.has('is_active')) {
      db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
    }
  }

  db.exec(`
    UPDATE users SET is_active = 1 WHERE is_active IS NULL;
    UPDATE users SET bio = '' WHERE bio IS NULL;
    UPDATE users SET specialty = '' WHERE specialty IS NULL;
    UPDATE users SET xp = 0 WHERE xp IS NULL;
  `);
}

function migrateCoursesTable(db) {
  const courseCols = getColumnNames(db, 'courses');

  if (!courseCols.has('theme_color')) {
    db.exec("ALTER TABLE courses ADD COLUMN theme_color TEXT NOT NULL DEFAULT 'mesh-python'");
    const updateTheme = db.prepare('UPDATE courses SET theme_color = ? WHERE LOWER(slug) = ?');
    for (const [slug, theme] of Object.entries(SLUG_THEME_DEFAULTS)) {
      updateTheme.run(theme, slug);
    }
  }
  if (!courseCols.has('audio_url')) {
    db.exec('ALTER TABLE courses ADD COLUMN audio_url TEXT');
  }
  if (!courseCols.has('is_published')) {
    db.exec('ALTER TABLE courses ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1');
  }
  if (!courseCols.has('instructor_id')) {
    db.exec('ALTER TABLE courses ADD COLUMN instructor_id INTEGER REFERENCES users(id) ON DELETE SET NULL');
  }

  db.exec(`
    UPDATE courses SET is_published = 1 WHERE is_published IS NULL;
    UPDATE courses SET theme_color = 'mesh-python' WHERE theme_color IS NULL OR TRIM(theme_color) = '';
  `);
}

function migrateLessonsTable(db) {
  const lessonCols = getColumnNames(db, 'lessons');
  const needsRebuild =
    !lessonCols.has('lesson_order') ||
    !lessonCols.has('content') ||
    !lessonCols.has('audio_url') ||
    lessonCols.has('content_html');

  if (needsRebuild) {
    const orderExpr = lessonCols.has('lesson_order')
      ? 'COALESCE(lesson_order, 1)'
      : lessonCols.has('order_index')
        ? 'COALESCE(order_index, 1)'
        : '1';
    const contentExpr = lessonCols.has('content')
      ? "COALESCE(content, '')"
      : lessonCols.has('content_html')
        ? "COALESCE(content_html, '')"
        : "''";
    const codeExpr = lessonCols.has('code_example') ? "COALESCE(code_example, '')" : "''";
    const transcriptExpr = lessonCols.has('transcript') ? "COALESCE(transcript, '')" : "''";
    const audioExpr = lessonCols.has('audio_url')
      ? 'audio_url'
      : lessonCols.has('audio_description_url')
        ? "NULLIF(audio_description_url, '')"
        : 'NULL';
    const publishedExpr = lessonCols.has('is_published') ? 'COALESCE(is_published, 1)' : '1';
    const resourcesExpr = lessonCols.has('resources_json') ? "COALESCE(resources_json, '[]')" : "'[]'";
    const createdExpr = lessonCols.has('created_at') ? "COALESCE(created_at, datetime('now'))" : "datetime('now')";

    db.pragma('foreign_keys = OFF');
    const rebuildLessons = db.transaction(() => {
      db.exec(`
        CREATE TABLE lessons_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          lesson_order INTEGER NOT NULL DEFAULT 1,
          video_url TEXT NOT NULL,
          content TEXT NOT NULL,
          code_example TEXT DEFAULT '',
          transcript TEXT NOT NULL,
          audio_url TEXT,
          is_published INTEGER NOT NULL DEFAULT 1,
          resources_json TEXT NOT NULL DEFAULT '[]',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO lessons_new (id, course_id, title, lesson_order, video_url, content, code_example, transcript, audio_url, is_published, resources_json, created_at)
        SELECT id, course_id, title, ${orderExpr}, video_url, ${contentExpr}, ${codeExpr}, ${transcriptExpr}, ${audioExpr}, ${publishedExpr}, ${resourcesExpr}, ${createdExpr}
        FROM lessons;
        DROP TABLE lessons;
        ALTER TABLE lessons_new RENAME TO lessons;
      `);
    });
    rebuildLessons();
    db.pragma('foreign_keys = ON');
  } else {
    if (!lessonCols.has('code_example')) {
      db.exec("ALTER TABLE lessons ADD COLUMN code_example TEXT DEFAULT ''");
    }
    if (!lessonCols.has('is_published')) {
      db.exec('ALTER TABLE lessons ADD COLUMN is_published INTEGER NOT NULL DEFAULT 1');
    }
    if (!lessonCols.has('resources_json')) {
      db.exec("ALTER TABLE lessons ADD COLUMN resources_json TEXT NOT NULL DEFAULT '[]'");
    }
  }

  db.exec(`
    UPDATE lessons SET is_published = 1 WHERE is_published IS NULL;
    UPDATE lessons SET resources_json = '[]' WHERE resources_json IS NULL OR TRIM(resources_json) = '';
    UPDATE lessons SET lesson_order = 1 WHERE lesson_order IS NULL;
  `);
}

/**
 * Migração segura e idempotente para bancos SQLite existentes (v1/v2.0) sem perda de dados.
 */
export function runMigrations(db) {
  migrateUsersTable(db);
  migrateCoursesTable(db);
  migrateLessonsTable(db);
  db.exec(INDEXES_SQL);
}

function openSqlite(dbPath) {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    return new BetterSqlite3(dbPath);
  } catch {
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(dbPath);
    return {
      pragma(statement) {
        raw.exec(`PRAGMA ${statement}`);
      },
      exec(sql) {
        return raw.exec(sql);
      },
      prepare(sql) {
        return raw.prepare(sql);
      },
      transaction(fn) {
        return (...args) => {
          raw.exec('BEGIN');
          try {
            const result = fn(...args);
            raw.exec('COMMIT');
            return result;
          } catch (err) {
            raw.exec('ROLLBACK');
            throw err;
          }
        };
      },
      close() {
        raw.close();
      },
    };
  }
}

export function createDatabase(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }
  const db = openSqlite(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(TABLES_SQL);
  runMigrations(db);
  return db;
}
