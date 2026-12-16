export const SYNC_OUTBOX_KEY = 'vidyasetu_sync_outbox_v1';

export type SyncEventType =
  | 'qa_create'
  | 'upload_submit'
  | 'admin_review'
  | 'progress_complete'
  | 'vault_toggle';

export interface OutboxEvent {
  clientEventId: string;
  type: SyncEventType;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface ApiError extends Error {
  status?: number;
  code?: string;
}

export function createClientEventId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export function loadOutbox(): OutboxEvent[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SYNC_OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOutbox(events: OutboxEvent[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYNC_OUTBOX_KEY, JSON.stringify(events));
  } catch {
    // Ignore storage quota issues
  }
}

export function enqueueOutboxEvent(type: SyncEventType, payload: Record<string, unknown>): OutboxEvent {
  const event: OutboxEvent = {
    clientEventId: createClientEventId(type),
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
  const current = loadOutbox();
  saveOutbox([...current, event]);
  return event;
}

export function clearOutbox(): void {
  saveOutbox([]);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const body = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const err = new Error(body?.message || body?.error || `Request failed (${res.status})`) as ApiError;
    err.status = res.status;
    err.code = body?.code;
    throw err;
  }

  return body as T;
}

export interface ServerUser {
  id: number;
  username: string;
  display_name: string;
  role: 'student' | 'teacher' | 'admin' | 'officer';
  grade: number | null;
  school_id: number | null;
  preferred_lang: 'en' | 'kn' | 'hi';
  stars: number;
  streak_days: number;
}

export interface ServerLesson {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  titleLocalized: { en: string; kn: string; hi: string };
  descriptionLocalized: { en: string; kn: string; hi: string };
  grade: number;
  subject: 'Mathematics' | 'EVS' | 'English' | 'Kannada' | 'Hindi';
  language: 'en' | 'kn' | 'hi' | 'bilingual';
  type: 'Match' | 'Math Lab' | 'Story';
  sizeKb: number;
  content: { en: string[]; kn: string[]; hi: string[] };
  quiz: {
    question: { en: string; kn: string; hi: string };
    options: { en: string[]; kn: string[]; hi: string[] };
    correct: number;
  }[];
  isTeacherPick: boolean;
  status: 'published' | 'pending_review' | 'rejected';
  authorName: string;
  fileName: string | null;
  createdAt: string;
}

export interface ServerQuestion {
  id: number;
  client_event_id: string | null;
  student_name: string;
  grade: number;
  subject: string;
  language: 'en' | 'kn' | 'hi';
  question_text: string;
  status: 'answered' | 'waiting' | 'ai_hint';
  teacher_reply: string | null;
  ai_hint: string | null;
  created_at: string;
  answered_at: string | null;
}

export interface ServerLibraryBook {
  id: string;
  title: string;
  author: string;
  source: 'StoryWeaver' | 'NCERT' | 'KTBS' | 'OpenLibrary' | 'Gutendex' | 'VidyaSetu';
  grade: number | null;
  subject: string;
  language: string;
  category: string;
  readUrl: string;
  coverUrl: string | null;
  description: string;
  sizeKb: number;
}

export interface BookReaderStoryCard {
  id: string;
  slug: string;
  title: string;
  author: string;
  language: string;
  level: string;
  synopsis: string;
  coverUrl: string | null;
  storyUrl: string;
}

export interface BookReaderDocument {
  mode: 'pdf' | 'embed' | 'pages' | 'stories';
  title: string;
  author: string;
  source: string;
  sourceUrl: string;
  fetchedLive: boolean;
  cached: boolean;
  pdfProxyUrl?: string;
  embedUrl?: string;
  pages: Array<{
    pageNumber: number;
    heading: string;
    paragraphs: string[];
  }>;
  storyCards?: BookReaderStoryCard[];
  extractedLinks: Array<{
    label: string;
    url: string;
    isPdf: boolean;
  }>;
}

export interface OfficerOverview {
  kpis: {
    activeLearners: number;
    completionRate: number;
    schoolsSynced: number;
    totalPublishedLessons: number;
  };
  classCompletion: Array<{ grade: number; completedCount: number; percent: number }>;
  languageShares: { en: number; kn: number; hi: number };
  schools: Array<{
    id: number;
    name: string;
    clusterName: string;
    activeLearners: number;
    lastSyncedAt: string;
  }>;
}

export const apiClient = {
  health: () => apiFetch<{ status: string; db: string; aiConfigured: boolean; serverTime: string }>('/api/health'),
  me: () => apiFetch<{ user: ServerUser }>('/api/auth/me'),
  demoSwitch: (role: string) =>
    apiFetch<{ user: ServerUser }>('/api/auth/demo-switch', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),
  login: (username: string, password: string) =>
    apiFetch<{ user: ServerUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  register: (payload: { username: string; password: string; role?: string; grade?: number; displayName?: string }) =>
    apiFetch<{ user: ServerUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getLessons: (params?: Record<string, string | number | boolean | undefined>) => {
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
      }
    }
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ lessons: ServerLesson[] }>(`/api/lessons${query}`);
  },
  getLibrary: (params?: Record<string, string | number | undefined>) => {
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '' && v !== 'all') qs.set(k, String(v));
      }
    }
    const query = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch<{ books: ServerLibraryBook[] }>(`/api/library${query}`);
  },
  searchLibrary: (q: string) =>
    apiFetch<{ query: string; cached: boolean; results: ServerLibraryBook[] }>(
      `/api/library/search?q=${encodeURIComponent(q)}`,
    ),
  readLibraryBook: (params: { url: string; title: string; author: string; source: string }) => {
    const qs = new URLSearchParams(params);
    return apiFetch<BookReaderDocument>(`/api/library/read?${qs.toString()}`);
  },

  getVault: () =>
    apiFetch<{ items: Array<{ id: number; itemType: 'lesson' | 'book'; itemId: string; sizeKb: number; savedAt: string }>; totalKb: number }>('/api/vault'),
  saveToVault: (itemType: 'lesson' | 'book', itemId: string | number) =>
    apiFetch<{ items: Array<{ id: number; itemType: 'lesson' | 'book'; itemId: string; sizeKb: number; savedAt: string }>; totalKb: number }>('/api/vault', {
      method: 'POST',
      body: JSON.stringify({ itemType, itemId: String(itemId) }),
    }),
  removeFromVault: (itemType: 'lesson' | 'book', itemId: string | number) =>
    apiFetch<{ items: Array<{ id: number; itemType: 'lesson' | 'book'; itemId: string; sizeKb: number; savedAt: string }>; totalKb: number }>(
      `/api/vault/${itemType}/${encodeURIComponent(String(itemId))}`,
      { method: 'DELETE' },
    ),

  getProgress: () =>
    apiFetch<{ stars: number; streakDays: number; progress: Array<{ id: number; activity_type: string; reference_id: string; grade: number; language: string; completed: number; stars_awarded: number }> }>('/api/progress'),
  completeProgress: (payload: {
    activityType: 'lesson_quiz' | 'tap_to_match' | 'math_lab';
    referenceId: string | number;
    grade: number;
    language: 'en' | 'kn' | 'hi';
    starsAwarded?: number;
  }) =>
    apiFetch<{ stars: number; streakDays: number }>('/api/progress/complete', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getQa: () => apiFetch<{ questions: ServerQuestion[] }>('/api/qa'),
  createQuestion: (payload: { questionText: string; grade?: number; subject?: string; language?: 'en' | 'kn' | 'hi'; clientEventId?: string }) =>
    apiFetch<{ question: ServerQuestion }>('/api/qa', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  replyQuestion: (id: number, teacherReply: string) =>
    apiFetch<{ question: ServerQuestion }>(`/api/qa/${id}/reply`, {
      method: 'PATCH',
      body: JSON.stringify({ teacherReply }),
    }),

  submitUpload: (formData: FormData | Record<string, unknown>) =>
    apiFetch<{ upload: ServerLesson }>('/api/uploads', {
      method: 'POST',
      body: formData instanceof FormData ? formData : JSON.stringify(formData),
    }),
  getAdminUploads: () => apiFetch<{ uploads: ServerLesson[] }>('/api/admin/uploads'),
  reviewAdminUpload: (id: number, payload: { status?: 'published' | 'rejected' | 'pending_review'; isTeacherPick?: boolean }) =>
    apiFetch<{ upload: ServerLesson }>(`/api/admin/uploads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getOfficerOverview: () => apiFetch<OfficerOverview>('/api/officer/overview'),

  syncOutbox: async (): Promise<{ syncedCount: number; skippedCount: number }> => {
    const events = loadOutbox();
    if (events.length === 0) return { syncedCount: 0, skippedCount: 0 };
    const res = await apiFetch<{ syncedIds: string[]; skippedIds: string[]; serverTime: string }>('/api/sync', {
      method: 'POST',
      body: JSON.stringify({ events }),
    });
    const processed = new Set([...res.syncedIds, ...res.skippedIds]);
    const remaining = events.filter((e) => !processed.has(e.clientEventId));
    saveOutbox(remaining);
    return { syncedCount: res.syncedIds.length, skippedCount: res.skippedIds.length };
  },
};
