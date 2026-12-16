import type { AppLanguage } from '../store/VidyaSetuContext.tsx';

export type AiTask =
  | 'explain'
  | 'quiz'
  | 'librarian'
  | 'qa_hint'
  | 'draft_lesson'
  | 'translate_lesson'
  | 'review_upload'
  | 'cluster_brief';

export interface AiQuizQuestion {
  question: string;
  options: [string, string, string] | string[];
  correctIndex: 0 | 1 | 2;
  explanation: string;
}

export interface AiLibrarianResult {
  recommendation: string;
  keywords: string[];
}

export interface AiLessonDraft {
  title: string;
  subtitle: string;
  paragraphs: string[];
  quizPrompt: string;
  correctAnswer: string;
}

export interface AiUploadReview {
  gradeFit: string;
  safetyStatus: 'Safe' | 'Needs Review';
  suggestion: string;
}

export interface AiClusterBrief {
  actions: string[];
}

export interface AiCallResult<T> {
  data: T;
  fromCache: boolean;
}

export class AiClientError extends Error {
  code: string;
  status?: number;
  constructor(message: string, code = 'ai_error', status?: number) {
    super(message);
    this.name = 'AiClientError';
    this.code = code;
    this.status = status;
  }
}

const AI_CACHE_KEY = 'vidyasetu_ai_cache_v1';
const DEMO_KEY_SESSION_STORAGE = 'vidyasetu_demo_gemini_key';
const MAX_CACHE_ENTRIES = 60;

interface CacheEntry {
  data: unknown;
  savedAt: number;
}

type CacheMap = Record<string, CacheEntry>;

const OFFLINE_MESSAGES: Record<AppLanguage, string> = {
  en: 'Offline Mode is active. Switch to Synced Mode to generate new AI answers (cached answers still work offline).',
  kn: 'ಆಫ್ಲೈನ್ ಮೋಡ್ ಸಕ್ರಿಯವಾಗಿದೆ. ಹೊಸ AI ಉತ್ತರಗಳಿಗಾಗಿ ಸಿಂಕ್ ಮೋಡ್‌ಗೆ ಬದಲಾಯಿಸಿ (ಉಳಿಸಿದ ಉತ್ತರಗಳು ಆಫ್ಲೈನ್‌ನಲ್ಲಿ ಲಭ್ಯವಿವೆ).',
  hi: 'ऑफ़लाइन मोड सक्रिय है। नए AI उत्तर पाने के लिए सिंक मोड चालू करें (सहेजे गए उत्तर ऑफ़लाइन भी चलते हैं)।',
};

export function getDemoSessionKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.sessionStorage.getItem(DEMO_KEY_SESSION_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setDemoSessionKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (key.trim()) window.sessionStorage.setItem(DEMO_KEY_SESSION_STORAGE, key.trim());
    else window.sessionStorage.removeItem(DEMO_KEY_SESSION_STORAGE);
  } catch {
    // Ignore storage quota errors
  }
}

function normalizePrompt(prompt: string): string {
  return prompt.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 180);
}

function makeCacheKey(task: AiTask, lang: AppLanguage, grade: number | undefined, prompt: string): string {
  return `${task}:${lang}:${grade ?? 0}:${normalizePrompt(prompt)}`;
}

function readCache(): CacheMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(AI_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CacheMap) : {};
  } catch {
    return {};
  }
}

function writeCacheEntry(key: string, data: unknown): void {
  if (typeof window === 'undefined') return;
  const cache = readCache();
  cache[key] = { data, savedAt: Date.now() };

  const attemptSave = (entries: [string, CacheEntry][]) => {
    window.localStorage.setItem(AI_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  };

  let sorted = Object.entries(cache)
    .sort((a, b) => b[1].savedAt - a[1].savedAt)
    .slice(0, MAX_CACHE_ENTRIES);

  while (sorted.length > 0) {
    try {
      attemptSave(sorted);
      return;
    } catch {
      // Storage full on low-RAM device: evict oldest entries and retry
      sorted = sorted.slice(0, Math.max(0, sorted.length - 5));
    }
  }
}

export async function checkAiStatus(): Promise<{ configured: boolean; serverConfigured: boolean }> {
  try {
    const headers: Record<string, string> = {};
    const demoKey = getDemoSessionKey();
    if (demoKey) headers['X-Demo-Gemini-Key'] = demoKey;
    const res = await fetch('/api/ai', { headers, credentials: 'include' });
    if (!res.ok) return { configured: Boolean(demoKey), serverConfigured: false };
    const body = (await res.json()) as { configured?: boolean; serverConfigured?: boolean };
    return {
      configured: Boolean(body.configured || demoKey),
      serverConfigured: Boolean(body.serverConfigured ?? body.configured),
    };
  } catch {
    return { configured: Boolean(getDemoSessionKey()), serverConfigured: false };
  }
}

async function runAiTask<T>(params: {
  task: AiTask;
  prompt: string;
  context?: string;
  lang: AppLanguage;
  grade?: number;
  expectJson?: boolean;
  isOffline: boolean;
  validate?: (raw: unknown) => T;
}): Promise<AiCallResult<T>> {
  const cacheKey = makeCacheKey(params.task, params.lang, params.grade, params.prompt);
  const cache = readCache();
  if (cache[cacheKey]) {
    const cachedData = params.validate ? params.validate(cache[cacheKey].data) : (cache[cacheKey].data as T);
    return { data: cachedData, fromCache: true };
  }

  const browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (params.isOffline || browserOffline) {
    throw new AiClientError(OFFLINE_MESSAGES[params.lang], 'offline', 0);
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const demoKey = getDemoSessionKey();
  if (demoKey) {
    headers['X-Demo-Gemini-Key'] = demoKey;
  }

  let res: Response;
  try {
    res = await fetch('/api/ai', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        task: params.task,
        prompt: params.prompt,
        context: params.context,
        lang: params.lang,
        grade: params.grade,
        expectJson: params.expectJson,
      }),
    });
  } catch {
    throw new AiClientError(OFFLINE_MESSAGES[params.lang], 'network_error', 0);
  }

  const body = (await res.json().catch(() => null)) as { data?: unknown; code?: string; error?: string; message?: string } | null;

  if (!res.ok) {
    throw new AiClientError(
      body?.error || body?.message || `AI request failed (${res.status})`,
      body?.code || (res.status === 503 ? 'ai_unconfigured' : 'ai_error'),
      res.status,
    );
  }

  const validated = params.validate ? params.validate(body?.data) : (body?.data as T);
  writeCacheEntry(cacheKey, validated);
  return { data: validated, fromCache: false };
}

export function isAiConfigOrOfflineError(err: unknown): boolean {
  return err instanceof AiClientError && (err.code === 'ai_unconfigured' || err.code === 'offline' || err.status === 503);
}

export const aiClient = {
  explainTopic: (params: { topic: string; context?: string; lang: AppLanguage; grade?: number; isOffline: boolean }) =>
    runAiTask<string>({
      task: 'explain',
      prompt: params.topic,
      context: params.context,
      lang: params.lang,
      grade: params.grade,
      expectJson: false,
      isOffline: params.isOffline,
      validate: (raw) => String(raw || '').trim(),
    }),

  generateQuiz: (params: { title: string; context?: string; lang: AppLanguage; grade?: number; isOffline: boolean }) =>
    runAiTask<AiQuizQuestion[]>({
      task: 'quiz',
      prompt: params.title,
      context: params.context,
      lang: params.lang,
      grade: params.grade,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const list = Array.isArray(raw)
          ? raw
          : raw && typeof raw === 'object' && Array.isArray((raw as { questions?: unknown[] }).questions)
            ? (raw as { questions: unknown[] }).questions
            : [];
        const normalized = list
          .slice(0, 2)
          .map((item) => {
            const q = item as Partial<AiQuizQuestion>;
            const opts = Array.isArray(q.options) && q.options.length >= 2 ? q.options.slice(0, 3).map(String) : ['Option A', 'Option B', 'Option C'];
            const idx = typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex < opts.length ? q.correctIndex : 0;
            return {
              question: String(q.question || `Question about ${params.title}`),
              options: opts,
              correctIndex: idx as 0 | 1 | 2,
              explanation: String(q.explanation || 'Great effort! Review the passage to confirm.'),
            };
          });
        if (normalized.length === 0) {
          throw new AiClientError('AI returned an empty quiz. Please try again.', 'malformed_json');
        }
        return normalized;
      },
    }),

  askLibrarian: (params: { query: string; lang: AppLanguage; grade?: number; isOffline: boolean }) =>
    runAiTask<AiLibrarianResult>({
      task: 'librarian',
      prompt: params.query,
      lang: params.lang,
      grade: params.grade,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiLibrarianResult>;
        return {
          recommendation: String(obj.recommendation || `Showing books matching "${params.query}".`),
          keywords: Array.isArray(obj.keywords) ? obj.keywords.map(String).filter(Boolean).slice(0, 4) : [params.query],
        };
      },
    }),

  getQaHint: (params: { question: string; lang: AppLanguage; grade?: number; isOffline: boolean }) =>
    runAiTask<string>({
      task: 'qa_hint',
      prompt: params.question,
      lang: params.lang,
      grade: params.grade,
      expectJson: false,
      isOffline: params.isOffline,
      validate: (raw) => String(raw || '').trim(),
    }),

  draftLesson: (params: { topic: string; subject: string; lang: AppLanguage; grade: number; isOffline: boolean }) =>
    runAiTask<AiLessonDraft>({
      task: 'draft_lesson',
      prompt: `${params.subject}: ${params.topic}`,
      context: `Subject: ${params.subject}, Class ${params.grade}`,
      lang: params.lang,
      grade: params.grade,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiLessonDraft>;
        const paragraphs = Array.isArray(obj.paragraphs)
          ? obj.paragraphs.map(String).filter(Boolean)
          : typeof (obj as { content?: string }).content === 'string'
            ? (obj as { content: string }).content.split(/\n+/).filter(Boolean)
            : [params.topic];
        return {
          title: String(obj.title || params.topic),
          subtitle: String(obj.subtitle || paragraphs[0]?.slice(0, 100) || params.topic),
          paragraphs,
          quizPrompt: String(obj.quizPrompt || `What did we learn about ${params.topic}?`),
          correctAnswer: String(obj.correctAnswer || params.topic),
        };
      },
    }),

  translateLesson: (params: { draft: AiLessonDraft; targetLang: AppLanguage; isOffline: boolean }) =>
    runAiTask<AiLessonDraft>({
      task: 'translate_lesson',
      prompt: JSON.stringify(params.draft),
      lang: params.targetLang,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiLessonDraft>;
        return {
          title: String(obj.title || params.draft.title),
          subtitle: String(obj.subtitle || params.draft.subtitle),
          paragraphs: Array.isArray(obj.paragraphs) ? obj.paragraphs.map(String).filter(Boolean) : params.draft.paragraphs,
          quizPrompt: String(obj.quizPrompt || params.draft.quizPrompt),
          correctAnswer: String(obj.correctAnswer || params.draft.correctAnswer),
        };
      },
    }),

  reviewUpload: (params: { title: string; content: string; lang: AppLanguage; grade: number; isOffline: boolean }) =>
    runAiTask<AiUploadReview>({
      task: 'review_upload',
      prompt: params.title,
      context: params.content,
      lang: params.lang,
      grade: params.grade,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiUploadReview>;
        const safety = obj.safetyStatus === 'Needs Review' ? 'Needs Review' : 'Safe';
        return {
          gradeFit: String(obj.gradeFit || `Fits Class ${params.grade}`),
          safetyStatus: safety,
          suggestion: String(obj.suggestion || 'Add one everyday local example.'),
        };
      },
    }),

  generateClusterBrief: (params: { metricsSummary: string; lang: AppLanguage; isOffline: boolean }) =>
    runAiTask<AiClusterBrief>({
      task: 'cluster_brief',
      prompt: params.metricsSummary,
      lang: params.lang,
      expectJson: true,
      isOffline: params.isOffline,
      validate: (raw) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<AiClusterBrief>;
        const actions = Array.isArray(obj.actions) ? obj.actions.map(String).filter(Boolean).slice(0, 3) : [];
        if (actions.length === 0) {
          throw new AiClientError('Could not generate cluster actions. Please try again.', 'malformed_json');
        }
        return { actions };
      },
    }),
};
