import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const createQuestionSchema = z.object({
  questionText: z.string().trim().min(2).max(1000),
  grade: z.number().int().min(1).max(5).default(2),
  subject: z.string().trim().min(1).max(60).default('General'),
  language: z.enum(['en', 'kn', 'hi']).default('en'),
  clientEventId: z.string().trim().min(1).max(120).optional(),
});

const replySchema = z.object({
  teacherReply: z.string().trim().min(1).max(2000),
});

export function createQaRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT id, client_event_id, user_id, student_name, grade, subject, language, question_text, status, teacher_reply, ai_hint, created_at, answered_at
         FROM questions ORDER BY id DESC`,
      )
      .all();
    res.json({ questions: rows });
  });

  router.post('/', requireAuth, (req, res) => {
    const parsed = createQuestionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid question payload', details: parsed.error.flatten() });
      return;
    }

    const { questionText, grade, subject, language, clientEventId } = parsed.data;
    if (clientEventId) {
      const existing = db.prepare('SELECT * FROM questions WHERE client_event_id = ?').get(clientEventId);
      if (existing) {
        res.status(200).json({ question: existing, deduplicated: true });
        return;
      }
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO questions (client_event_id, user_id, student_name, grade, subject, language, question_text, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?)`,
      )
      .run(
        clientEventId ?? null,
        req.user!.id,
        req.user!.display_name,
        grade,
        subject,
        language,
        questionText,
        now,
      );

    const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(Number(result.lastInsertRowid));
    res.status(201).json({ question });
  });

  router.patch('/:id/reply', requireRole('teacher', 'admin'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid question id' });
      return;
    }

    const parsed = replySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Reply text is required' });
      return;
    }

    const existing = db.prepare('SELECT id FROM questions WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Question not found' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(
      "UPDATE questions SET teacher_reply = ?, status = 'answered', answered_at = ? WHERE id = ?",
    ).run(parsed.data.teacherReply, now, id);

    const updated = db.prepare('SELECT * FROM questions WHERE id = ?').get(id);
    res.json({ question: updated });
  });

  return router;
}
