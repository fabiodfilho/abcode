import { Router } from 'express';
import { config } from '../config/env.js';
import { noStore } from '../middleware/security.js';

export function createProgressRouter(db, { requireAuth }) {
  const router = Router();
  router.use(noStore);

  router.get('/', requireAuth, (req, res) => {
    const user = db.prepare('SELECT id, name, email, role, xp FROM users WHERE id = ?').get(req.user.id);
    const courses = db.prepare('SELECT * FROM courses WHERE is_published = 1 ORDER BY id ASC').all();
    const completedRows = db
      .prepare('SELECT lesson_id, completed_at FROM user_progress WHERE user_id = ? ORDER BY completed_at DESC')
      .all(req.user.id);
    const completedSet = new Set(completedRows.map((row) => row.lesson_id));

    const lessonsByCourseStmt = db.prepare(
      'SELECT id, title, lesson_order FROM lessons WHERE course_id = ? AND is_published = 1 ORDER BY lesson_order ASC, id ASC',
    );

    const coursesProgress = courses.map((course) => {
      const lessons = lessonsByCourseStmt.all(course.id);
      const totalLessons = lessons.length;
      const completedLessons = lessons.filter((l) => completedSet.has(l.id)).length;
      const percent = totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;
      const nextLesson = lessons.find((l) => !completedSet.has(l.id)) ?? lessons[lessons.length - 1] ?? null;

      return {
        id: course.id,
        slug: course.slug,
        title: course.title,
        level: course.level,
        theme_color: course.theme_color,
        total_lessons: totalLessons,
        completed_lessons: completedLessons,
        percent,
        next_lesson_id: nextLesson?.id ?? null,
        next_lesson_title: nextLesson?.title ?? null,
      };
    });

    const continueCourse =
      coursesProgress.find((c) => c.completed_lessons > 0 && c.percent < 100) ??
      coursesProgress.find((c) => c.total_lessons > 0) ??
      null;

    return res.json({
      user,
      summary: {
        xp: user.xp,
        completed_lessons: completedSet.size,
        courses_started: coursesProgress.filter((c) => c.completed_lessons > 0).length,
        courses_completed: coursesProgress.filter((c) => c.total_lessons > 0 && c.percent === 100).length,
      },
      continue_course: continueCourse,
      courses: coursesProgress,
    });
  });

  router.post('/:lessonId', requireAuth, (req, res) => {
    const lessonId = Number.parseInt(req.params.lessonId, 10);
    if (!Number.isInteger(lessonId) || lessonId <= 0) {
      return res.status(400).json({ error: 'ID de aula inválido.' });
    }

    const lesson = db
      .prepare(
        `SELECT l.id, l.course_id, l.title, l.is_published, c.is_published AS course_published, c.instructor_id
         FROM lessons l
         INNER JOIN courses c ON c.id = l.course_id
         WHERE l.id = ?`,
      )
      .get(lessonId);
    if (!lesson) {
      return res.status(404).json({ error: 'Aula não encontrada.' });
    }

    const canAccessHidden =
      req.user.role === 'admin' || (req.user.role === 'instructor' && lesson.instructor_id === req.user.id);
    if ((!lesson.is_published || !lesson.course_published) && !canAccessHidden) {
      return res.status(403).json({ error: 'Esta aula pertence a um curso não publicado.' });
    }

    const completeTx = db.transaction(() => {
      const insert = db
        .prepare('INSERT OR IGNORE INTO user_progress (user_id, lesson_id) VALUES (?, ?)')
        .run(req.user.id, lessonId);

      const newlyCompleted = insert.changes > 0;
      if (newlyCompleted) {
        db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(config.xpPerLesson, req.user.id);
      }

      const updatedUser = db.prepare('SELECT id, name, email, role, xp FROM users WHERE id = ?').get(req.user.id);
      const totalLessons = db
        .prepare('SELECT COUNT(*) AS total FROM lessons WHERE course_id = ? AND is_published = 1')
        .get(lesson.course_id).total;
      const completedLessons = db
        .prepare(
          `SELECT COUNT(*) AS total
           FROM user_progress up
           INNER JOIN lessons l ON l.id = up.lesson_id
           WHERE up.user_id = ? AND l.course_id = ? AND l.is_published = 1`,
        )
        .get(req.user.id, lesson.course_id).total;

      return {
        newlyCompleted,
        xpEarned: newlyCompleted ? config.xpPerLesson : 0,
        userXp: updatedUser.xp,
        courseProgress: {
          course_id: lesson.course_id,
          completed_lessons: completedLessons,
          total_lessons: totalLessons,
          percent: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
        },
      };
    });

    const result = completeTx();
    return res.json({
      ok: true,
      already_completed: !result.newlyCompleted,
      xp_earned: result.xpEarned,
      total_xp: result.userXp,
      course_progress: result.courseProgress,
    });
  });

  return router;
}
