import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const completeSchema = z.object({
  activityType: z.enum(['lesson_quiz', 'tap_to_match', 'math_lab']),
  referenceId: z.union([z.string().min(1), z.number().int()]).transform(String),
  grade: z.number().int().min(1).max(5).default(2),
  language: z.enum(['en', 'kn', 'hi']).default('en'),
  starsAwarded: z.number().int().min(0).max(5).default(1),
});

export function createProgressRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/', requireAuth, (req, res) => {
    const user = db
      .prepare('SELECT stars, streak_days FROM users WHERE id = ?')
      .get<{ stars: number; streak_days: number }>(req.user!.id);

    const rows = db
      .prepare(
        'SELECT id, activity_type, reference_id, grade, language, completed, stars_awarded, created_at FROM activity_progress WHERE user_id = ? ORDER BY id DESC',
      )
      .all(req.user!.id);

    res.json({
      stars: user?.stars ?? 0,
      streakDays: user?.streak_days ?? 1,
      progress: rows,
    });
  });

  router.post('/complete', requireAuth, (req, res) => {
    const parsed = completeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid progress payload', details: parsed.error.flatten() });
      return;
    }

    const { activityType, referenceId, grade, language, starsAwarded } = parsed.data;
    const now = new Date().toISOString();

    const updated = db.transaction(() => {
      db.prepare(
        `INSERT INTO activity_progress (user_id, activity_type, reference_id, grade, language, completed, stars_awarded, created_at)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
      ).run(req.user!.id, activityType, referenceId, grade, language, starsAwarded, now);

      db.prepare('UPDATE users SET stars = stars + ? WHERE id = ?').run(starsAwarded, req.user!.id);

      return db
        .prepare('SELECT stars, streak_days FROM users WHERE id = ?')
        .get<{ stars: number; streak_days: number }>(req.user!.id)!;
    });

    res.status(201).json({
      stars: updated.stars,
      streakDays: updated.streak_days,
    });
  });

  return router;
}
