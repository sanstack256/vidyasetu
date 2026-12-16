import type { AppLanguage, ClassroomQuestion } from '../store/VidyaSetuContext.tsx';
import { getDemoSessionKey } from './aiClient.ts';

export type ExecutionTier = 'cache' | 'on_device' | 'cloud_gemini' | 'local_fallback';

export interface SmartAiResult<T> {
  data: T;
  tier: ExecutionTier;
  modelUsed?: string;
}

export interface RoutedIntent {
  action: 'filter_library' | 'open_item' | 'start_quiz' | 'save_to_vault' | 'ask_qa' | 'answer_directly';
  filters?: {
    grade?: number;
    language?: AppLanguage | 'all';
    category?: string;
    maxSizeKb?: number;
    keywords?: string[];
  };
  targetId?: string;
  friendlyReply: string;
}

export interface WordDefinition {
  word: string;
  meaning: string;
  example: string;
}

export interface SimplifiedPassage {
  paragraphs: string[];
  bonusQuestion?: string;
}

export interface ScannedLesson {
  title: string;
  subtitle: string;
  grade: number;
  subject: 'Mathematics' | 'EVS' | 'English' | 'Kannada' | 'Hindi';
  language: AppLanguage;
  paragraphs: string[];
  quizPrompt: string;
  correctAnswer: string;
}

export interface QaCluster {
  topic: string;
  questionIds: number[];
  sharedReply: string;
}

const SMART_CACHE_KEY = 'vidyasetu_smart_ai_v2';
const MAX_ENTRIES = 80;

interface SmartCacheEntry {
  data: unknown;
  savedAt: number;
}

function readSmartCache(): Record<string, SmartCacheEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SMART_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, SmartCacheEntry>) : {};
  } catch {
    return {};
  }
}

function writeSmartCache(key: string, data: unknown): void {
  if (typeof window === 'undefined') return;
  const cache = readSmartCache();
  cache[key] = { data, savedAt: Date.now() };
  let sorted = Object.entries(cache)
    .sort((a, b) => b[1].savedAt - a[1].savedAt)
    .slice(0, MAX_ENTRIES);
  while (sorted.length > 0) {
    try {
      window.localStorage.setItem(SMART_CACHE_KEY, JSON.stringify(Object.fromEntries(sorted)));
      return;
    } catch {
      sorted = sorted.slice(0, Math.max(0, sorted.length - 6));
    }
  }
}

function cacheKeyOf(task: string, lang: AppLanguage, grade: number | undefined, keyInput: string): string {
  return `${task}:${lang}:${grade ?? 0}:${keyInput.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 160)}`;
}

// Tier 2: Safe feature detection for W3C / Chrome Built-in On-Device AI APIs
export function detectOnDeviceAiCapabilities(): {
  translator: boolean;
  summarizer: boolean;
  languageModel: boolean;
} {
  if (typeof window === 'undefined') {
    return { translator: false, summarizer: false, languageModel: false };
  }
  const g = globalThis as unknown as Record<string, unknown>;
  const winAi = (g.ai && typeof g.ai === 'object' ? g.ai : {}) as Record<string, unknown>;
  return {
    translator: Boolean(g.Translator || winAi.translator),
    summarizer: Boolean(g.Summarizer || winAi.summarizer),
    languageModel: Boolean(g.LanguageModel || winAi.languageModel),
  };
}

async function tryOnDeviceSummarize(text: string): Promise<string | null> {
  try {
    const g = globalThis as unknown as {
      Summarizer?: { create?: (opts?: unknown) => Promise<{ summarize: (t: string) => Promise<string> }> };
    };
    if (g.Summarizer?.create) {
      const summarizer = await g.Summarizer.create({ type: 'tldr', length: 'short' });
      const out = await summarizer.summarize(text);
      if (out && out.trim()) return out.trim();
    }
  } catch {
    // Gracefully fall through to Cloud Gemini or Local Fallback
  }
  return null;
}

// Tier 3: Cloud Gemini call via /api/ai
async function callCloudAi<T>(payload: {
  task: string;
  prompt: string;
  context?: string;
  lang: AppLanguage;
  grade?: number;
  expectJson?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{ data: T; modelUsed?: string }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const demoKey = getDemoSessionKey();
  if (demoKey) headers['X-Demo-Gemini-Key'] = demoKey;

  const res = await fetch('/api/ai', {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Cloud AI unavailable (${res.status})`);
  }
  const body = (await res.json()) as { data: T; modelUsed?: string };
  return { data: body.data, modelUsed: body.modelUsed };
}

// Tier 4: Deterministic Offline Intelligence helpers
function localParseIntent(query: string, lang: AppLanguage): RoutedIntent {
  const q = query.toLowerCase();
  const gradeMatch = q.match(/(?:class|grade|ತರಗತಿ|कक्षा)\s*([1-5])/i);
  const grade = gradeMatch ? Number(gradeMatch[1]) : undefined;
  const sizeMatch = q.match(/(?:under|<|below)\s*(\d+)\s*kb/i);
  const maxSizeKb = sizeMatch ? Number(sizeMatch[1]) : undefined;
  const detectedLang: AppLanguage | undefined =
    /kannada|ಕನ್ನಡ/i.test(q) ? 'kn' : /hindi|हिन्दी|हिंदी/i.test(q) ? 'hi' : /english|ಇಂಗ್ಲಿಷ್|अंग्रेज़ी/i.test(q) ? 'en' : undefined;
  const category =
    /story|stories|tale|fable|ಕಥೆ|कहानी/i.test(q)
      ? 'Storybooks'
      : /textbook|ncert|pdf|ಪಠ್ಯ/i.test(q)
        ? 'Textbooks'
        : /offline|vault|saved/i.test(q)
          ? 'Offline-Ready'
          : undefined;

  const stopWords = new Set(['class', 'grade', 'under', 'kb', 'show', 'me', 'find', 'open', 'save', 'offline', 'quiz', 'on', 'for', 'in', 'the', 'a', 'of', 'stories', 'books', 'lesson', 'kannada', 'hindi', 'english']);
  const keywords = q
    .replace(/[^a-z0-9\u0C80-\u0CFF\u0900-\u097F\s]/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stopWords.has(w) && !/^\d+$/.test(w))
    .slice(0, 4);

  if (/save|vault|bookmark|download/i.test(q)) {
    return {
      action: 'save_to_vault',
      filters: { grade, language: detectedLang, maxSizeKb, keywords },
      friendlyReply:
        lang === 'kn'
          ? `ಆಫ್ಲೈನ್ ಕೋಶದಲ್ಲಿ ಉಳಿಸಲು ಹೊಂದುವ ಪಾಠವನ್ನು ಹುಡುಕಲಾಗುತ್ತಿದೆ.`
          : lang === 'hi'
            ? `ऑफ़लाइन वॉल्ट में सहेजने के लिए संबंधित पाठ खोजा जा रहा है।`
            : `Matched and saved the best lesson for "${keywords.join(' ') || query}" to your Offline Vault.`,
    };
  }
  if (/quiz|test|practice|game/i.test(q)) {
    return {
      action: 'start_quiz',
      filters: { grade, language: detectedLang, keywords },
      friendlyReply:
        lang === 'kn'
          ? `ನಿಮ್ಮ ಅಭ್ಯಾಸ ಕ್ವಿಜ್ ಪ್ರಾರಂಭಿಸಲಾಗುತ್ತಿದೆ.`
          : lang === 'hi'
            ? `आपकी अभ्यास क्विज़ शुरू की जा रही है।`
            : `Opening a quick practice quiz${keywords.length ? ` on "${keywords.join(' ')}"` : ''}.`,
    };
  }
  if (/ask|question|doubt|why|how/i.test(q) && q.includes('?')) {
    return {
      action: 'ask_qa',
      filters: { keywords },
      friendlyReply:
        lang === 'kn'
          ? `ನಿಮ್ಮ ಪ್ರಶ್ನೆಯನ್ನು ತರಗತಿ ಪ್ರಶ್ನೋತ್ತರಕ್ಕೆ ಕಳುಹಿಸಲಾಗಿದೆ.`
          : lang === 'hi'
            ? `आपका प्रश्न कक्षा प्रश्नोत्तर में जोड़ा गया है।`
            : `Moved to Classroom Q&A with your question ready to post.`,
    };
  }
  return {
    action: 'filter_library',
    filters: { grade, language: detectedLang, category, maxSizeKb, keywords },
    friendlyReply:
      lang === 'kn'
        ? `ಗ್ರಂಥಾಲಯದಲ್ಲಿ ಹೊಂದುವ ಪುಸ್ತಕಗಳು ಮತ್ತು ಪಾಠಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.`
        : lang === 'hi'
          ? `पुस्तकालय में उपयुक्त पुस्तकें और पाठ दिखाए जा रहे हैं।`
          : `Filtered the library${grade ? ` for Class ${grade}` : ''}${category ? ` · ${category}` : ''}${keywords.length ? ` matching "${keywords.join(' ')}"` : ''}.`,
  };
}

const LOCAL_GLOSSARY: Record<string, WordDefinition> = {
  mango: { word: 'mango', meaning: 'A sweet yellow or orange tropical fruit that grows on trees.', example: 'Asha counted 3 ripe mangoes in her basket.' },
  mangoes: { word: 'mangoes', meaning: 'More than one mango fruit.', example: 'We shared 4 sweet mangoes after school.' },
  roots: { word: 'roots', meaning: 'The underground part of a plant that drinks water from soil.', example: 'Plant roots hold the soil tightly during rain.' },
  sunlight: { word: 'sunlight', meaning: 'Warm bright light that comes from the sun.', example: 'Green leaves use sunlight to make food.' },
  leaves: { word: 'leaves', meaning: 'The flat green parts of a plant that make food.', example: 'Mango tree leaves give cool shade.' },
  clouds: { word: 'clouds', meaning: 'Tiny drops of water floating together high in the sky.', example: 'Dark clouds bring rain to our village fields.' },
  evaporates: { word: 'evaporates', meaning: 'When liquid water warms up and turns into invisible water vapour.', example: 'Wet clothes dry because water evaporates in the sun.' },
  fraction: { word: 'fraction', meaning: 'An equal part of a whole object or number.', example: 'Half of a roti is the fraction 1/2.' },
  quarters: { word: 'quarters', meaning: 'Four equal parts that together make one whole.', example: 'Two quarters of a roti equal one half.' },
  multiply: { word: 'multiply', meaning: 'A fast way to add equal groups together.', example: '3 groups of 2 blocks multiply to 6.' },
};

function localDefineWord(word: string, lang: AppLanguage): WordDefinition {
  const clean = word.toLowerCase().replace(/[^a-z\u0C80-\u0CFF\u0900-\u097F]/gi, '');
  if (LOCAL_GLOSSARY[clean]) return LOCAL_GLOSSARY[clean];
  return {
    word: clean || word,
    meaning:
      lang === 'kn'
        ? `"${word}" ಈ ಪಾಠದ ಪ್ರಮುಖ ಪದವಾಗಿದೆ. ಇದನ್ನು ವಾಕ್ಯದ ಜೊತೆ ಓದಿ ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ.`
        : lang === 'hi'
          ? `"${word}" इस पाठ का एक महत्वपूर्ण शब्द है। पूरे वाक्य के साथ पढ़कर इसका अर्थ समझें।`
          : `"${word}" is an important word in this lesson. Read the sentence around it aloud to hear how it is used.`,
    example:
      lang === 'kn'
        ? `ಉದಾಹರಣೆ: "${word}" ಪದವನ್ನು ಜೋರಾಗಿ ಹೇಳಿ ಅಭ್ಯಾಸ ಮಾಡಿ.`
        : lang === 'hi'
          ? `उदाहरण: "${word}" शब्द को ज़ोर से बोलकर अभ्यास करें।`
          : `Try saying "${word}" aloud and using it in a short sentence with a friend.`,
  };
}

function localSocraticHint(question: string, lang: AppLanguage): string {
  if (lang === 'kn') {
    return `ಚಿಂತಿಸಬೇಡಿ! ಪ್ರಶ್ನೆಯನ್ನು ಮತ್ತೊಮ್ಮೆ ನಿಧಾನವಾಗಿ ಓದಿ: "${question.slice(0, 60)}". ಪಾಠದಲ್ಲಿನ ಮೊದಲ ಉದಾಹರಣೆಯನ್ನು ನೆನಪಿಸಿಕೊಳ್ಳಿ.`;
  }
  if (lang === 'hi') {
    return `चिंता न करें! प्रश्न को धीरे से फिर पढ़ें: "${question.slice(0, 60)}"। पाठ के पहले उदाहरण को याद करें।`;
  }
  return `You're close! Re-read the key clue in "${question.slice(0, 70)}" and try counting or picturing one small example first.`;
}

function localSimplifyPassage(paragraphs: string[], level: 'simpler' | 'challenge', lang: AppLanguage): SimplifiedPassage {
  if (level === 'simpler') {
    const simplified = paragraphs.map((p) =>
      p
        .split(/(?<=[.!?।])\s+/)
        .slice(0, 2)
        .join(' ')
        .trim(),
    );
    return { paragraphs: simplified };
  }
  return {
    paragraphs,
    bonusQuestion:
      lang === 'kn'
        ? 'ಸವಾಲು ಪ್ರಶ್ನೆ: ಈ ಪಾಠದಲ್ಲಿನ ಕಲ್ಪನೆಯನ್ನು ನಿಮ್ಮ ಮನೆ ಅಥವಾ ಶಾಲೆಯಲ್ಲಿ ಹೇಗೆ ಬಳಸಬಹುದು?'
        : lang === 'hi'
          ? 'चुनौती प्रश्न: इस पाठ की बात को आप अपने घर या स्कूल में कैसे उपयोग कर सकते हैं?'
          : 'Challenge Question: How can you use what you just read in your own home or village today?',
  };
}

function localClusterQuestions(questions: ClassroomQuestion[], lang: AppLanguage): QaCluster[] {
  const buckets = new Map<string, ClassroomQuestion[]>();
  const topicRules: Array<[string, RegExp]> = [
    ['Mathematics & Tables', /table|count|add|subtract|math|number|fraction|multiply|ಗಣಿತ|गणित/i],
    ['Plants & Nature (EVS)', /plant|sunlight|water|rain|tree|animal|leaf|root|ಸಸ್ಯ|ನೀರು|पौधे|पानी/i],
    ['Reading & Languages', /word|letter|vowel|story|read|kannada|hindi|english|ಪದ|शब्द/i],
  ];

  for (const q of questions) {
    let topic = 'General Classroom Doubts';
    for (const [label, regex] of topicRules) {
      if (regex.test(q.text)) {
        topic = label;
        break;
      }
    }
    const list = buckets.get(topic) || [];
    list.push(q);
    buckets.set(topic, list);
  }

  return Array.from(buckets.entries()).map(([topic, items]) => ({
    topic,
    questionIds: items.map((i) => i.id),
    sharedReply:
      lang === 'kn'
        ? `${topic} ಕುರಿತು ಒಳ್ಳೆಯ ಪ್ರಶ್ನೆ! ನಾಳೆ ತರಗತಿಯಲ್ಲಿ ಇದನ್ನು ಚಿತ್ರಗಳ ಸಹಾಯದಿಂದ ಒಟ್ಟಿಗೆ ಅಭ್ಯಾಸ ಮಾಡೋಣ.`
        : lang === 'hi'
          ? `${topic} के बारे में बहुत अच्छा प्रश्न! कल कक्षा में हम इसे चित्रों के साथ मिलकर समझेंगे।`
          : `Great question on ${topic}! Let's practice this together step-by-step with everyday examples in class.`,
  }));
}

// Client-side Canvas downscaling (<250 KB JPEG, max width 1024px, quality 0.75)
export async function downscaleImageForScan(file: File): Promise<{ base64: string; mimeType: string; sizeKb: number }> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image'));
      el.src = bitmapUrl;
    });

    const maxW = 1024;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
    const base64 = dataUrl.split(',')[1] || '';
    const sizeKb = Math.max(1, Math.ceil((base64.length * 3) / 4 / 1024));
    return { base64, mimeType: 'image/jpeg', sizeKb };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export const smartAiRouter = {
  detectOnDeviceAiCapabilities,

  async routeIntent(params: { query: string; lang: AppLanguage; isOffline: boolean; catalogHint?: string }): Promise<SmartAiResult<RoutedIntent>> {
    const key = cacheKeyOf('route_intent', params.lang, undefined, params.query);
    const cached = readSmartCache()[key];
    if (cached) return { data: cached.data as RoutedIntent, tier: 'cache' };

    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await callCloudAi<RoutedIntent>({
          task: 'route_intent',
          prompt: params.query,
          context: params.catalogHint,
          lang: params.lang,
          expectJson: true,
        });
        writeSmartCache(key, res.data);
        return { data: res.data, tier: 'cloud_gemini', modelUsed: res.modelUsed };
      } catch {
        // Fall through to Tier 4 local deterministic intent parser
      }
    }

    return { data: localParseIntent(params.query, params.lang), tier: 'local_fallback' };
  },

  async defineWord(params: { word: string; context: string; grade: number; lang: AppLanguage; isOffline: boolean }): Promise<SmartAiResult<WordDefinition>> {
    const key = cacheKeyOf('define_word', params.lang, params.grade, params.word);
    const cached = readSmartCache()[key];
    if (cached) return { data: cached.data as WordDefinition, tier: 'cache' };

    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await callCloudAi<WordDefinition>({
          task: 'define_word',
          prompt: params.word,
          context: params.context,
          grade: params.grade,
          lang: params.lang,
          expectJson: true,
        });
        writeSmartCache(key, res.data);
        return { data: res.data, tier: 'cloud_gemini', modelUsed: res.modelUsed };
      } catch {
        // Fall through to local glossary
      }
    }

    return { data: localDefineWord(params.word, params.lang), tier: 'local_fallback' };
  },

  async getSocraticHint(params: { question: string; context?: string; grade: number; lang: AppLanguage; isOffline: boolean }): Promise<SmartAiResult<string>> {
    const key = cacheKeyOf('socratic_hint', params.lang, params.grade, params.question);
    const cached = readSmartCache()[key];
    if (cached) return { data: cached.data as string, tier: 'cache' };

    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await callCloudAi<string>({
          task: 'socratic_hint',
          prompt: params.question,
          context: params.context,
          grade: params.grade,
          lang: params.lang,
          expectJson: false,
        });
        writeSmartCache(key, res.data);
        return { data: res.data, tier: 'cloud_gemini', modelUsed: res.modelUsed };
      } catch {
        // Fall through to local Socratic nudge
      }
    }

    return { data: localSocraticHint(params.question, params.lang), tier: 'local_fallback' };
  },

  async simplifyPassage(params: {
    paragraphs: string[];
    level: 'simpler' | 'challenge';
    grade: number;
    lang: AppLanguage;
    isOffline: boolean;
  }): Promise<SmartAiResult<SimplifiedPassage>> {
    const joined = params.paragraphs.join('\n');
    const key = cacheKeyOf(`simplify_${params.level}`, params.lang, params.grade, joined.slice(0, 140));
    const cached = readSmartCache()[key];
    if (cached) return { data: cached.data as SimplifiedPassage, tier: 'cache' };

    // Tier 2: Try On-Device Browser Summarizer when simplifying
    if (params.level === 'simpler') {
      const onDevice = await tryOnDeviceSummarize(joined);
      if (onDevice) {
        const data: SimplifiedPassage = { paragraphs: onDevice.split(/\n+/).filter(Boolean) };
        writeSmartCache(key, data);
        return { data, tier: 'on_device' };
      }
    }

    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await callCloudAi<SimplifiedPassage>({
          task: 'simplify_passage',
          prompt: params.level,
          context: joined,
          grade: params.grade,
          lang: params.lang,
          expectJson: true,
        });
        writeSmartCache(key, res.data);
        return { data: res.data, tier: 'cloud_gemini', modelUsed: res.modelUsed };
      } catch {
        // Fall through to local simplifier
      }
    }

    return { data: localSimplifyPassage(params.paragraphs, params.level, params.lang), tier: 'local_fallback' };
  },

  async scanToLesson(params: {
    imageBase64: string;
    imageMimeType: string;
    lang: AppLanguage;
    grade: number;
    isOffline: boolean;
  }): Promise<SmartAiResult<ScannedLesson>> {
    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      const res = await callCloudAi<ScannedLesson>({
        task: 'scan_to_lesson',
        prompt: 'Extract lesson from textbook or chalkboard photo.',
        lang: params.lang,
        grade: params.grade,
        expectJson: true,
        imageBase64: params.imageBase64,
        imageMimeType: params.imageMimeType,
      });
      return { data: res.data, tier: 'cloud_gemini', modelUsed: res.modelUsed };
    }
    return {
      data: {
        title: 'Scanned Classroom Page',
        subtitle: 'Offline photo captured — add text below',
        grade: params.grade,
        subject: 'EVS',
        language: params.lang,
        paragraphs: ['Photo attached offline. Switch to Synced Mode with Gemini API Key to auto-extract textbook text.'],
        quizPrompt: 'What is the main topic of this page?',
        correctAnswer: 'Key concept',
      },
      tier: 'local_fallback',
    };
  },

  async clusterQa(params: { questions: ClassroomQuestion[]; lang: AppLanguage; isOffline: boolean }): Promise<SmartAiResult<QaCluster[]>> {
    const unanswered = params.questions.filter((q) => q.status !== 'answered');
    if (unanswered.length === 0) return { data: [], tier: 'local_fallback' };

    const sig = unanswered.map((q) => `${q.id}:${q.text.slice(0, 30)}`).join('|');
    const key = cacheKeyOf('cluster_qa', params.lang, undefined, sig);
    const cached = readSmartCache()[key];
    if (cached) return { data: cached.data as QaCluster[], tier: 'cache' };

    if (!params.isOffline && (typeof navigator === 'undefined' || navigator.onLine)) {
      try {
        const res = await callCloudAi<{ clusters: QaCluster[] }>({
          task: 'cluster_qa',
          prompt: JSON.stringify(unanswered.map((q) => ({ id: q.id, text: q.text }))),
          lang: params.lang,
          expectJson: true,
        });
        const clusters = Array.isArray(res.data?.clusters) ? res.data.clusters : [];
        if (clusters.length > 0) {
          writeSmartCache(key, clusters);
          return { data: clusters, tier: 'cloud_gemini', modelUsed: res.modelUsed };
        }
      } catch {
        // Fall through to deterministic keyword clustering
      }
    }

    return { data: localClusterQuestions(unanswered, params.lang), tier: 'local_fallback' };
  },
};
