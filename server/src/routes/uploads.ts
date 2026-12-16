import crypto from 'crypto';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import type { ServerConfig } from '../config.js';
import { requireRole } from '../middleware/auth.js';
import { formatLessonRow, type LessonRow } from '../utils/lessonFormat.js';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/svg+xml',
  'text/plain',
]);

const uploadBodySchema = z.object({
  title: z.string().trim().min(2).max(160),
  subtitle: z.string().trim().max(240).optional(),
  grade: z.coerce.number().int().min(1).max(5),
  subject: z.string().trim().min(1).max(60),
  language: z.enum(['en', 'kn', 'hi', 'bilingual']).default('en'),
  type: z.enum(['Match', 'Math Lab', 'Story']).default('Story'),
  content: z.string().trim().min(5).max(12000),
  prompt: z.string().trim().max(300).optional(),
  correctAnswer: z.string().trim().max(200).optional(),
});

const adminReviewSchema = z.object({
  status: z.enum(['published', 'rejected', 'pending_review']).optional(),
  isTeacherPick: z.boolean().optional(),
});

function makeSlug(title: string, grade: number): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `c${grade}-${base || 'lesson'}-${suffix}`;
}

export function createUploadsRouter(db: DatabaseAdapter, config: ServerConfig): Router {
  const router = Router();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.uploadMaxBytes },
    fileFilter: (_req, file, cb) => {
      if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('Unsupported file type. Allowed: PDF, PNG, JPEG, SVG, TXT.'));
      }
    },
  });

  router.post(
    '/',
    requireRole('teacher', 'admin', 'officer'),
    (req, res, next) => {
      const contentType = req.headers['content-type'] || '';
      if (contentType.includes('multipart/form-data')) {
        upload.single('file')(req, res, (err) => {
          if (err) {
            res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed' });
            return;
          }
          next();
        });
      } else {
        next();
      }
    },
    (req, res) => {
      const parsed = uploadBodySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid lesson upload payload', details: parsed.error.flatten() });
        return;
      }

      const data = parsed.data;
      const file = req.file;
      const contentBytes = Buffer.byteLength(data.content, 'utf8') + (file?.size || 0);
      const sizeKb = Math.max(1, Math.ceil(contentBytes / 1024));
      const slug = makeSlug(data.title, data.grade);
      const paragraphs = data.content.split(/\n+/).map((s) => s.trim()).filter(Boolean);

      const contentJson = JSON.stringify({
        titleLocalized: { en: data.title, kn: data.title, hi: data.title },
        descriptionLocalized: {
          en: data.subtitle || data.content.slice(0, 100),
          kn: data.subtitle || data.content.slice(0, 100),
          hi: data.subtitle || data.content.slice(0, 100),
        },
        type: data.type,
        paragraphs: { en: paragraphs, kn: paragraphs, hi: paragraphs },
        quiz: [
          {
            question: {
              en: data.prompt || 'What is the key idea of this lesson?',
              kn: data.prompt || 'ಈ ಪಾಠದ ಮುಖ್ಯ ವಿಷಯ ಯಾವುದು?',
              hi: data.prompt || 'इस पाठ की मुख्य बात क्या है?',
            },
            options: {
              en: [data.correctAnswer || 'Key takeaway', 'Skip practice', 'Close book'],
              kn: [data.correctAnswer || 'ಮುಖ್ಯ ಅಂಶ', 'ಅಭ್ಯಾಸ ಬಿಡಿ', 'ಪುಸ್ತಕ ಮುಚ್ಚಿ'],
              hi: [data.correctAnswer || 'मुख्य बात', 'अभ्यास छोड़ें', 'किताब बंद करें'],
            },
            correct: 0,
          },
        ],
      });

      const now = new Date().toISOString();
      const result = db
        .prepare(
          `INSERT INTO lessons (slug, title, subtitle, grade, subject, language, size_kb, content_json, is_teacher_pick, status, author_id, author_name, file_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'pending_review', ?, ?, ?, ?)`,
        )
        .run(
          slug,
          data.title,
          data.subtitle || data.content.slice(0, 100),
          data.grade,
          data.subject,
          data.language,
          sizeKb,
          contentJson,
          req.user!.id,
          req.user!.display_name,
          file?.originalname ?? null,
          now,
        );

      const row = db.prepare('SELECT * FROM lessons WHERE id = ?').get<LessonRow>(Number(result.lastInsertRowid))!;
      res.status(201).json({ upload: formatLessonRow(row) });
    },
  );

  return router;
}

export function createAdminUploadsRouter(db: DatabaseAdapter): Router {
  const router = Router();

  router.get('/uploads', requireRole('admin', 'officer'), (_req, res) => {
    const rows = db
      .prepare("SELECT * FROM lessons WHERE status = 'pending_review' ORDER BY created_at DESC, id DESC")
      .all<LessonRow>();
    res.json({ uploads: rows.map(formatLessonRow) });
  });

  router.patch('/uploads/:id', requireRole('admin', 'officer'), (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid upload id' });
      return;
    }

    const parsed = adminReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review update', details: parsed.error.flatten() });
      return;
    }

    const existing = db.prepare('SELECT * FROM lessons WHERE id = ?').get<LessonRow>(id);
    if (!existing) {
      res.status(404).json({ error: 'Upload not found' });
      return;
    }

    const nextStatus = parsed.data.status ?? existing.status;
    const nextPick =
      parsed.data.isTeacherPick !== undefined
        ? parsed.data.isTeacherPick
          ? 1
          : 0
        : existing.is_teacher_pick;

    db.prepare('UPDATE lessons SET status = ?, is_teacher_pick = ? WHERE id = ?').run(nextStatus, nextPick, id);
    const updated = db.prepare('SELECT * FROM lessons WHERE id = ?').get<LessonRow>(id)!;
    res.json({ upload: formatLessonRow(updated) });
  });

  return router;
}
