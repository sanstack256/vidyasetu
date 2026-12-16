import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import type { ServerConfig } from '../config.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import {
  clearSessionCookie,
  requireAuth,
  setSessionCookie,
  signSessionToken,
  type AuthUser,
  type ServerRole,
} from '../middleware/auth.js';

const registerSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9_.-]+$/),
  displayName: z.string().trim().min(1).max(80).optional(),
  password: z.string().min(6).max(128),
  role: z.enum(['student', 'teacher', 'admin', 'officer']).default('student'),
  grade: z.number().int().min(1).max(5).nullable().optional(),
  preferredLang: z.enum(['en', 'kn', 'hi']).default('en'),
});

const loginSchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

const demoSwitchSchema = z.object({
  role: z.enum(['student', 'teacher', 'admin', 'officer', 'school_admin', 'education_officer']),
});

function normalizeRole(role: string): ServerRole {
  if (role === 'school_admin') return 'admin';
  if (role === 'education_officer') return 'officer';
  return role as ServerRole;
}

export function createAuthRouter(db: DatabaseAdapter, config: ServerConfig): Router {
  const router = Router();
  const authLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again in a minute.' },
  });

  router.post('/register', authLimiter, (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid registration input', details: parsed.error.flatten() });
      return;
    }

    const { username, displayName, password, role, grade, preferredLang } = parsed.data;
    const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (existing) {
      res.status(409).json({ error: 'Username already exists' });
      return;
    }

    const school = db.prepare('SELECT id FROM schools ORDER BY id ASC LIMIT 1').get<{ id: number }>();
    const { hash, salt } = hashPassword(password);
    const now = new Date().toISOString();

    const result = db
      .prepare(
        `INSERT INTO users (username, display_name, password_hash, salt, role, grade, school_id, preferred_lang, stars, streak_days, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        username,
        displayName || username,
        hash,
        salt,
        role,
        grade ?? (role === 'student' ? 2 : null),
        school?.id ?? null,
        preferredLang,
        0,
        1,
        now,
      );

    const user = db
      .prepare(
        'SELECT id, username, display_name, role, grade, school_id, preferred_lang, stars, streak_days FROM users WHERE id = ?',
      )
      .get<AuthUser>(Number(result.lastInsertRowid))!;

    const token = signSessionToken(user, config.jwtSecret);
    setSessionCookie(res, token, config.isProduction);
    res.status(201).json({ user });
  });

  router.post('/login', authLimiter, (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const row = db
      .prepare(
        'SELECT id, username, display_name, password_hash, salt, role, grade, school_id, preferred_lang, stars, streak_days FROM users WHERE username = ?',
      )
      .get<AuthUser & { password_hash: string; salt: string }>(parsed.data.username);

    if (!row || !verifyPassword(parsed.data.password, row.password_hash, row.salt)) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    const { password_hash: _ph, salt: _s, ...user } = row;
    const token = signSessionToken(user, config.jwtSecret);
    setSessionCookie(res, token, config.isProduction);
    res.json({ user });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, config.isProduction);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  router.post('/demo-switch', (req, res) => {
    const parsed = demoSwitchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid role' });
      return;
    }

    const normalized = normalizeRole(parsed.data.role);
    const demoUsername = `demo_${normalized}`;
    const user = db
      .prepare(
        'SELECT id, username, display_name, role, grade, school_id, preferred_lang, stars, streak_days FROM users WHERE username = ?',
      )
      .get<AuthUser>(demoUsername);

    if (!user) {
      res.status(404).json({ error: 'Demo user not found' });
      return;
    }

    const token = signSessionToken(user, config.jwtSecret);
    setSessionCookie(res, token, config.isProduction);
    res.json({ user });
  });

  return router;
}
