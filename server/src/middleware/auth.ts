import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { DatabaseAdapter } from '../db/database.js';

export type ServerRole = 'student' | 'teacher' | 'admin' | 'officer';

export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  role: ServerRole;
  grade: number | null;
  school_id: number | null;
  preferred_lang: 'en' | 'kn' | 'hi';
  stars: number;
  streak_days: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const SESSION_COOKIE = 'vidyasetu_session';

export function signSessionToken(user: Pick<AuthUser, 'id' | 'username' | 'role'>, jwtSecret: string): string {
  return jwt.sign({ sub: user.id, username: user.username, role: user.role }, jwtSecret, {
    expiresIn: '7d',
  });
}

export function setSessionCookie(res: Response, token: string, isProduction: boolean): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: Response, isProduction: boolean): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    path: '/',
  });
}

export function createAttachUser(db: DatabaseAdapter, jwtSecret: string) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token || typeof token !== 'string') {
      next();
      return;
    }
    try {
      const payload = jwt.verify(token, jwtSecret) as { sub?: number };
      if (typeof payload.sub === 'number') {
        const user = db
          .prepare(
            'SELECT id, username, display_name, role, grade, school_id, preferred_lang, stars, streak_days FROM users WHERE id = ?',
          )
          .get<AuthUser>(payload.sub);
        if (user) {
          req.user = user;
        }
      }
    } catch {
      // Invalid or expired token: treat as unauthenticated
    }
    next();
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: ServerRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}
