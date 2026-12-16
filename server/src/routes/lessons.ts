import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { formatLessonRow, renderStandaloneLessonHtml, type LessonRow } from '../utils/lessonFormat.js';

const listQuerySchema = z.object({
  grade: z.coerce.number().int().min(1).max(5).optional(),
  subject: z.string().trim().optional(),
  language: z.string().trim().optional(),
  maxSizeKb: z.coerce.number().int().positive().optional(),
  search: z.string().trim().optional(),
  teacherPick: z.enum(['true', '1', 'false', '0']).optional(),
});

export function createLessonsRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const parsed = listQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid query parameters' });
      return;
    }

    const { grade, subject, language, maxSizeKb, search, teacherPick } = parsed.data;
    const conditions: string[] = ["status = 'published'"];
    const params: unknown[] = [];

    if (grade !== undefined) {
      conditions.push('grade = ?');
      params.push(grade);
    }
    if (subject && subject !== 'all') {
      conditions.push('subject = ?');
      params.push(subject);
    }
    if (language && language !== 'all') {
      conditions.push('language = ?');
      params.push(language);
    }
    if (maxSizeKb !== undefined) {
      conditions.push('size_kb <= ?');
      params.push(maxSizeKb);
    }
    if (teacherPick === 'true' || teacherPick === '1') {
      conditions.push('is_teacher_pick = 1');
    }
    if (search) {
      conditions.push('(title LIKE ? OR subtitle LIKE ? OR subject LIKE ? OR content_json LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const sql = `SELECT * FROM lessons WHERE ${conditions.join(' AND ')} ORDER BY is_teacher_pick DESC, id ASC`;
    const rows = db.prepare(sql).all<LessonRow>(...params);
    res.json({ lessons: rows.map(formatLessonRow) });
  });

  router.get('/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid lesson id' });
      return;
    }

    const row = db.prepare('SELECT * FROM lessons WHERE id = ?').get<LessonRow>(id);
    if (!row) {
      res.status(404).json({ error: 'Lesson not found' });
      return;
    }
    res.json({ lesson: formatLessonRow(row) });
  });

  router.get('/:id/export-html', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid lesson id' });
      return;
    }

    const row = db.prepare('SELECT * FROM lessons WHERE id = ?').get<LessonRow>(id);
    if (!row) {
      res.status(404).json({ error: 'Lesson not found' });
      return;
    }

    const langParam = req.query.lang;
    const lang = langParam === 'kn' || langParam === 'hi' ? langParam : 'en';
    const html = renderStandaloneLessonHtml(row, lang);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="vidyasetu-${row.slug}.html"`);
    res.send(html);
  });

  return router;
}
