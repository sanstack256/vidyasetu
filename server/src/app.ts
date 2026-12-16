import fs from 'fs';
import path from 'path';
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { loadConfig, type ServerConfig } from './config.js';
import { createDatabase, type DatabaseAdapter } from './db/database.js';
import { seedDatabase } from './db/seed.js';
import { createAttachUser } from './middleware/auth.js';
import { createAuthRouter } from './routes/auth.js';
import { createLessonsRouter } from './routes/lessons.js';
import { createLibraryRouter, type ExternalFetcher } from './routes/library.js';
import { createVaultRouter } from './routes/vault.js';
import { createProgressRouter } from './routes/progress.js';
import { createQaRouter } from './routes/qa.js';
import { createAdminUploadsRouter, createUploadsRouter } from './routes/uploads.js';
import { createOfficerRouter } from './routes/officer.js';
import { createSyncRouter } from './routes/sync.js';
import { createAiRouter } from './routes/ai.js';
import { createGeminiProxy, type AiGenerateFn } from './services/geminiProxy.js';
import { renderStandaloneLessonHtml, type LessonRow } from './utils/lessonFormat.js';

export interface AppDependencies {
  config?: ServerConfig;
  db?: DatabaseAdapter;
  externalFetcher?: ExternalFetcher;
  aiGenerator?: AiGenerateFn;
}

export function createApp(deps: AppDependencies = {}): { app: Express; db: DatabaseAdapter; config: ServerConfig } {
  const config = deps.config ?? loadConfig();
  const db = deps.db ?? createDatabase(config.dbPath);
  seedDatabase(db);

  const geminiProxy = createGeminiProxy(db, config, deps.aiGenerator);

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const allowed = config.clientOrigin.split(',').map((s) => s.trim());
        if (allowed.includes(origin) || !config.isProduction) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));

  const generalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', generalLimiter);

  app.use(createAttachUser(db, config.jwtSecret));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    let dbStatus = 'connected';
    try {
      db.prepare('SELECT 1 as ok').get();
    } catch {
      dbStatus = 'error';
    }
    res.json({
      status: dbStatus === 'connected' ? 'ok' : 'degraded',
      db: dbStatus,
      aiConfigured: geminiProxy.isConfigured(),
      serverTime: new Date().toISOString(),
    });
  });

  // Standalone QR Noticeboard route (<20 KB HTML5)
  app.get('/l/:slug', (req, res) => {
    const slug = req.params.slug;
    const row = db
      .prepare("SELECT * FROM lessons WHERE slug = ? AND status = 'published'")
      .get<LessonRow>(slug);

    if (!row) {
      res.status(404).type('text/html').send('<!doctype html><html><body><h1>Lesson not found</h1></body></html>');
      return;
    }

    const langParam = req.query.lang;
    const lang = langParam === 'kn' || langParam === 'hi' ? langParam : 'en';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(renderStandaloneLessonHtml(row, lang));
  });

  // Mount API routers
  app.use('/api/auth', createAuthRouter(db, config));
  app.use('/api/lessons', createLessonsRouter(db));
  app.use('/api/library', createLibraryRouter(db, deps.externalFetcher));
  app.use('/api/vault', createVaultRouter(db));
  app.use('/api/progress', createProgressRouter(db));
  app.use('/api/qa', createQaRouter(db));
  app.use('/api/uploads', createUploadsRouter(db, config));
  app.use('/api/admin', createAdminUploadsRouter(db));
  app.use('/api/officer', createOfficerRouter(db));
  app.use('/api/sync', createSyncRouter(db));
  app.use('/api/ai', createAiRouter(db, geminiProxy));

  // Serve built Vite dist/ in production
  const distPath = path.resolve(process.cwd(), 'dist');
  if (config.isProduction && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/l/')) {
        next();
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global JSON error handler — never leak raw stack traces
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: number }).status) : 500;
    const isClientErr = status >= 400 && status < 500;
    res.status(isClientErr ? status : 500).json({
      error: isClientErr && err instanceof Error ? err.message : 'Internal server error',
    });
  });

  return { app, db, config };
}
