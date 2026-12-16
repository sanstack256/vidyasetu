import type { AppLanguage, AppSubject, Lesson } from '../store/VidyaSetuContext.tsx';

export type MasteryLevel = 'needs_help' | 'learning' | 'strong';

export interface SkillMasteryRecord {
  subject: AppSubject;
  topic: string;
  attempts: number;
  correctCount: number;
  consecutiveMisses: number;
  lastPracticedAt: string;
  masteryLevel: MasteryLevel;
}

export type MasteryStore = Record<string, SkillMasteryRecord>;

export interface RecommendedLesson {
  lesson: Lesson;
  reason: string;
  masteryLevel: MasteryLevel | 'new';
}

const MASTERY_STORAGE_KEY = 'vidyasetu_mastery_v1';

function computeMasteryLevel(attempts: number, correctCount: number, consecutiveMisses: number): MasteryLevel {
  if (consecutiveMisses >= 2) return 'needs_help';
  if (attempts === 0) return 'learning';
  const ratio = correctCount / attempts;
  if (ratio < 0.55) return 'needs_help';
  if (attempts >= 2 && ratio >= 0.8) return 'strong';
  return 'learning';
}

export function loadMasteryStore(): MasteryStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(MASTERY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MasteryStore) : {};
  } catch {
    return {};
  }
}

export function saveMasteryStore(store: MasteryStore): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MASTERY_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Graceful no-op on full storage
  }
}

export function recordSkillSignal(params: {
  subject: AppSubject;
  topic: string;
  correct: boolean;
}): SkillMasteryRecord {
  const store = loadMasteryStore();
  const key = `${params.subject}:${params.topic.toLowerCase().trim()}`;
  const prev = store[key];

  const attempts = (prev?.attempts || 0) + 1;
  const correctCount = (prev?.correctCount || 0) + (params.correct ? 1 : 0);
  const consecutiveMisses = params.correct ? 0 : (prev?.consecutiveMisses || 0) + 1;

  const updated: SkillMasteryRecord = {
    subject: params.subject,
    topic: params.topic,
    attempts,
    correctCount,
    consecutiveMisses,
    lastPracticedAt: new Date().toISOString(),
    masteryLevel: computeMasteryLevel(attempts, correctCount, consecutiveMisses),
  };

  store[key] = updated;
  saveMasteryStore(store);
  return updated;
}

export function getSubjectMastery(subject: AppSubject, store = loadMasteryStore()): MasteryLevel | 'new' {
  const matching = Object.values(store).filter((r) => r.subject === subject);
  if (matching.length === 0) return 'new';
  if (matching.some((r) => r.masteryLevel === 'needs_help')) return 'needs_help';
  if (matching.every((r) => r.masteryLevel === 'strong')) return 'strong';
  return 'learning';
}

export function getRecommendedNext(params: {
  lessons: Lesson[];
  grade: number;
  lang: AppLanguage;
  scores: Record<number, number>;
}): RecommendedLesson[] {
  const mastery = loadMasteryStore();
  const approved = params.lessons.filter((l) => l.status === 'approved' && l.id < 100);
  const pool = approved.length >= 3 ? approved : params.lessons.filter((l) => l.status === 'approved');

  const scored = pool.map((lesson) => {
    const subjMastery = getSubjectMastery(lesson.subject, mastery);
    let score = 0;
    if (lesson.grade === params.grade) score += 30;
    else if (Math.abs(lesson.grade - params.grade) === 1) score += 15;

    if (lesson.language === params.lang || lesson.language === 'bilingual') score += 20;
    if (subjMastery === 'needs_help') score += 35;
    else if (subjMastery === 'learning') score += 15;
    else if (subjMastery === 'new') score += 10;

    if (!params.scores[lesson.id]) score += 18;
    if (lesson.sizeKb < 100) score += 8;

    const langName = params.lang === 'kn' ? 'ಕನ್ನಡ' : params.lang === 'hi' ? 'हिन्दी' : 'English';
    let reason =
      subjMastery === 'needs_help'
        ? params.lang === 'kn'
          ? `ಹೆಚ್ಚಿನ ಅಭ್ಯಾಸ · ${lesson.sizeKb} KB`
          : params.lang === 'hi'
            ? `अभ्यास आवश्यक · ${lesson.sizeKb} KB`
            : `Needs practice · ${lesson.sizeKb} KB`
        : lesson.language === params.lang
          ? params.lang === 'kn'
            ? `${langName} ದಲ್ಲಿ ಮುಂದಿನ ಪಾಠ · ${lesson.sizeKb} KB`
            : params.lang === 'hi'
              ? `${langName} में अगला पाठ · ${lesson.sizeKb} KB`
              : `Next in ${langName} · ${lesson.sizeKb} KB`
          : params.lang === 'kn'
            ? `ತರಗತಿ ${lesson.grade} · ${lesson.sizeKb} KB`
            : params.lang === 'hi'
              ? `कक्षा ${lesson.grade} · ${lesson.sizeKb} KB`
              : `Class ${lesson.grade} · ${lesson.sizeKb} KB`;

    return { lesson, score, reason, masteryLevel: subjMastery };
  });

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ lesson, reason, masteryLevel }) => ({ lesson, reason, masteryLevel }));
}

export function autoPickOfflinePack(params: {
  lessons: Lesson[];
  savedIds: number[];
  grade: number;
  lang: AppLanguage;
  maxTotalKb?: number;
}): { picked: Lesson[]; totalKb: number } {
  const mastery = loadMasteryStore();
  const unsaved = params.lessons.filter(
    (l) => l.status === 'approved' && !params.savedIds.includes(l.id),
  );

  const ranked = unsaved
    .map((lesson) => {
      const subjMastery = getSubjectMastery(lesson.subject, mastery);
      let priority = 0;
      if (subjMastery === 'needs_help') priority += 40;
      else if (subjMastery === 'learning') priority += 20;
      if (lesson.grade === params.grade) priority += 25;
      if (lesson.language === params.lang || lesson.language === 'bilingual') priority += 15;
      // Strongly prefer smaller KB files for 2G/3G Wi-Fi sync
      priority += Math.max(0, 120 - lesson.sizeKb) * 0.4;
      return { lesson, priority };
    })
    .sort((a, b) => b.priority - a.priority || a.lesson.sizeKb - b.lesson.sizeKb);

  const budget = params.maxTotalKb ?? 250;
  const picked: Lesson[] = [];
  let totalKb = 0;

  // First try fitting up to 3 lessons within the low-bandwidth budget
  for (const item of ranked) {
    if (picked.length >= 3) break;
    if (picked.length === 0 || totalKb + item.lesson.sizeKb <= budget) {
      picked.push(item.lesson);
      totalKb += item.lesson.sizeKb;
    }
  }

  return { picked, totalKb };
}

export function findDuplicateTitle(title: string, existingTitles: string[]): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0C80-\u0CFF\u0900-\u097F]+/g, ' ').trim();
  const target = norm(title);
  if (!target) return null;
  const targetWords = new Set(target.split(' ').filter((w) => w.length > 2));
  for (const existing of existingTitles) {
    const candidate = norm(existing);
    if (!candidate || candidate === target) {
      if (candidate === target) return existing;
      continue;
    }
    const candWords = candidate.split(' ').filter((w) => w.length > 2);
    const overlap = candWords.filter((w) => targetWords.has(w)).length;
    if (targetWords.size >= 2 && overlap / Math.max(targetWords.size, candWords.length) >= 0.7) {
      return existing;
    }
  }
  return null;
}
