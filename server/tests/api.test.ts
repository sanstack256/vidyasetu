import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import type { ServerConfig } from '../src/config.js';
import type { DatabaseAdapter } from '../src/db/database.js';
import { verifyPassword } from '../src/utils/password.js';

function makeTestConfig(dbPath: string, overrides: Partial<ServerConfig> = {}): ServerConfig {
  return {
    port: 0,
    nodeEnv: 'test',
    isProduction: false,
    jwtSecret: 'test-jwt-secret-vidyasetu',
    dbPath,
    clientOrigin: 'http://localhost:5173',
    geminiApiKey: '',
    geminiModel: 'gemini-3.5-flash-lite',
    geminiSmartModel: 'gemini-4-hydrogen',
    uploadMaxBytes: 5 * 1024 * 1024,
    ...overrides,
  };
}

describe('VidyaSetu Backend API', () => {
  let tmpDir: string;
  let dbPath: string;
  let db: DatabaseAdapter;
  let app: ReturnType<typeof createApp>['app'];
  const externalFetchMock = vi.fn(async (url: string) => {
    if (url.includes('gutenberg.org/ebooks/101')) {
      return {
        ok: true,
        headers: { get: () => 'text/plain; charset=utf-8' },
        text: async () =>
          '*** START OF THE PROJECT GUTENBERG EBOOK ***\n\nChapter 1. The Mango Tree stood beside the village well and gave sweet fruit every summer.\n\nChildren gathered beneath its cool green shade to count mangoes and share stories.',
        json: async () => ({}),
      };
    }
    if (url.includes('gutendex.com')) {
      return {
        ok: true,
        json: async () => ({
          results: [
            {
              id: 101,
              title: 'The Mango Tree Tales',
              authors: [{ name: 'Folk Tales' }],
              languages: ['en'],
              formats: { 'text/html': 'https://www.gutenberg.org/ebooks/101.html.images' },
            },
          ],
        }),
      };
    }
    return {
      ok: true,
      json: async () => ({
        docs: [
          {
            key: '/works/OL123W',
            title: 'Counting Mangoes',
            author_name: ['A. Author'],
            first_publish_year: 2018,
            cover_i: 12345,
            ia: ['countingmangoes00'],
            language: ['eng'],
          },
        ],
      }),
    };
  });

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vidyasetu-test-'));
    dbPath = path.join(tmpDir, 'test.db');
    const created = createApp({
      config: makeTestConfig(dbPath),
      externalFetcher: externalFetchMock,
    });
    app = created.app;
    db = created.db;
  });

  afterAll(() => {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('returns healthy status from GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.db).toBe('connected');
    expect(res.body.aiConfigured).toBe(false);
    expect(typeof res.body.serverTime).toBe('string');
  });

  it('supports signup, PBKDF2 password hashing, login, logout, and RBAC 401/403 enforcement', async () => {
    // Unauthenticated /api/auth/me -> 401
    const unauth = await request(app).get('/api/auth/me');
    expect(unauth.status).toBe(401);

    const agent = request.agent(app);

    // Register student
    const reg = await agent.post('/api/auth/register').send({
      username: 'kiran_student',
      displayName: 'Kiran',
      password: 'password123',
      role: 'student',
      grade: 3,
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.username).toBe('kiran_student');

    // Verify PBKDF2 hash stored (never plaintext)
    const row = db
      .prepare('SELECT password_hash, salt FROM users WHERE username = ?')
      .get<{ password_hash: string; salt: string }>('kiran_student');
    expect(row).toBeDefined();
    expect(row!.password_hash).not.toBe('password123');
    expect(row!.salt.length).toBeGreaterThanOrEqual(32);
    expect(verifyPassword('password123', row!.password_hash, row!.salt)).toBe(true);
    expect(verifyPassword('wrongpass', row!.password_hash, row!.salt)).toBe(false);

    // Authenticated /api/auth/me -> 200
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('kiran_student');

    // Student cannot access admin or officer endpoints -> 403
    const adminForbidden = await agent.get('/api/admin/uploads');
    expect(adminForbidden.status).toBe(403);
    const officerForbidden = await agent.get('/api/officer/overview');
    expect(officerForbidden.status).toBe(403);

    // Logout clears cookie
    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(200);
    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);

    // Login again
    const login = await agent.post('/api/auth/login').send({
      username: 'kiran_student',
      password: 'password123',
    });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('student');
  });

  it('runs Teacher upload -> Admin approve + Teacher Pick -> appears in Student GET /api/lessons', async () => {
    const teacherAgent = request.agent(app);
    const swTeacher = await teacherAgent.post('/api/auth/demo-switch').send({ role: 'teacher' });
    expect(swTeacher.status).toBe(200);

    const uploadRes = await teacherAgent.post('/api/uploads').send({
      title: 'Solar Cooker Experiment',
      grade: 4,
      subject: 'EVS',
      language: 'en',
      type: 'Story',
      content: 'Sunlight warms a dark box lined with foil.\nWe can warm water using clean solar energy.',
      prompt: 'What heats the solar cooker?',
      correctAnswer: 'Sunlight',
    });
    expect(uploadRes.status).toBe(201);
    const uploadedId = uploadRes.body.upload.id;
    expect(uploadRes.body.upload.status).toBe('pending_review');

    // Not yet visible in published student lessons
    const beforeApprove = await request(app).get('/api/lessons');
    expect(beforeApprove.body.lessons.some((l: { id: number }) => l.id === uploadedId)).toBe(false);

    // Admin reviews and approves + marks Teacher Pick
    const adminAgent = request.agent(app);
    const swAdmin = await adminAgent.post('/api/auth/demo-switch').send({ role: 'admin' });
    expect(swAdmin.status).toBe(200);

    const pendingList = await adminAgent.get('/api/admin/uploads');
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.uploads.some((u: { id: number }) => u.id === uploadedId)).toBe(true);

    const approveRes = await adminAgent.patch(`/api/admin/uploads/${uploadedId}`).send({
      status: 'published',
      isTeacherPick: true,
    });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.upload.status).toBe('published');
    expect(approveRes.body.upload.isTeacherPick).toBe(true);

    // Now visible in Student GET /api/lessons
    const afterApprove = await request(app).get('/api/lessons?teacherPick=true');
    expect(afterApprove.status).toBe(200);
    const published = afterApprove.body.lessons.find((l: { id: number }) => l.id === uploadedId);
    expect(published).toBeDefined();
    expect(published.title).toBe('Solar Cooker Experiment');
    expect(published.isTeacherPick).toBe(true);
  });

  it('serves standalone QR HTML at GET /l/c2-mangoes and export HTML', async () => {
    const res = await request(app).get('/l/c2-mangoes');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('<!doctype html>');
    expect(res.text).toContain('Count with mangoes');
    expect(Buffer.byteLength(res.text, 'utf8')).toBeLessThan(20 * 1024);

    const exp = await request(app).get('/api/lessons/1/export-html?lang=kn');
    expect(exp.status).toBe(200);
    expect(exp.headers['content-disposition']).toContain('attachment');
    expect(exp.text).toContain('ಮಾವಿನ ಹಣ್ಣುಗಳನ್ನು ಎಣಿಸೋಣ');
  });

  it('searches Open Library & Gutendex and caches results in SQLite', async () => {
    const first = await request(app).get('/api/library/search?q=mango');
    expect(first.status).toBe(200);
    expect(first.body.cached).toBe(false);
    expect(first.body.results.length).toBe(2);
    expect(externalFetchMock).toHaveBeenCalledTimes(2);

    const second = await request(app).get('/api/library/search?q=mango');
    expect(second.status).toBe(200);
    expect(second.body.cached).toBe(true);
    expect(second.body.results.length).toBe(2);
    // Still 2 external calls thanks to SQLite cache
    expect(externalFetchMock).toHaveBeenCalledTimes(2);
  });

  it('fetches and paginates web books in-app via GET /api/library/read and blocks untrusted domains', async () => {
    const blocked = await request(app).get('/api/library/read?url=https://evil.example.com/file.txt');
    expect(blocked.status).toBe(400);

    const guten = await request(app).get(
      '/api/library/read?url=https://www.gutenberg.org/ebooks/101.txt&title=Mango+Tales&author=Folk&source=Gutendex',
    );
    expect(guten.status).toBe(200);
    expect(guten.body.mode).toBe('pages');
    expect(guten.body.fetchedLive).toBe(true);
    expect(guten.body.pages.length).toBeGreaterThan(0);
    expect(guten.body.pages[0].paragraphs[0]).toContain('Mango Tree');

    const pdfDoc = await request(app).get(
      '/api/library/read?url=https://ncert.nic.in/textbook/pdf/aemh101.pdf&title=NCERT+Ch+1',
    );
    expect(pdfDoc.status).toBe(200);
    expect(pdfDoc.body.mode).toBe('pdf');
    expect(pdfDoc.body.pdfProxyUrl).toContain('/api/library/proxy-pdf?url=');
  });

  it('processes offline batch POST /api/sync idempotently and ignores duplicate clientEventId retries', async () => {
    const studentAgent = request.agent(app);
    await studentAgent.post('/api/auth/demo-switch').send({ role: 'student' });

    const beforeProgress = await studentAgent.get('/api/progress');
    const initialStars = beforeProgress.body.stars;

    const batch = {
      events: [
        {
          clientEventId: 'evt-qa-001',
          type: 'qa_create',
          payload: { questionText: 'How do clouds form?', grade: 4, subject: 'EVS', language: 'en' },
        },
        {
          clientEventId: 'evt-prog-001',
          type: 'progress_complete',
          payload: { activityType: 'math_lab', referenceId: 'math-1', grade: 2, language: 'en', starsAwarded: 2 },
        },
        {
          clientEventId: 'evt-vault-001',
          type: 'vault_toggle',
          payload: { itemType: 'lesson', itemId: '1', action: 'add' },
        },
      ],
    };

    const firstSync = await studentAgent.post('/api/sync').send(batch);
    expect(firstSync.status).toBe(200);
    expect(firstSync.body.syncedIds).toEqual(['evt-qa-001', 'evt-prog-001', 'evt-vault-001']);
    expect(firstSync.body.skippedIds).toEqual([]);

    // Retry the exact same batch -> all skipped, no duplicate stars or questions
    const retrySync = await studentAgent.post('/api/sync').send(batch);
    expect(retrySync.status).toBe(200);
    expect(retrySync.body.syncedIds).toEqual([]);
    expect(retrySync.body.skippedIds).toEqual(['evt-qa-001', 'evt-prog-001', 'evt-vault-001']);

    const afterProgress = await studentAgent.get('/api/progress');
    expect(afterProgress.body.stars).toBe(initialStars + 2);

    const qaRes = await studentAgent.get('/api/qa');
    const matchingQuestions = qaRes.body.questions.filter(
      (q: { question_text: string }) => q.question_text === 'How do clouds form?',
    );
    expect(matchingQuestions.length).toBe(1);
  });

  it('returns 503 when Gemini key is unset and serves cached responses when mocked', async () => {
    const unconfigured = await request(app).post('/api/ai/explain').send({
      topic: 'Photosynthesis',
      grade: 4,
      language: 'en',
    });
    expect(unconfigured.status).toBe(503);
    expect(unconfigured.body.code).toBe('ai_unconfigured');

    // Create a second app instance with a mocked Gemini generator + configured key
    const aiDbPath = path.join(tmpDir, 'ai-test.db');
    const mockAiGen = vi.fn(async () => 'Plants use sunlight, water, and air to make their own food.');
    const aiInstance = createApp({
      config: makeTestConfig(aiDbPath, { geminiApiKey: 'test-gemini-api-key-12345' }),
      aiGenerator: mockAiGen,
    });

    try {
      const first = await request(aiInstance.app).post('/api/ai/explain').send({
        topic: 'Photosynthesis',
        grade: 4,
        language: 'en',
      });
      expect(first.status).toBe(200);
      expect(first.body.cached).toBe(false);
      expect(first.body.explanation).toContain('sunlight');
      expect(mockAiGen).toHaveBeenCalledTimes(1);

      // Repeat call hits SQLite ai_cache -> zero extra AI calls
      const second = await request(aiInstance.app).post('/api/ai/explain').send({
        topic: 'Photosynthesis',
        grade: 4,
        language: 'en',
      });
      expect(second.status).toBe(200);
      expect(second.body.cached).toBe(true);
      expect(second.body.explanation).toBe(first.body.explanation);
      expect(mockAiGen).toHaveBeenCalledTimes(1);
    } finally {
      aiInstance.db.close();
    }
  });
});
