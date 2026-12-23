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
    video_url TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL,
    code_example TEXT DEFAULT '',
    transcript TEXT NOT NULL DEFAULT '',
    audio_url TEXT,
    is_published INTEGER NOT NULL DEFAULT 1,
    resources_json TEXT NOT NULL DEFAULT '[]',
    lesson_type TEXT NOT NULL DEFAULT 'legacy',
    module_slug TEXT NOT NULL DEFAULT '',
    module_order INTEGER NOT NULL DEFAULT 0,
    unit_code TEXT NOT NULL DEFAULT '',
    estimated_minutes INTEGER NOT NULL DEFAULT 20,
    allow_guest INTEGER NOT NULL DEFAULT 0,
    payload_json TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS user_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS lesson_step_progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    predict_done INTEGER NOT NULL DEFAULT 0,
    predict_choice TEXT NOT NULL DEFAULT '',
    run_done INTEGER NOT NULL DEFAULT 0,
    investigate_done INTEGER NOT NULL DEFAULT 0,
    modify_done INTEGER NOT NULL DEFAULT 0,
    parsons_done INTEGER NOT NULL DEFAULT 0,
    make_done INTEGER NOT NULL DEFAULT 0,
    selected_make_option TEXT NOT NULL DEFAULT '',
    best_code TEXT NOT NULL DEFAULT '',
    attempts_count INTEGER NOT NULL DEFAULT 0,
    hints_used INTEGER NOT NULL DEFAULT 0,
    consecutive_error_type TEXT NOT NULL DEFAULT '',
    consecutive_error_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT,
    UNIQUE (user_id, lesson_id)
  );

  CREATE TABLE IF NOT EXISTS competency_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    competency_key TEXT NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    evidences_count INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, competency_key)
  );

  CREATE TABLE IF NOT EXISTS learner_goals (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    weekly_sessions_target INTEGER NOT NULL DEFAULT 3,
    last_session_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS module_validations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_slug TEXT NOT NULL,
    module_slug TEXT NOT NULL,
    validation_type TEXT NOT NULL DEFAULT 'fast_track' CHECK (validation_type IN ('fast_track', 'microproject')),
    code_snapshot TEXT NOT NULL DEFAULT '',
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_slug, module_slug, validation_type)
  );

  CREATE TABLE IF NOT EXISTS glossary_terms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
    term TEXT NOT NULL,
    python_keyword TEXT NOT NULL DEFAULT '',
    definition_plain TEXT NOT NULL,
    example_code TEXT NOT NULL DEFAULT '',
    libras_video_url TEXT NOT NULL DEFAULT '',
    libras_status TEXT NOT NULL DEFAULT 'Sinal em gravação pela comunidade',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS unit_pulse_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    clarity_rating INTEGER NOT NULL CHECK (clarity_rating BETWEEN 1 AND 5),
    challenge_level TEXT NOT NULL CHECK (challenge_level IN ('muito_facil', 'na_medida', 'pesado_demais')),
    blocker_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS accessibility_reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    page_path TEXT NOT NULL DEFAULT '',
    unit_code TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL,
    libras_video_url TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'em_analise', 'resolvido')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS pedagogical_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL CHECK (event_type IN ('d0_guest_run', 'repeated_error')),
    unit_code TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS week_story_reads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_slug TEXT NOT NULL DEFAULT 'python',
    week_number INTEGER NOT NULL,
    read_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_slug, week_number)
  );

  CREATE TABLE IF NOT EXISTS week_quiz_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_slug TEXT NOT NULL DEFAULT 'python',
    week_number INTEGER NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL DEFAULT 5,
    percent INTEGER NOT NULL DEFAULT 0,
    passed INTEGER NOT NULL DEFAULT 0,
    stars INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, course_slug, week_number)
  );
`;

const INDEXES_SQL = `
  CREATE INDEX IF NOT EXISTS idx_lessons_course_order ON lessons(course_id, lesson_order);
  CREATE INDEX IF NOT EXISTS idx_lessons_unit_code ON lessons(course_id, unit_code);
  CREATE INDEX IF NOT EXISTS idx_progress_user ON user_progress(user_id);
  CREATE INDEX IF NOT EXISTS idx_step_progress_user ON lesson_step_progress(user_id);
  CREATE INDEX IF NOT EXISTS idx_competency_user ON competency_scores(user_id);
  CREATE INDEX IF NOT EXISTS idx_pulse_lesson ON unit_pulse_feedback(lesson_id);
  CREATE INDEX IF NOT EXISTS idx_a11y_reports_status ON accessibility_reports(status);
  CREATE INDEX IF NOT EXISTS idx_pedagogical_events_type ON pedagogical_events(event_type);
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
  let lessonCols = getColumnNames(db, 'lessons');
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
          video_url TEXT NOT NULL DEFAULT '',
          content TEXT NOT NULL,
          code_example TEXT DEFAULT '',
          transcript TEXT NOT NULL DEFAULT '',
          audio_url TEXT,
          is_published INTEGER NOT NULL DEFAULT 1,
          resources_json TEXT NOT NULL DEFAULT '[]',
          lesson_type TEXT NOT NULL DEFAULT 'legacy',
          module_slug TEXT NOT NULL DEFAULT '',
          module_order INTEGER NOT NULL DEFAULT 0,
          unit_code TEXT NOT NULL DEFAULT '',
          estimated_minutes INTEGER NOT NULL DEFAULT 20,
          allow_guest INTEGER NOT NULL DEFAULT 0,
          payload_json TEXT NOT NULL DEFAULT '',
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

  // Migração segura via PRAGMA table_info para colunas da trilha interativa PRIMM
  lessonCols = getColumnNames(db, 'lessons');
  if (!lessonCols.has('lesson_type')) {
    db.exec("ALTER TABLE lessons ADD COLUMN lesson_type TEXT NOT NULL DEFAULT 'legacy'");
  }
  if (!lessonCols.has('module_slug')) {
    db.exec("ALTER TABLE lessons ADD COLUMN module_slug TEXT NOT NULL DEFAULT ''");
  }
  if (!lessonCols.has('module_order')) {
    db.exec('ALTER TABLE lessons ADD COLUMN module_order INTEGER NOT NULL DEFAULT 0');
  }
  if (!lessonCols.has('unit_code')) {
    db.exec("ALTER TABLE lessons ADD COLUMN unit_code TEXT NOT NULL DEFAULT ''");
  }
  if (!lessonCols.has('estimated_minutes')) {
    db.exec('ALTER TABLE lessons ADD COLUMN estimated_minutes INTEGER NOT NULL DEFAULT 20');
  }
  if (!lessonCols.has('allow_guest')) {
    db.exec('ALTER TABLE lessons ADD COLUMN allow_guest INTEGER NOT NULL DEFAULT 0');
  }
  if (!lessonCols.has('payload_json')) {
    db.exec("ALTER TABLE lessons ADD COLUMN payload_json TEXT NOT NULL DEFAULT ''");
  }

  db.exec(`
    UPDATE lessons SET is_published = 1 WHERE is_published IS NULL;
    UPDATE lessons SET resources_json = '[]' WHERE resources_json IS NULL OR TRIM(resources_json) = '';
    UPDATE lessons SET lesson_order = 1 WHERE lesson_order IS NULL;
    UPDATE lessons SET lesson_type = 'legacy' WHERE lesson_type IS NULL OR TRIM(lesson_type) = '';
    UPDATE lessons SET module_slug = '' WHERE module_slug IS NULL;
    UPDATE lessons SET module_order = 0 WHERE module_order IS NULL;
    UPDATE lessons SET unit_code = '' WHERE unit_code IS NULL;
    UPDATE lessons SET estimated_minutes = 20 WHERE estimated_minutes IS NULL;
    UPDATE lessons SET allow_guest = 0 WHERE allow_guest IS NULL;
    UPDATE lessons SET payload_json = '' WHERE payload_json IS NULL;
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
