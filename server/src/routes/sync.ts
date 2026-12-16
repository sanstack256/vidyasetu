import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { requireAuth } from '../middleware/auth.js';

const syncEventSchema = z.object({
  clientEventId: z.string().trim().min(1).max(160),
  type: z.enum(['qa_create', 'upload_submit', 'admin_review', 'progress_complete', 'vault_toggle']),
  payload: z.record(z.unknown()),
  createdAt: z.string().optional(),
});

const syncBatchSchema = z.object({
  events: z.array(syncEventSchema).max(200),
});

export function createSyncRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.post('/', requireAuth, (req, res) => {
    const parsed = syncBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid sync payload', details: parsed.error.flatten() });
      return;
    }

    const syncedIds: string[] = [];
    const skippedIds: string[] = [];
    const now = new Date().toISOString();
    const user = req.user!;

    db.transaction(() => {
      for (const evt of parsed.data.events) {
        const already = db
          .prepare('SELECT client_event_id FROM sync_events WHERE client_event_id = ?')
          .get(evt.clientEventId);

        if (already) {
          skippedIds.push(evt.clientEventId);
          continue;
        }

        const payload = evt.payload;
        const createdAt = evt.createdAt || now;

        if (evt.type === 'qa_create') {
          const text = String(payload.questionText || payload.text || '').trim();
          if (text) {
            db.prepare(
              `INSERT OR IGNORE INTO questions (client_event_id, user_id, student_name, grade, subject, language, question_text, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?)`,
            ).run(
              evt.clientEventId,
              user.id,
              user.display_name,
              Number(payload.grade || user.grade || 2),
              String(payload.subject || 'General'),
              String(payload.language || user.preferred_lang || 'en'),
              text,
              createdAt,
            );
          }
        } else if (evt.type === 'progress_complete') {
          const activityType =
            payload.activityType === 'tap_to_match' || payload.activityType === 'math_lab'
              ? payload.activityType
              : 'lesson_quiz';
          const starsAwarded = Math.max(0, Math.min(5, Number(payload.starsAwarded ?? 1)));
          db.prepare(
            `INSERT INTO activity_progress (user_id, activity_type, reference_id, grade, language, completed, stars_awarded, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          ).run(
            user.id,
            activityType,
            String(payload.referenceId || '0'),
            Math.max(1, Math.min(5, Number(payload.grade || 2))),
            String(payload.language || 'en'),
            starsAwarded,
            createdAt,
          );
          if (starsAwarded > 0) {
            db.prepare('UPDATE users SET stars = stars + ? WHERE id = ?').run(starsAwarded, user.id);
          }
        } else if (evt.type === 'vault_toggle') {
          const itemType = payload.itemType === 'book' ? 'book' : 'lesson';
          const itemId = String(payload.itemId || '');
          const action = payload.action === 'remove' ? 'remove' : 'add';
          if (itemId) {
            if (action === 'remove') {
              db.prepare('DELETE FROM offline_vault WHERE user_id = ? AND item_type = ? AND item_id = ?').run(
                user.id,
                itemType,
                itemId,
              );
            } else {
              db.prepare(
                'INSERT OR IGNORE INTO offline_vault (user_id, item_type, item_id, saved_at) VALUES (?, ?, ?, ?)',
              ).run(user.id, itemType, itemId, createdAt);
            }
          }
        } else if (evt.type === 'upload_submit') {
          if (user.role === 'teacher' || user.role === 'admin' || user.role === 'officer') {
            const title = String(payload.title || '').trim();
            const content = String(payload.content || '').trim();
            if (title && content) {
              const grade = Math.max(1, Math.min(5, Number(payload.grade || 2)));
              const slug = `c${grade}-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}-${crypto.randomBytes(3).toString('hex')}`;
              const paragraphs = content.split(/\n+/).filter(Boolean);
              const contentJson = JSON.stringify({
                titleLocalized: { en: title, kn: title, hi: title },
                descriptionLocalized: { en: content.slice(0, 100), kn: content.slice(0, 100), hi: content.slice(0, 100) },
                type: payload.type || 'Story',
                paragraphs: { en: paragraphs, kn: paragraphs, hi: paragraphs },
                quiz: [],
              });
              db.prepare(
                `INSERT INTO lessons (slug, title, subtitle, grade, subject, language, size_kb, content_json, is_teacher_pick, status, author_id, author_name, file_name, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending_review', ?, ?, ?, ?)`,
              ).run(
                slug,
                title,
                content.slice(0, 100),
                grade,
                String(payload.subject || 'EVS'),
                String(payload.language || 'en'),
                Math.max(1, Math.ceil(Buffer.byteLength(content, 'utf8') / 1024)),
                contentJson,
                user.id,
                user.display_name,
                payload.fileName ? String(payload.fileName) : null,
                createdAt,
              );
            }
          }
        } else if (evt.type === 'admin_review') {
          if (user.role === 'admin' || user.role === 'officer') {
            const lessonId = Number(payload.lessonId || payload.id);
            const status = payload.status;
            if (
              Number.isInteger(lessonId) &&
              lessonId > 0 &&
              (status === 'published' || status === 'rejected' || status === 'pending_review')
            ) {
              const isPick = payload.isTeacherPick ? 1 : 0;
              db.prepare('UPDATE lessons SET status = ?, is_teacher_pick = ? WHERE id = ?').run(status, isPick, lessonId);
            }
          }
        }

        db.prepare(
          'INSERT INTO sync_events (client_event_id, user_id, event_type, processed_at) VALUES (?, ?, ?, ?)',
        ).run(evt.clientEventId, user.id, evt.type, now);
        syncedIds.push(evt.clientEventId);
      }
    });

    res.json({
      syncedIds,
      skippedIds,
      serverTime: now,
    });
  });

  return router;
}
