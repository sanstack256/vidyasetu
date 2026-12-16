import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import { AiUnconfiguredError, type GeminiProxy } from '../services/geminiProxy.js';

const langEnum = z.enum(['en', 'kn', 'hi']).default('en');

const explainSchema = z.object({
  topic: z.string().trim().min(1).max(300),
  grade: z.coerce.number().int().min(1).max(5).default(2),
  language: langEnum,
});

const quizSchema = z.object({
  title: z.string().trim().min(1).max(200),
  context: z.string().trim().max(2000).default(''),
  grade: z.coerce.number().int().min(1).max(5).default(2),
  language: langEnum,
});

const librarianSchema = z.object({
  query: z.string().trim().min(1).max(200),
  grade: z.coerce.number().int().min(1).max(5).optional(),
  language: langEnum,
});

const qaHintSchema = z.object({
  questionId: z.coerce.number().int().positive().optional(),
  questionText: z.string().trim().min(2).max(1000),
  grade: z.coerce.number().int().min(1).max(5).default(2),
  language: langEnum,
});

const draftLessonSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  grade: z.coerce.number().int().min(1).max(5).default(2),
  subject: z.string().trim().min(1).max(60).default('EVS'),
  language: langEnum,
});

const translateSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(4000),
  prompt: z.string().trim().max(300).optional(),
  correctAnswer: z.string().trim().max(200).optional(),
  sourceLanguage: langEnum.optional(),
  targetLanguage: langEnum,
});

const reviewUploadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(4000),
  grade: z.coerce.number().int().min(1).max(5).default(2),
  language: langEnum,
});

const clusterBriefSchema = z.object({
  language: langEnum,
});

const unifiedAiSchema = z.object({
  task: z.enum([
    'explain',
    'quiz',
    'librarian',
    'qa_hint',
    'draft_lesson',
    'translate_lesson',
    'review_upload',
    'cluster_brief',
    'route_intent',
    'define_word',
    'socratic_hint',
    'simplify_passage',
    'scan_to_lesson',
    'cluster_qa',
  ]),
  prompt: z.string().trim().min(1).max(8000),
  context: z.string().trim().max(5000).optional(),
  lang: langEnum,
  grade: z.coerce.number().int().min(1).max(5).optional(),
  expectJson: z.boolean().optional(),
  imageBase64: z.string().max(400_000).optional(),
  imageMimeType: z.string().max(60).optional(),
});

function langName(lang: 'en' | 'kn' | 'hi'): string {
  return lang === 'kn' ? 'Kannada' : lang === 'hi' ? 'Hindi' : 'English';
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

export function createAiRouter(db: DatabaseAdapter, geminiProxy: GeminiProxy): Router {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many AI requests. Please wait a minute and try again.' },
  });
  router.use(limiter);

  function demoKeyFrom(req: Request): string | undefined {
    const val = req.header('X-Demo-Gemini-Key');
    return typeof val === 'string' ? val : undefined;
  }

  function handleError(err: unknown, res: Response) {
    if (err instanceof AiUnconfiguredError) {
      res.status(503).json({
        code: err.code,
        error: 'Add GEMINI_API_KEY in server environment settings or AI Setup to enable AI features.',
        message: err.message,
      });
      return;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (/429|rate limit|quota|resource_exhausted/i.test(msg)) {
      res.status(429).json({ code: 'rate_limited', error: 'AI helper is busy right now. Please try again in a minute.' });
      return;
    }
    if (/401|403|api key not valid|permission|unauthorized/i.test(msg)) {
      res.status(401).json({ code: 'invalid_key', error: 'The configured Gemini API key is invalid or lacks permission.' });
      return;
    }
    if (/timeout|aborted|timed out/i.test(msg)) {
      res.status(504).json({ code: 'ai_timeout', error: 'AI request timed out. Please try again.' });
      return;
    }
    res.status(502).json({
      code: 'ai_error',
      error: 'AI service temporarily unavailable',
      message: msg,
    });
  }

  // Unified GET /api/ai status check
  router.get('/', (req, res) => {
    res.json({
      configured: geminiProxy.isConfigured(demoKeyFrom(req)),
      serverConfigured: geminiProxy.isConfigured(),
    });
  });

  // Unified POST /api/ai endpoint supporting all 8 tasks
  router.post('/', async (req, res) => {
    const parsed = unifiedAiSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid AI request payload', details: parsed.error.flatten() });
      return;
    }
    const { task, prompt, context, lang, grade = 2, imageBase64, imageMimeType } = parsed.data;
    const ctx = context ? `\nContext: ${context.slice(0, 1600)}` : '';
    const language = langName(lang);

    let fullPrompt = prompt;
    let expectJson = parsed.data.expectJson ?? false;
    let useSmartModel = false;
    let responseSchema: Record<string, unknown> | undefined;
    let fallback: unknown = prompt;

    switch (task) {
      case 'explain':
        expectJson = false;
        fullPrompt = `You are a child-safe Indian primary school teacher. Explain "${prompt}" for Class ${grade} in ${language} in 3 short, friendly sentences with one everyday rural Indian example.${ctx}`;
        break;
      case 'quiz':
        expectJson = true;
        fullPrompt = `Create a 2-question multiple-choice quiz in ${language} for Class ${grade} about "${prompt}".${ctx}`;
        responseSchema = {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              question: { type: 'STRING' },
              options: { type: 'ARRAY', items: { type: 'STRING' } },
              correctIndex: { type: 'INTEGER' },
              explanation: { type: 'STRING' },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        };
        fallback = [
          {
            question: `What is the key idea of ${prompt}?`,
            options: ['Main concept', 'Unrelated idea', 'Skip'],
            correctIndex: 0,
            explanation: 'Review the lesson summary to reinforce the main idea.',
          },
        ];
        break;
      case 'librarian':
        expectJson = true;
        fullPrompt = `As a friendly Indian primary school librarian, help a Class ${grade} student searching for "${prompt}" in ${language}.`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            recommendation: { type: 'STRING' },
            keywords: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['recommendation', 'keywords'],
        };
        fallback = { recommendation: `Here are books related to ${prompt}.`, keywords: [prompt] };
        break;
      case 'qa_hint':
        expectJson = false;
        fullPrompt = `Give a short, encouraging Class ${grade} study hint in ${language} (2-3 simple sentences) for this student question: "${prompt}".${ctx}`;
        break;
      case 'draft_lesson':
        expectJson = true;
        useSmartModel = true;
        fullPrompt = `Draft a compact (<30 KB) Class ${grade} primary lesson in ${language} on "${prompt}".${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'subtitle', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        };
        fallback = { title: prompt, subtitle: prompt, paragraphs: [prompt], quizPrompt: `What did we learn about ${prompt}?`, correctAnswer: prompt };
        break;
      case 'translate_lesson':
        expectJson = true;
        fullPrompt = `Translate this lesson JSON into natural, child-friendly ${language}. Keep the exact JSON schema.\nInput: ${prompt}${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'subtitle', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        };
        fallback = safeJsonParse(prompt, { title: prompt, subtitle: '', paragraphs: [prompt], quizPrompt: '', correctAnswer: '' });
        break;
      case 'review_upload':
        expectJson = true;
        fullPrompt = `Review this Class ${grade} teacher upload in ${language}: "${prompt}".${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            gradeFit: { type: 'STRING' },
            safetyStatus: { type: 'STRING' },
            suggestion: { type: 'STRING' },
          },
          required: ['gradeFit', 'safetyStatus', 'suggestion'],
        };
        fallback = { gradeFit: `Suitable for Class ${grade}`, safetyStatus: 'Safe', suggestion: 'Add one everyday classroom example.' };
        break;
      case 'cluster_brief':
        expectJson = true;
        useSmartModel = true;
        fullPrompt = `Analyze these rural school cluster metrics and write a 7-day action plan with 3 concrete, measurable steps in ${language} for an Education Officer.\nMetrics: ${prompt}${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            actions: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['actions'],
        };
        fallback = { actions: ['Focus support on classes with lower activity completion.', 'Share offline lesson packs with low-sync schools.', 'Expand regional language practice packs.'] };
        break;
      case 'route_intent':
        expectJson = true;
        fullPrompt = `Convert this primary-school user command into a structured UI action in ${language}: "${prompt}".${ctx}\nAllowed actions: filter_library, open_item, start_quiz, save_to_vault, ask_qa, answer_directly.`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            action: { type: 'STRING' },
            filters: {
              type: 'OBJECT',
              properties: {
                grade: { type: 'INTEGER' },
                language: { type: 'STRING' },
                category: { type: 'STRING' },
                maxSizeKb: { type: 'INTEGER' },
                keywords: { type: 'ARRAY', items: { type: 'STRING' } },
              },
            },
            targetId: { type: 'STRING' },
            friendlyReply: { type: 'STRING' },
          },
          required: ['action', 'friendlyReply'],
        };
        fallback = { action: 'filter_library', filters: { keywords: [prompt] }, friendlyReply: `Searching for "${prompt}".` };
        break;
      case 'define_word':
        expectJson = true;
        fullPrompt = `Define the word "${prompt}" simply for a Class ${grade} student in ${language} with 1 short meaning sentence and 1 everyday example sentence.${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            meaning: { type: 'STRING' },
            example: { type: 'STRING' },
          },
          required: ['word', 'meaning', 'example'],
        };
        fallback = { word: prompt, meaning: `A key word used in this Class ${grade} lesson.`, example: `Try using "${prompt}" in a short sentence.` };
        break;
      case 'socratic_hint':
        expectJson = false;
        fullPrompt = `A Class ${grade} student missed a question twice. Give 1 gentle Socratic hint in ${language} that guides them to think without revealing the final answer.\nQuestion: "${prompt}"${ctx}`;
        break;
      case 'simplify_passage':
        expectJson = true;
        fullPrompt = `Rewrite this passage for ${prompt} reading level in ${language} (short, clear sentences for rural primary children). If level is "challenge", also include 1 bonus critical-thinking question.${ctx}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            bonusQuestion: { type: 'STRING' },
          },
          required: ['paragraphs'],
        };
        fallback = { paragraphs: (context || prompt).split(/\n+/).filter(Boolean) };
        break;
      case 'scan_to_lesson':
        expectJson = true;
        useSmartModel = true;
        fullPrompt = `Extract a clean, compact (<30 KB) primary school lesson from this textbook/chalkboard photo in ${language}. Detect grade (1-5), subject (Mathematics, EVS, English, Kannada, Hindi), title, 3-4 clean paragraphs, 1 quiz prompt, and its correct answer. ${prompt}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            grade: { type: 'INTEGER' },
            subject: { type: 'STRING' },
            language: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'grade', 'subject', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        };
        fallback = {
          title: 'Scanned Classroom Lesson',
          subtitle: 'Extracted from photo',
          grade,
          subject: 'EVS',
          language: lang,
          paragraphs: ['Review and edit the scanned text before publishing.'],
          quizPrompt: 'What is the main idea of this page?',
          correctAnswer: 'Key concept from the scanned page',
        };
        break;
      case 'cluster_qa':
        expectJson = true;
        fullPrompt = `Group these unanswered primary school student questions by topic and draft 1 helpful shared teacher reply per cluster in ${language}.\nQuestions JSON: ${prompt}`;
        responseSchema = {
          type: 'OBJECT',
          properties: {
            clusters: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  topic: { type: 'STRING' },
                  questionIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                  sharedReply: { type: 'STRING' },
                },
                required: ['topic', 'questionIds', 'sharedReply'],
              },
            },
          },
          required: ['clusters'],
        };
        fallback = { clusters: [] };
        break;
    }

    try {
      const result = await geminiProxy.runCached<unknown>({
        feature: `unified_${task}`,
        language: lang,
        cacheInput: { prompt: prompt.slice(0, 500), context: context?.slice(0, 300), grade, hasImg: Boolean(imageBase64), imgSig: imageBase64?.slice(0, 64) },
        demoKey: demoKeyFrom(req),
        prompt: fullPrompt,
        expectJson,
        responseSchema,
        useSmartModel,
        imageBase64,
        imageMimeType,
        parse: (raw) => (expectJson ? safeJsonParse(raw, fallback) : raw.trim()),
      });
      res.json({ task, lang, data: result.data, cached: result.cached, modelUsed: result.modelUsed });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/explain', async (req, res) => {
    const parsed = explainSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid explain request' });
      return;
    }
    const { topic, grade, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{ explanation: string }>({
        feature: 'explain',
        language,
        cacheInput: { topic, grade },
        demoKey: demoKeyFrom(req),
        prompt: `Explain "${topic}" simply for a Class ${grade} primary school student in India in ${langName(language)}. Use 3 short, friendly sentences.`,
        parse: (raw) => ({ explanation: raw.trim() }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/quiz', async (req, res) => {
    const parsed = quizSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid quiz request' });
      return;
    }
    const { title, context, grade, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{
        questions: Array<{ question: string; options: string[]; correctIndex: number }>;
      }>({
        feature: 'quiz',
        language,
        cacheInput: { title, context: context.slice(0, 300), grade },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Create a 2-question multiple-choice quiz in ${langName(language)} for Class ${grade} about "${title}". Context: ${context.slice(0, 600)}. Return JSON: {"questions":[{"question":"...","options":["A","B","C"],"correctIndex":0}]}`,
        parse: (raw) =>
          safeJsonParse(raw, {
            questions: [
              {
                question: `What did you learn from ${title}?`,
                options: ['Key idea', 'Nothing', 'Skip'],
                correctIndex: 0,
              },
            ],
          }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/librarian', async (req, res) => {
    const parsed = librarianSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid librarian request' });
      return;
    }
    const { query, grade, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{ recommendation: string; keywords: string[] }>({
        feature: 'librarian',
        language,
        cacheInput: { query, grade },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Act as a friendly primary school librarian in India. A Class ${grade || '1-5'} student searched for "${query}". Reply in ${langName(language)} with JSON: {"recommendation":"short friendly advice","keywords":["kw1","kw2","kw3"]}`,
        parse: (raw) => safeJsonParse(raw, { recommendation: raw.trim(), keywords: [query] }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/qa-hint', async (req, res) => {
    const parsed = qaHintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid qa-hint request' });
      return;
    }
    const { questionId, questionText, grade, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{ hint: string }>({
        feature: 'qa_hint',
        language,
        cacheInput: { questionText, grade },
        demoKey: demoKeyFrom(req),
        prompt: `Give a gentle, age-appropriate 2-sentence study hint in ${langName(language)} for a Class ${grade} student asking: "${questionText}".`,
        parse: (raw) => ({ hint: raw.trim() }),
      });

      if (questionId) {
        db.prepare(
          "UPDATE questions SET ai_hint = ?, status = CASE WHEN status = 'waiting' THEN 'ai_hint' ELSE status END WHERE id = ?",
        ).run(result.data.hint, questionId);
      }

      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/draft-lesson', async (req, res) => {
    const parsed = draftLessonSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid draft-lesson request' });
      return;
    }
    const { topic, grade, subject, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{
        title: string;
        content: string;
        prompt: string;
        correctAnswer: string;
      }>({
        feature: 'draft_lesson',
        language,
        cacheInput: { topic, grade, subject },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Draft a compact (<30 KB) Class ${grade} ${subject} lesson on "${topic}" in ${langName(language)}. Return JSON: {"title":"...","content":"3 short paragraphs separated by newlines","prompt":"1 self-check question","correctAnswer":"short answer"}`,
        parse: (raw) =>
          safeJsonParse(raw, {
            title: topic,
            content: raw.trim(),
            prompt: `What is the main idea of ${topic}?`,
            correctAnswer: topic,
          }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/translate', async (req, res) => {
    const parsed = translateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid translate request' });
      return;
    }
    const { title, content, prompt, correctAnswer, targetLanguage } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{
        title: string;
        content: string;
        prompt?: string;
        correctAnswer?: string;
      }>({
        feature: 'translate',
        language: targetLanguage,
        cacheInput: { title, content, prompt, correctAnswer },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Translate the following primary school lesson fields into natural ${langName(targetLanguage)}. Return JSON with keys title, content, prompt, correctAnswer: ${JSON.stringify({ title, content, prompt, correctAnswer })}`,
        parse: (raw) => safeJsonParse(raw, { title, content, prompt, correctAnswer }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/review-upload', async (req, res) => {
    const parsed = reviewUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid review-upload request' });
      return;
    }
    const { title, content, grade, language } = parsed.data;
    try {
      const result = await geminiProxy.runCached<{
        readingLevelFit: string;
        childSafety: string;
        improvementTip: string;
      }>({
        feature: 'review_upload',
        language,
        cacheInput: { title, content: content.slice(0, 600), grade },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Review this Class ${grade} teacher upload ("${title}": ${content.slice(0, 600)}) in ${langName(language)}. Return JSON: {"readingLevelFit":"...","childSafety":"Safe / Needs review","improvementTip":"1 concise tip"}`,
        parse: (raw) =>
          safeJsonParse(raw, {
            readingLevelFit: `Suitable for Class ${grade}`,
            childSafety: 'Safe',
            improvementTip: raw.trim() || 'Add one visual example for young readers.',
          }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  router.post('/cluster-brief', async (req, res) => {
    const parsed = clusterBriefSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cluster-brief request' });
      return;
    }
    const { language } = parsed.data;
    const schools = db
      .prepare('SELECT name, cluster_name, active_learners FROM schools ORDER BY active_learners ASC LIMIT 5')
      .all();
    const totalProgress =
      db.prepare('SELECT COUNT(*) as count FROM activity_progress').get<{ count: number }>()?.count ?? 0;

    try {
      const result = await geminiProxy.runCached<{ recommendations: string[] }>({
        feature: 'cluster_brief',
        language,
        cacheInput: { schools, totalProgress },
        demoKey: demoKeyFrom(req),
        expectJson: true,
        prompt: `Given live rural school cluster metrics (${JSON.stringify({ schools, totalProgress })}), provide 3 short actionable recommendations for a Block Education Officer in ${langName(language)}. Return JSON: {"recommendations":["...","...","..."]}`,
        parse: (raw) =>
          safeJsonParse(raw, {
            recommendations: [raw.trim() || 'Prioritize offline lesson pack distribution to low-sync schools.'],
          }),
      });
      res.json({ ...result.data, cached: result.cached });
    } catch (err) {
      handleError(err, res);
    }
  });

  return router;
}
