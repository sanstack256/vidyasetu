import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  apiClient,
  clearOutbox,
  type OfficerOverview,
  type ServerLesson,
  type ServerLibraryBook,
  type ServerQuestion,
} from '../services/apiClient.ts';
import type { SavedLibraryBookmark } from '../data/libraryCatalog.ts';

export type AppLanguage = 'en' | 'kn' | 'hi';
export type AppRole = 'student' | 'teacher' | 'school_admin' | 'education_officer';
export type AppSubject = 'Mathematics' | 'EVS' | 'English' | 'Kannada' | 'Hindi';
export type ActivityType = 'Match' | 'Math Lab' | 'Story';

export interface Lesson {
  id: number;
  slug?: string;
  title: Record<AppLanguage, string>;
  description: Record<AppLanguage, string>;
  grade: number;
  subject: AppSubject;
  language: AppLanguage | 'bilingual';
  type: ActivityType;
  sizeKb: number;
  status: 'pending' | 'approved';
  teacherPick?: boolean;
  teacherCreated?: boolean;
  content: Record<AppLanguage, string[]>;
  quiz: { question: Record<AppLanguage, string>; options: Record<AppLanguage, string[]>; correct: number }[];
}

export interface PendingUpload {
  id: number;
  title: string;
  grade: number;
  subject: AppSubject;
  language: AppLanguage | 'bilingual';
  type: ActivityType;
  content: string;
  prompt?: string;
  correctAnswer?: string;
  sizeKb: number;
  status: 'pending' | 'approved' | 'queued_offline' | 'pending_review' | 'approval_queued' | 'rejection_queued' | 'rejected';
  author: string;
  createdAt: string;
  attachment?: { name: string; size: number; type: string };
}

export interface ClassroomQuestion {
  id: number;
  text: string;
  status: 'answered' | 'waiting' | 'queued' | 'ai_hint';
  reply?: string;
  aiHint?: string;
}

export interface VidyaSetuState {
  language: AppLanguage;
  theme: 'light' | 'dark';
  role: AppRole;
  activeStudentTab: 'learn' | 'library' | 'activities' | 'vault' | 'qa';
  isOffline: boolean;
  stars: number;
  streak: number;
  saved: number[];
  savedBooks: SavedLibraryBookmark[];
  scores: Record<number, number>;
  readerProgress: Record<number, number>;
  lessonViews: Record<number, number>;
  languageViews: Record<AppLanguage, number>;
  activityCompletions: Record<number, number>;
  lessons: Lesson[];
  uploads: PendingUpload[];
  teacherPicks: number[];
  verifiedTeachers: string[];
  questions: ClassroomQuestion[];
  libraryBooks: ServerLibraryBook[];
  officerOverview: OfficerOverview | null;
}

const STORAGE_KEY = 'vidyasetu_app_state_v1';
const defaults: VidyaSetuState = {
  language: 'en',
  theme: 'light',
  role: 'student',
  activeStudentTab: 'learn',
  isOffline: typeof navigator === 'undefined' ? true : !navigator.onLine,
  stars: 12,
  streak: 3,
  saved: [],
  savedBooks: [],
  scores: {},
  readerProgress: {},
  lessonViews: {},
  languageViews: { en: 0, kn: 0, hi: 0 },
  activityCompletions: {},
  lessons: [],
  uploads: [],
  teacherPicks: [],
  verifiedTeachers: [],
  questions: [
    {
      id: 1,
      text: 'How do I remember the 5 times table?',
      status: 'answered',
      reply: 'Try counting in groups of five: 5, 10, 15, 20. Use your fingers to help!',
    },
    { id: 2, text: 'Why do plants need sunlight?', status: 'waiting' },
  ],
  libraryBooks: [],
  officerOverview: null,
};

function mapServerLesson(s: ServerLesson): Lesson {
  return {
    id: s.id,
    slug: s.slug,
    title: s.titleLocalized,
    description: s.descriptionLocalized,
    grade: s.grade,
    subject: s.subject,
    language: s.language,
    type: s.type,
    sizeKb: s.sizeKb,
    status: s.status === 'published' ? 'approved' : 'pending',
    teacherPick: s.isTeacherPick,
    teacherCreated: s.authorName !== 'VidyaSetu Editorial',
    content: s.content,
    quiz: s.quiz,
  };
}

function mapServerUpload(s: ServerLesson): PendingUpload {
  return {
    id: s.id,
    title: s.title,
    grade: s.grade,
    subject: s.subject,
    language: s.language,
    type: s.type,
    content: (s.content.en || []).join('\n'),
    prompt: s.quiz[0]?.question?.en,
    correctAnswer: s.quiz[0]?.options?.en?.[0],
    sizeKb: s.sizeKb,
    status: s.status === 'published' ? 'approved' : s.status === 'rejected' ? 'rejected' : 'pending_review',
    author: s.authorName || 'Primary Teacher',
    createdAt: s.createdAt,
    ...(s.fileName ? { attachment: { name: s.fileName, size: s.sizeKb * 1024, type: 'text/plain' } } : {}),
  };
}

function mapServerQuestion(q: ServerQuestion): ClassroomQuestion {
  return {
    id: q.id,
    text: q.question_text,
    status: q.status,
    reply: q.teacher_reply || undefined,
    aiHint: q.ai_hint || undefined,
  };
}

interface StoreContextValue {
  state: VidyaSetuState;
  setState: React.Dispatch<React.SetStateAction<VidyaSetuState>>;
  refreshFromServer: (roleOverride?: AppRole) => Promise<boolean>;
  switchRole: (role: AppRole) => Promise<void>;
  syncNow: () => Promise<{ syncedCount: number; skippedCount: number; reachable: boolean }>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function VidyaSetuProvider({
  children,
  initialLessons,
}: {
  children: React.ReactNode;
  initialLessons: Lesson[];
}) {
  const [state, setState] = useState<VidyaSetuState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<VidyaSetuState>;
        return {
          ...defaults,
          ...parsed,
          saved: parsed.saved || defaults.saved,
          savedBooks: Array.isArray(parsed.savedBooks) ? parsed.savedBooks : defaults.savedBooks,
          scores: { ...defaults.scores, ...parsed.scores },
          readerProgress: { ...defaults.readerProgress, ...parsed.readerProgress },
          lessonViews: { ...defaults.lessonViews, ...parsed.lessonViews },
          languageViews: { ...defaults.languageViews, ...parsed.languageViews },
          activityCompletions: { ...defaults.activityCompletions, ...parsed.activityCompletions },
          lessons: parsed.lessons?.length ? parsed.lessons : initialLessons,
          uploads: parsed.uploads || defaults.uploads,
          teacherPicks: parsed.teacherPicks || defaults.teacherPicks,
          verifiedTeachers: parsed.verifiedTeachers || defaults.verifiedTeachers,
          questions: parsed.questions || defaults.questions,
          libraryBooks: parsed.libraryBooks || defaults.libraryBooks,
          officerOverview: parsed.officerOverview ?? null,
        };
      }
    } catch {
      /* Start with seeded demo data when stored data is unreadable. */
    }
    return { ...defaults, lessons: initialLessons };
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error('Unable to persist VidyaSetu data locally.', error);
    }
  }, [state]);

  const refreshFromServer = useCallback(
    async (roleOverride?: AppRole): Promise<boolean> => {
      const activeRole = roleOverride ?? state.role;
      try {
        try {
          await apiClient.me();
        } catch {
          await apiClient.demoSwitch(activeRole);
        }

        const [lessonsRes, libraryRes, vaultRes, qaRes, progressRes] = await Promise.allSettled([
          apiClient.getLessons(),
          apiClient.getLibrary(),
          apiClient.getVault(),
          apiClient.getQa(),
          apiClient.getProgress(),
        ]);

        let adminUploads: PendingUpload[] | null = null;
        let officerOverview: OfficerOverview | null = null;

        if (activeRole === 'school_admin' || activeRole === 'education_officer') {
          const [uploadsRes, overviewRes] = await Promise.allSettled([
            apiClient.getAdminUploads(),
            apiClient.getOfficerOverview(),
          ]);
          if (uploadsRes.status === 'fulfilled') {
            adminUploads = uploadsRes.value.uploads.map(mapServerUpload);
          }
          if (overviewRes.status === 'fulfilled') {
            officerOverview = overviewRes.value;
          }
        }

        setState((prev) => {
          const next = { ...prev };
          if (lessonsRes.status === 'fulfilled' && lessonsRes.value.lessons.length > 0) {
            const serverLessons = lessonsRes.value.lessons.map(mapServerLesson);
            const serverIds = new Set(serverLessons.map((l) => l.id));
            // Keep generated supplemental lessons beyond the core server lessons so subject counts stay rich
            const extraLocal = prev.lessons.filter((l) => l.id >= 100 && !serverIds.has(l.id));
            next.lessons = [...serverLessons, ...extraLocal];
            next.teacherPicks = serverLessons.filter((l) => l.teacherPick).map((l) => l.id);
          }
          if (libraryRes.status === 'fulfilled') {
            next.libraryBooks = libraryRes.value.books;
          }
          if (vaultRes.status === 'fulfilled') {
            const lessonIds = vaultRes.value.items
              .filter((i) => i.itemType === 'lesson')
              .map((i) => Number(i.itemId))
              .filter((n) => Number.isFinite(n));
            if (lessonIds.length > 0 || prev.saved.length === 0) {
              next.saved = lessonIds;
            }
          }
          if (qaRes.status === 'fulfilled') {
            const queuedLocal = prev.questions.filter((q) => q.status === 'queued');
            next.questions = [...queuedLocal, ...qaRes.value.questions.map(mapServerQuestion)];
          }
          if (progressRes.status === 'fulfilled') {
            next.stars = progressRes.value.stars;
            next.streak = progressRes.value.streakDays;
          }
          if (adminUploads !== null) {
            const queuedLocal = prev.uploads.filter(
              (u) => u.status === 'queued_offline' || u.status === 'approval_queued' || u.status === 'rejection_queued',
            );
            next.uploads = [...queuedLocal, ...adminUploads];
          }
          if (officerOverview !== null) {
            next.officerOverview = officerOverview;
          }
          return next;
        });

        return true;
      } catch {
        return false;
      }
    },
    [state.role],
  );

  const switchRole = useCallback(
    async (role: AppRole) => {
      setState((prev) => ({ ...prev, role }));
      if (!state.isOffline) {
        try {
          await apiClient.demoSwitch(role);
          await refreshFromServer(role);
        } catch {
          // Offline fallback: local role switch still works seamlessly
        }
      }
    },
    [state.isOffline, refreshFromServer],
  );

  const syncNow = useCallback(async () => {
    try {
      try {
        await apiClient.me();
      } catch {
        await apiClient.demoSwitch(state.role);
      }
      const { syncedCount, skippedCount } = await apiClient.syncOutbox();
      await refreshFromServer(state.role);
      return { syncedCount, skippedCount, reachable: true };
    } catch {
      return { syncedCount: 0, skippedCount: 0, reachable: false };
    }
  }, [state.role, refreshFromServer]);

  // Initial hydration on startup when synced
  useEffect(() => {
    if (!state.isOffline) {
      void refreshFromServer(state.role);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <StoreContext.Provider value={{ state, setState, refreshFromServer, switchRole, syncNow }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useVidyaSetu() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useVidyaSetu must be used inside VidyaSetuProvider');
  return value;
}

export function resetVidyaSetuState(initialLessons: Lesson[]) {
  clearOutbox();
  const initial: VidyaSetuState = { ...defaults, lessons: initialLessons };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  } catch (error) {
    console.error('Unable to reset VidyaSetu data locally.', error);
  }
  return initial;
}
