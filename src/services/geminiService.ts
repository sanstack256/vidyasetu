import { apiFetch, type ApiError } from './apiClient.ts';

const DEMO_GEMINI_KEY_STORAGE = 'vidyasetu_demo_gemini_key';

export function getDemoGeminiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(DEMO_GEMINI_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function setDemoGeminiKey(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (key.trim()) window.localStorage.setItem(DEMO_GEMINI_KEY_STORAGE, key.trim());
    else window.localStorage.removeItem(DEMO_GEMINI_KEY_STORAGE);
  } catch {
    // Ignore storage errors
  }
}

async function aiPost<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = {};
  const demoKey = getDemoGeminiKey();
  if (demoKey) {
    headers['X-Demo-Gemini-Key'] = demoKey;
  }
  return apiFetch<T>(`/api/ai/${endpoint}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

export function isAiUnconfiguredError(err: unknown): boolean {
  const apiErr = err as ApiError | undefined;
  return apiErr?.status === 503 || apiErr?.code === 'ai_unconfigured';
}

export const geminiService = {
  explain: (topic: string, grade: number, language: 'en' | 'kn' | 'hi') =>
    aiPost<{ explanation: string; cached: boolean }>('explain', { topic, grade, language }),

  generateQuiz: (title: string, context: string, grade: number, language: 'en' | 'kn' | 'hi') =>
    aiPost<{
      questions: Array<{ question: string; options: string[]; correctIndex: number }>;
      cached: boolean;
    }>('quiz', { title, context, grade, language }),

  librarianRecommend: (query: string, grade: number | undefined, language: 'en' | 'kn' | 'hi') =>
    aiPost<{ recommendation: string; keywords: string[]; cached: boolean }>('librarian', {
      query,
      grade,
      language,
    }),

  qaHint: (questionText: string, grade: number, language: 'en' | 'kn' | 'hi', questionId?: number) =>
    aiPost<{ hint: string; cached: boolean }>('qa-hint', {
      questionId,
      questionText,
      grade,
      language,
    }),

  draftLesson: (topic: string, grade: number, subject: string, language: 'en' | 'kn' | 'hi') =>
    aiPost<{ title: string; content: string; prompt: string; correctAnswer: string; cached: boolean }>(
      'draft-lesson',
      { topic, grade, subject, language },
    ),

  translateLesson: (payload: {
    title: string;
    content: string;
    prompt?: string;
    correctAnswer?: string;
    targetLanguage: 'en' | 'kn' | 'hi';
  }) =>
    aiPost<{ title: string; content: string; prompt?: string; correctAnswer?: string; cached: boolean }>(
      'translate',
      payload,
    ),

  reviewUpload: (title: string, content: string, grade: number, language: 'en' | 'kn' | 'hi') =>
    aiPost<{ readingLevelFit: string; childSafety: string; improvementTip: string; cached: boolean }>(
      'review-upload',
      { title, content, grade, language },
    ),

  clusterBrief: (language: 'en' | 'kn' | 'hi') =>
    aiPost<{ recommendations: string[]; cached: boolean }>('cluster-brief', { language }),
};
