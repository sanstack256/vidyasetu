import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  Globe,
  Play,
  Printer,
  Search,
  Sparkles,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppLanguage, Lesson } from '../store/VidyaSetuContext.tsx';
import {
  CURATED_PORTAL_BOOKS,
  getBookDomain,
  lessonToLibraryBook,
  type LibraryBook,
  type LibraryCategory,
  type SavedLibraryBookmark,
} from '../data/libraryCatalog.ts';
import { getAllCachedWebBooks, searchLiveLibraryBooks } from '../services/libraryApi.ts';
import { apiClient, type BookReaderDocument, type BookReaderStoryCard } from '../services/apiClient.ts';
import { aiClient, type AiQuizQuestion } from '../services/aiClient.ts';

interface LibraryViewProps {
  lang: AppLanguage;
  isOffline: boolean;
  aiConfigured: boolean;
  lessons: Lesson[];
  savedBooks: SavedLibraryBookmark[];
  onOpenLesson: (lesson: Lesson) => void;
  onToggleBookmark: (book: LibraryBook, note?: string) => void;
  onSpeak: (text: string) => void;
  onAwardStar: (grade?: number) => void;
  onOpenAiSetup: () => void;
  onToast: (msg: string) => void;
}

const uiCopy: Record<
  AppLanguage,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    exploreWeb: string;
    all: string;
    classLabel: string;
    categoryLabel: string;
    languageLabel: string;
    textbooks: string;
    storybooks: string;
    offlineReady: string;
    webBooks: string;
    readOffline: string;
    webAccess: string;
    openOfficial: string;
    readNowOffline: string;
    bookmark: string;
    bookmarked: string;
    listenSummary: string;
    explainSimply: string;
    generateQuiz: string;
    cachedOffline: string;
    aiLibrarian: string;
    aiRequires: string;
    aiSetup: string;
    notePlaceholder: string;
    destinationLabel: string;
    noResults: string;
    cachedNote: string;
    booksFound: string;
  }
> = {
  en: {
    eyebrow: 'OPEN DIGITAL LIBRARY',
    title: 'Digital Library',
    subtitle: 'Verified Indian primary portals, free web books, and offline-ready lessons.',
    searchPlaceholder: 'Search NCERT, StoryWeaver, Open Library, or Gutenberg...',
    exploreWeb: 'Explore Free Web Books',
    all: 'All',
    classLabel: 'Class',
    categoryLabel: 'Category',
    languageLabel: 'Language',
    textbooks: 'Textbooks',
    storybooks: 'Storybooks',
    offlineReady: 'Offline-Ready',
    webBooks: 'Web Books',
    readOffline: 'Read Offline',
    webAccess: 'In-App Preview',
    openOfficial: 'Fetch & Preview Book Here',
    readNowOffline: 'Read Now (Offline)',
    bookmark: 'Bookmark to Offline Vault',
    bookmarked: 'Saved in Offline Vault',
    listenSummary: 'Listen to Summary',
    explainSimply: 'Explain Simply',
    generateQuiz: 'Generate 2-Question Quiz',
    cachedOffline: 'Cached offline',
    aiLibrarian: 'Ask AI Librarian',
    aiRequires: 'Requires Synced Mode + Gemini API Key',
    aiSetup: 'AI Setup',
    notePlaceholder: 'Add a short study note (saved offline)...',
    destinationLabel: 'Verified destination',
    noResults: 'No matching books found. Try clearing filters or searching another topic.',
    cachedNote: 'Showing cached web books (works offline)',
    booksFound: 'books',
  },
  kn: {
    eyebrow: 'ಮುಕ್ತ ಡಿಜಿಟಲ್ ಗ್ರಂಥಾಲಯ',
    title: 'ಗ್ರಂಥಾಲಯ',
    subtitle: 'ಪರಿಶೀಲಿಸಿದ ಭಾರತೀಯ ಪಠ್ಯಪುಸ್ತಕಗಳು, ಉಚಿತ ವೆಬ್ ಪುಸ್ತಕಗಳು ಮತ್ತು ಆಫ್ಲೈನ್ ಪಾಠಗಳು.',
    searchPlaceholder: 'NCERT, StoryWeaver, Open Library ಹುಡುಕಿ...',
    exploreWeb: 'ಉಚಿತ ವೆಬ್ ಪುಸ್ತಕಗಳನ್ನು ಅನ್ವೇಷಿಸಿ',
    all: 'ಎಲ್ಲಾ',
    classLabel: 'ತರಗತಿ',
    categoryLabel: 'ವಿಭಾಗ',
    languageLabel: 'ಭಾಷೆ',
    textbooks: 'ಪಠ್ಯಪುಸ್ತಕಗಳು',
    storybooks: 'ಕಥೆ ಪುಸ್ತಕಗಳು',
    offlineReady: 'ಆಫ್ಲೈನ್ ಸಿದ್ಧ',
    webBooks: 'ವೆಬ್ ಪುಸ್ತಕಗಳು',
    readOffline: 'ಆಫ್ಲೈನ್ ಓದಿ',
    webAccess: 'ಇಲ್ಲೇ ಓದಿ',
    openOfficial: 'ಇಲ್ಲೇ ಪುಸ್ತಕ ಪೂರ್ವವೀಕ್ಷಣೆ ಮಾಡಿ',
    readNowOffline: 'ಈಗ ಓದಿ (ಆಫ್ಲೈನ್)',
    bookmark: 'ಆಫ್ಲೈನ್ ಕೋಶಕ್ಕೆ ಉಳಿಸಿ',
    bookmarked: 'ಆಫ್ಲೈನ್ ಕೋಶದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ',
    listenSummary: 'ಸಾರಾಂಶ ಕೇಳಿ',
    explainSimply: 'ಸರಳವಾಗಿ ವಿವರಿಸಿ',
    generateQuiz: '2-ಪ್ರಶ್ನೆ ಕ್ವಿಜ್ ರಚಿಸಿ',
    cachedOffline: 'ಆಫ್ಲೈನ್ ಸಂಗ್ರಹ',
    aiLibrarian: 'AI ಗ್ರಂಥಪಾಲಕರನ್ನು ಕೇಳಿ',
    aiRequires: 'ಸಿಂಕ್ ಮೋಡ್ + Gemini API ಕೀ ಅಗತ್ಯವಿದೆ',
    aiSetup: 'AI ಸೆಟಪ್',
    notePlaceholder: 'ಚಿಕ್ಕ ಟಿಪ್ಪಣಿ ಬರೆಯಿರಿ (ಆಫ್ಲೈನ್ ಉಳಿಸಲಾಗುತ್ತದೆ)...',
    destinationLabel: 'ಪರಿಶೀಲಿಸಿದ ವೆಬ್‌ಸೈಟ್',
    noResults: 'ಯಾವುದೇ ಪುಸ್ತಕಗಳು ಸಿಗಲಿಲ್ಲ. ಫಿಲ್ಟರ್ ಬದಲಾಯಿಸಿ ಪ್ರಯತ್ನಿಸಿ.',
    cachedNote: 'ಸಂಗ್ರಹಿಸಿದ ವೆಬ್ ಪುಸ್ತಕಗಳನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ (ಆಫ್ಲೈನ್)',
    booksFound: 'ಪುಸ್ತಕಗಳು',
  },
  hi: {
    eyebrow: 'मुक्त डिजिटल पुस्तकालय',
    title: 'पुस्तकालय',
    subtitle: 'सत्यापित भारतीय पोर्टल, मुफ्त वेब पुस्तकें और ऑफ़लाइन पाठ।',
    searchPlaceholder: 'NCERT, StoryWeaver, Open Library खोजें...',
    exploreWeb: 'मुफ्त वेब पुस्तकें खोजें',
    all: 'सभी',
    classLabel: 'कक्षा',
    categoryLabel: 'श्रेणी',
    languageLabel: 'भाषा',
    textbooks: 'पाठ्यपुस्तकें',
    storybooks: 'कहानी पुस्तकें',
    offlineReady: 'ऑफ़लाइन तैयार',
    webBooks: 'वेब पुस्तकें',
    readOffline: 'ऑफ़लाइन पढ़ें',
    webAccess: 'यहीं प्रीव्यू करें',
    openOfficial: 'यहीं पुस्तक पढ़ें और प्रीव्यू करें',
    readNowOffline: 'अभी पढ़ें (ऑफ़लाइन)',
    bookmark: 'ऑफ़लाइन वॉल्ट में सहेजें',
    bookmarked: 'ऑफ़लाइन वॉल्ट में सहेजा गया',
    listenSummary: 'सारांश सुनें',
    explainSimply: 'सरल भाषा में समझाएँ',
    generateQuiz: '2-प्रश्न क्विज़ बनाएँ',
    cachedOffline: 'ऑफ़लाइन सहेजा गया',
    aiLibrarian: 'AI लाइब्रेरियन से पूछें',
    aiRequires: 'सिंक मोड + Gemini API कुंजी आवश्यक है',
    aiSetup: 'AI सेटअप',
    notePlaceholder: 'छोटा नोट लिखें (ऑफ़लाइन सहेजा जाएगा)...',
    destinationLabel: 'सत्यापित वेबसाइट',
    noResults: 'कोई पुस्तक नहीं मिली। फ़िल्टर बदलकर पुनः प्रयास करें।',
    cachedNote: 'कैश की गई वेब पुस्तकें दिखाई जा रही हैं (ऑफ़लाइन)',
    booksFound: 'पुस्तकें',
  },
};

function safeOpenExternal(url: string): void {
  if (/^https?:\/\//i.test(url)) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

function sourceLabel(source: LibraryBook['source']): string {
  switch (source) {
    case 'OpenLibrary':
      return 'Open Library';
    case 'Gutendex':
      return 'Project Gutenberg';
    case 'VidyaSetu':
      return 'VidyaSetu Offline';
    default:
      return source;
  }
}

function localizedTitle(book: LibraryBook, lang: AppLanguage): string {
  return book.titleLocalized?.[lang] || book.title;
}

function localizedDesc(book: LibraryBook, lang: AppLanguage): string {
  return book.descriptionLocalized?.[lang] || book.description;
}

function BookCover({ book, large = false }: { book: LibraryBook; large?: boolean }) {
  const [imgError, setImgError] = useState(false);

  if (book.coverUrl && !imgError) {
    return (
      <img
        src={book.coverUrl}
        alt={book.title}
        className={`library-cover-img ${large ? 'large' : ''}`}
        loading="lazy"
        onError={() => setImgError(true)}
      />
    );
  }

  const toneMap: Record<string, { bg: string; accent: string; glyph: string }> = {
    Mathematics: { bg: '#E6F4EE', accent: '#064E3B', glyph: '123' },
    EVS: { bg: '#ECFDF5', accent: '#047857', glyph: '🌿' },
    English: { bg: '#EFF6FF', accent: '#1D4ED8', glyph: 'Aa' },
    Kannada: { bg: '#FEF3C7', accent: '#92400E', glyph: 'ಕ' },
    Hindi: { bg: '#FFF7ED', accent: '#9A3412', glyph: 'अ' },
    Storybooks: { bg: '#F0FDF4', accent: '#065F46', glyph: '📖' },
  };
  const tone = toneMap[book.subject] || toneMap.Storybooks;

  return (
    <div
      className={`library-cover-svg ${large ? 'large' : ''}`}
      style={{ background: tone.bg, color: tone.accent }}
      aria-hidden="true"
    >
      <span className="cover-glyph">{tone.glyph}</span>
      <small>{sourceLabel(book.source)}</small>
    </div>
  );
}

export default function LibraryView({
  lang,
  isOffline,
  aiConfigured,
  lessons,
  savedBooks,
  onOpenLesson,
  onToggleBookmark,
  onSpeak,
  onAwardStar,
  onOpenAiSetup,
  onToast,
}: LibraryViewProps) {
  const t = uiCopy[lang];
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<number | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<LibraryCategory | 'all'>('all');
  const [langFilter, setLangFilter] = useState<AppLanguage | 'all'>('all');

  const [webBooks, setWebBooks] = useState<LibraryBook[]>(() => getAllCachedWebBooks());
  const [loadingWeb, setLoadingWeb] = useState(false);
  const [webFromCache, setWebFromCache] = useState(false);
  const [webError, setWebError] = useState('');

  const [selectedBook, setSelectedBook] = useState<LibraryBook | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  // In-app PDF / Document Reader state
  const [readerDoc, setReaderDoc] = useState<BookReaderDocument | null>(null);
  const [activeStoryCard, setActiveStoryCard] = useState<BookReaderStoryCard | null>(null);
  const [readerLoading, setReaderLoading] = useState(false);
  const [readerError, setReaderError] = useState('');
  const [readerPageIdx, setReaderPageIdx] = useState(0);
  const [readerZoom, setReaderZoom] = useState(1);

  // AI Librarian state
  const [aiLibLoading, setAiLibLoading] = useState(false);
  const [aiLibResult, setAiLibResult] = useState<{ recommendation: string; keywords: string[]; fromCache: boolean } | null>(null);
  const [aiLibNotice, setAiLibNotice] = useState('');

  // AI Explain & 2-Question Quiz state
  const [aiExplainLoading, setAiExplainLoading] = useState(false);
  const [aiExplainText, setAiExplainText] = useState('');
  const [aiExplainCached, setAiExplainCached] = useState(false);
  const [aiQuizLoading, setAiQuizLoading] = useState(false);
  const [aiQuiz, setAiQuiz] = useState<AiQuizQuestion[]>([]);
  const [aiQuizCached, setAiQuizCached] = useState(false);
  const [aiQuizPicked, setAiQuizPicked] = useState<Record<number, number>>({});
  const [awardedBookIds, setAwardedBookIds] = useState<Record<string, boolean>>({});
  const [aiPreviewNotice, setAiPreviewNotice] = useState('');

  // 400ms debounced live search
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(searchQuery.trim()), 400);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.length < 2) return;
    let cancelled = false;
    setLoadingWeb(true);
    setWebError('');
    searchLiveLibraryBooks(debouncedQuery, isOffline)
      .then((res) => {
        if (cancelled) return;
        if (res.books.length > 0) setWebBooks(res.books);
        setWebFromCache(res.fromCache);
        if (res.error) setWebError(res.error);
      })
      .finally(() => {
        if (!cancelled) setLoadingWeb(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, isOffline]);

  async function handleExploreWebBooks() {
    setLoadingWeb(true);
    setWebError('');
    const res = await searchLiveLibraryBooks(searchQuery.trim() || 'children', isOffline);
    if (res.books.length > 0) {
      setWebBooks(res.books);
      setCategoryFilter('Web Books');
    }
    setWebFromCache(res.fromCache);
    if (res.error) setWebError(res.error);
    setLoadingWeb(false);
  }

  async function handleAiLibrarian() {
    const q = searchQuery.trim() || 'primary school storybooks';
    setAiLibLoading(true);
    setAiLibNotice('');
    try {
      const res = await aiClient.askLibrarian({
        query: q,
        grade: gradeFilter === 'all' ? undefined : gradeFilter,
        lang,
        isOffline,
      });
      setAiLibResult({ recommendation: res.data.recommendation, keywords: res.data.keywords, fromCache: res.fromCache });
      if (res.data.keywords.length > 0) {
        const primaryKw = res.data.keywords[0];
        setSearchQuery(primaryKw);
        if (!isOffline) {
          void searchLiveLibraryBooks(primaryKw, false).then((live) => {
            if (live.books.length > 0) setWebBooks(live.books);
          });
        }
      }
    } catch (err) {
      setAiLibNotice(err instanceof Error ? err.message : t.aiRequires);
    } finally {
      setAiLibLoading(false);
    }
  }

  async function handleAiExplain(book: LibraryBook) {
    setAiExplainLoading(true);
    setAiPreviewNotice('');
    try {
      const title = localizedTitle(book, lang);
      const desc = localizedDesc(book, lang);
      const res = await aiClient.explainTopic({
        topic: title,
        context: desc,
        grade: book.grade || 3,
        lang,
        isOffline,
      });
      setAiExplainText(res.data);
      setAiExplainCached(res.fromCache);
    } catch (err) {
      setAiPreviewNotice(err instanceof Error ? err.message : t.aiRequires);
    } finally {
      setAiExplainLoading(false);
    }
  }

  async function handleAiQuiz(book: LibraryBook) {
    setAiQuizLoading(true);
    setAiPreviewNotice('');
    setAiQuizPicked({});
    try {
      const title = localizedTitle(book, lang);
      const desc = localizedDesc(book, lang);
      const res = await aiClient.generateQuiz({
        title,
        context: desc,
        grade: book.grade || 3,
        lang,
        isOffline,
      });
      setAiQuiz(res.data);
      setAiQuizCached(res.fromCache);
    } catch (err) {
      setAiPreviewNotice(err instanceof Error ? err.message : t.aiRequires);
    } finally {
      setAiQuizLoading(false);
    }
  }

  function handlePickQuizOption(book: LibraryBook, qIdx: number, optIdx: number) {
    const nextPicked = { ...aiQuizPicked, [qIdx]: optIdx };
    setAiQuizPicked(nextPicked);
    if (
      !awardedBookIds[book.id] &&
      aiQuiz.length > 0 &&
      Object.keys(nextPicked).length === aiQuiz.length
    ) {
      setAwardedBookIds((prev) => ({ ...prev, [book.id]: true }));
      onAwardStar(book.grade || 2);
      onToast(lang === 'kn' ? 'ಅದ್ಭುತ! +1 ನಕ್ಷತ್ರ ಗಳಿಸಿದ್ದೀರಿ' : lang === 'hi' ? 'शाबाश! +1 सितारा मिला' : 'Great job! +1 star earned');
    }
  }

  const localLessonBooks = useMemo(() => {
    const approved = lessons.filter((l) => l.status === 'approved');
    // Include core lessons + any teacher-created lessons so the catalog stays focused and fast
    return approved.filter((l) => l.id < 100 || l.teacherCreated).map(lessonToLibraryBook);
  }, [lessons]);

  const allBooks = useMemo(() => {
    const map = new Map<string, LibraryBook>();
    for (const b of [...CURATED_PORTAL_BOOKS, ...localLessonBooks, ...webBooks]) {
      if (!map.has(b.id)) map.set(b.id, b);
    }
    const rank = (b: LibraryBook) =>
      /\.pdf(\?|$)/i.test(b.readUrl) ? 0
        : b.source === 'Gutendex' ? 1
          : b.accessType === 'offline' ? 2
            : b.source === 'StoryWeaver' ? 3 : 4;
    return Array.from(map.values()).sort((a, b) => rank(a) - rank(b));
  }, [localLessonBooks, webBooks]);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allBooks.filter((book) => {
      if (gradeFilter !== 'all' && book.grade !== null && book.grade !== gradeFilter) return false;
      if (categoryFilter !== 'all' && book.category !== categoryFilter) return false;
      if (langFilter !== 'all') {
        const bLang = String(book.language).toLowerCase();
        const matchesLang =
          bLang === langFilter ||
          bLang === 'bilingual' ||
          (langFilter === 'en' && (bLang === 'eng' || bLang === 'en'));
        if (!matchesLang) return false;
      }
      if (q) {
        const haystack = `${localizedTitle(book, lang)} ${book.title} ${book.author} ${localizedDesc(book, lang)} ${book.subject} ${book.source}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [allBooks, gradeFilter, categoryFilter, langFilter, searchQuery, lang]);

  async function loadInAppPreview(book: LibraryBook, overrideUrl?: string, overrideTitle?: string) {
    setReaderLoading(true);
    setReaderError('');
    setReaderPageIdx(0);
    try {
      const doc = await apiClient.readLibraryBook({
        url: overrideUrl || book.readUrl,
        title: overrideTitle || localizedTitle(book, lang),
        author: book.author,
        source: sourceLabel(book.source),
      });
      setReaderDoc(doc);
    } catch (err) {
      setReaderError(err instanceof Error ? err.message : 'Unable to fetch book preview right now.');
    } finally {
      setReaderLoading(false);
    }
  }

  function openBookDrawer(book: LibraryBook) {
    setSelectedBook(book);
    const existing = savedBooks.find((s) => s.book.id === book.id);
    setNoteDraft(existing?.note || '');
    setAiExplainText('');
    setAiExplainCached(false);
    setAiQuiz([]);
    setAiQuizCached(false);
    setAiQuizPicked({});
    setAiPreviewNotice('');
    setReaderDoc(null);
    setActiveStoryCard(null);
    setReaderError('');
    setReaderPageIdx(0);
    if (book.accessType === 'web') {
      void loadInAppPreview(book);
    }
  }

  function handlePrimaryAction(book: LibraryBook) {
    if (book.accessType === 'offline' && book.lessonId !== undefined) {
      const lesson = lessons.find((l) => l.id === book.lessonId);
      if (lesson) {
        setSelectedBook(null);
        onOpenLesson(lesson);
        return;
      }
    }
    void loadInAppPreview(book);
  }

  const isSelectedBookmarked = selectedBook ? savedBooks.some((s) => s.book.id === selectedBook.id) : false;

  return (
    <section className="library-page">
      <div className="section-heading">
        <div>
          <span>{t.eyebrow}</span>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <small>
          {filteredBooks.length} {t.booksFound}
        </small>
      </div>

      <div className="library-search-row">
        <div className="search-box lesson-search">
          <Search size={19} />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
          />
          {searchQuery && (
            <button className="icon-clear-btn" onClick={() => setSearchQuery('')} aria-label="Clear search">
              <X size={16} />
            </button>
          )}
        </div>
        <div className="library-search-actions">
          <button className="secondary-btn" onClick={handleExploreWebBooks} disabled={loadingWeb}>
            <Globe size={16} /> {t.exploreWeb}
          </button>
          <button
            className="secondary-btn ai-btn"
            onClick={handleAiLibrarian}
            disabled={aiLibLoading}
            title={isOffline || !aiConfigured ? t.aiRequires : t.aiLibrarian}
          >
            <Sparkles size={16} /> {aiLibLoading ? '...' : t.aiLibrarian}
          </button>
        </div>
      </div>

      {(aiLibNotice || aiLibResult) && (
        <div className="ai-callout-card">
          {aiLibNotice ? (
            <div className="ai-status-row">
              <span className="ai-badge-muted">✨ {aiLibNotice}</span>
              <button className="secondary-btn" onClick={onOpenAiSetup}>
                {t.aiSetup}
              </button>
            </div>
          ) : (
            aiLibResult && (
              <div>
                <strong>✨ {t.aiLibrarian}</strong>
                <p>{aiLibResult.recommendation}</p>
                {aiLibResult.keywords.length > 0 && (
                  <div className="filter-pills">
                    {aiLibResult.keywords.map((kw) => (
                      <button key={kw} onClick={() => setSearchQuery(kw)}>
                        {kw}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          )}
        </div>
      )}

      {webFromCache && webBooks.length > 0 && (
        <p className="muted library-status-note">
          <WifiOff size={14} /> {t.cachedNote}
        </p>
      )}
      {webError && <p className="muted library-status-note">{webError}</p>}

      <div className="filter-box">
        <strong>{t.classLabel}</strong>
        <div className="filter-pills">
          <button className={gradeFilter === 'all' ? 'active' : ''} onClick={() => setGradeFilter('all')}>
            {t.all}
          </button>
          {[1, 2, 3, 4, 5].map((g) => (
            <button key={g} className={gradeFilter === g ? 'active' : ''} onClick={() => setGradeFilter(g)}>
              {lang === 'kn' ? `ತರಗತಿ ${g}` : lang === 'hi' ? `कक्षा ${g}` : `Class ${g}`}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-box">
        <strong>
          {t.categoryLabel} · {t.languageLabel}
        </strong>
        <div className="filter-pills">
          {(
            [
              ['all', t.all],
              ['Textbooks', t.textbooks],
              ['Storybooks', t.storybooks],
              ['Offline-Ready', t.offlineReady],
              ['Web Books', t.webBooks],
            ] as [LibraryCategory | 'all', string][]
          ).map(([cat, label]) => (
            <button key={cat} className={categoryFilter === cat ? 'active' : ''} onClick={() => setCategoryFilter(cat)}>
              {label}
            </button>
          ))}
          <button className={langFilter === 'all' ? 'active' : ''} onClick={() => setLangFilter('all')}>
            {t.all}
          </button>
          <button className={langFilter === 'en' ? 'active' : ''} onClick={() => setLangFilter('en')}>
            English
          </button>
          <button className={langFilter === 'kn' ? 'active' : ''} onClick={() => setLangFilter('kn')}>
            ಕನ್ನಡ
          </button>
          <button className={langFilter === 'hi' ? 'active' : ''} onClick={() => setLangFilter('hi')}>
            हिन्दी
          </button>
        </div>
      </div>

      {loadingWeb && (
        <div className="library-grid">
          {[1, 2, 3].map((n) => (
            <div className="library-card skeleton-card" key={n}>
              <div className="skeleton-box" />
              <div className="skeleton-line" />
              <div className="skeleton-line short" />
            </div>
          ))}
        </div>
      )}

      <div className="library-grid">
        {filteredBooks.map((book) => {
          const isSaved = savedBooks.some((s) => s.book.id === book.id);
          return (
            <article
              className="library-card"
              key={book.id}
              onClick={() => openBookDrawer(book)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openBookDrawer(book);
                }
              }}
            >
              <BookCover book={book} />
              <div className="library-card-body">
                <div className="library-badges">
                  <span className={`source-badge source-${book.source.toLowerCase()}`}>{sourceLabel(book.source)}</span>
                  <span className={`access-badge ${book.accessType}`}>
                    {book.accessType === 'offline'
                      ? `${t.readOffline}${book.sizeKb ? ` · ${book.sizeKb} KB` : ''}`
                      : t.webAccess}
                  </span>
                  {isSaved && <span className="saved-pill">🔖</span>}
                </div>
                <h3>{localizedTitle(book, lang)}</h3>
                <small className="library-author">
                  {book.author}
                  {book.grade ? ` · Class ${book.grade}` : ''}
                </small>
                <p>{localizedDesc(book, lang)}</p>
              </div>
            </article>
          );
        })}
      </div>

      {!loadingWeb && filteredBooks.length === 0 && (
        <div className="empty-state">
          <BookOpen size={36} />
          <p>{t.noResults}</p>
        </div>
      )}

      {selectedBook && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={localizedTitle(selectedBook, lang)}>
          <div className="modal-card wide library-drawer">
            <div className="modal-header">
              <h2>{localizedTitle(selectedBook, lang)}</h2>
              <button className="icon-btn" onClick={() => setSelectedBook(null)} aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <div className="drawer-hero">
              <BookCover book={selectedBook} large />
              <div className="drawer-meta">
                <div className="library-badges">
                  <span className={`source-badge source-${selectedBook.source.toLowerCase()}`}>
                    {sourceLabel(selectedBook.source)}
                  </span>
                  <span className={`access-badge ${selectedBook.accessType}`}>
                    {selectedBook.accessType === 'offline' ? t.readOffline : t.webAccess}
                  </span>
                  {selectedBook.grade && <span className="source-badge">Class {selectedBook.grade}</span>}
                  <span className="source-badge">{String(selectedBook.language).toUpperCase()}</span>
                </div>
                <p className="drawer-author">
                  <strong>{selectedBook.author}</strong>
                </p>
                <p>{localizedDesc(selectedBook, lang)}</p>
                {selectedBook.accessType === 'web' && (
                  <p className="drawer-domain">
                    <Globe size={14} /> {t.destinationLabel}: <code>{getBookDomain(selectedBook.readUrl)}</code>
                  </p>
                )}

                <div className="drawer-cta-row">
                  <button className="primary-btn" onClick={() => handlePrimaryAction(selectedBook)} disabled={readerLoading}>
                    {selectedBook.accessType === 'offline' ? (
                      <>
                        <Play size={16} fill="currentColor" /> {t.readNowOffline}
                      </>
                    ) : (
                      <>
                        <FileText size={16} /> {readerLoading ? 'Fetching Preview...' : t.openOfficial}
                      </>
                    )}
                  </button>
                  <button
                    className="secondary-btn"
                    onClick={() => onSpeak(`${localizedTitle(selectedBook, lang)}. ${localizedDesc(selectedBook, lang)}`)}
                  >
                    <Volume2 size={16} /> {t.listenSummary}
                  </button>
                </div>
              </div>
            </div>

            {selectedBook.accessType === 'web' && (
              <div className="pdf-viewer-shell">
                <div className="pdf-viewer-toolbar">
                  <div className="pdf-viewer-toolbar-group">
                    <span className="pdf-page-badge">
                      <FileText size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                      {readerDoc?.mode === 'pdf'
                        ? 'PDF Document Preview'
                        : readerDoc?.mode === 'stories'
                          ? `Illustrated Stories (${readerDoc.storyCards?.length || 0})`
                          : readerDoc?.mode === 'embed'
                            ? 'In-App Book Viewer'
                            : readerDoc && readerDoc.pages.length > 0
                              ? `Page ${readerPageIdx + 1} of ${readerDoc.pages.length}`
                              : 'In-App Reader'}
                    </span>
                    {readerDoc && (
                      <span className="access-badge">
                        {readerDoc.cached ? 'Cached on Server' : readerDoc.fetchedLive ? 'Fetched Live' : 'Offline Summary'}
                      </span>
                    )}
                  </div>
                  {readerDoc?.mode === 'pages' && (
                    <div className="pdf-viewer-toolbar-group">
                      <div className="font-controls">
                        <button className={readerZoom === 1 ? 'active' : ''} onClick={() => setReaderZoom(1)}>A</button>
                        <button className={readerZoom === 1.15 ? 'active' : ''} onClick={() => setReaderZoom(1.15)}>A+</button>
                        <button className={readerZoom === 1.3 ? 'active' : ''} onClick={() => setReaderZoom(1.3)}>A++</button>
                      </div>
                      <button
                        className="secondary-btn"
                        onClick={() => {
                          const page = readerDoc.pages[readerPageIdx];
                          if (page) onSpeak(`${page.heading}. ${page.paragraphs.join(' ')}`);
                        }}
                      >
                        <Volume2 size={15} /> Listen
                      </button>
                      <button className="secondary-btn" onClick={() => window.print()}>
                        <Printer size={15} /> Print / PDF
                      </button>
                    </div>
                  )}
                </div>

                {readerLoading && (
                  <div className="pdf-page-sheet">
                    <div className="skeleton-line" />
                    <div className="skeleton-line" style={{ marginTop: 12 }} />
                    <div className="skeleton-line short" style={{ marginTop: 12 }} />
                  </div>
                )}

                {readerError && <p className="muted">{readerError}</p>}

                {!readerLoading && readerDoc?.mode === 'pdf' && readerDoc.pdfProxyUrl && (
                  <iframe
                    className="pdf-embed-frame"
                    src={readerDoc.pdfProxyUrl}
                    title={readerDoc.title}
                  />
                )}

                {!readerLoading && readerDoc?.mode === 'embed' && readerDoc.embedUrl && (
                  <iframe
                    className="pdf-embed-frame"
                    src={readerDoc.embedUrl}
                    title={readerDoc.title}
                    allowFullScreen
                  />
                )}

                {!readerLoading && readerDoc?.mode === 'stories' && readerDoc.storyCards && (
                  activeStoryCard ? (
                    <div className="pdf-page-sheet" style={{ display: 'grid', gap: 12 }}>
                      <div className="ai-status-row">
                        <button className="secondary-btn" onClick={() => setActiveStoryCard(null)}>
                          <ChevronLeft size={15} /> Back to Stories
                        </button>
                        <div className="library-badges">
                          <span className="source-badge">{activeStoryCard.language}</span>
                          <span className="access-badge">{activeStoryCard.level}</span>
                        </div>
                      </div>
                      {activeStoryCard.coverUrl && (
                        <img
                          src={activeStoryCard.coverUrl}
                          alt={activeStoryCard.title}
                          style={{ width: '100%', maxHeight: 240, objectFit: 'contain', borderRadius: 10, background: '#f8fafc' }}
                        />
                      )}
                      <h3 style={{ margin: 0 }}>{activeStoryCard.title}</h3>
                      <small className="library-author">{activeStoryCard.author}</small>
                      <p style={{ margin: 0 }}>{activeStoryCard.synopsis}</p>
                      <div className="drawer-cta-row">
                        <button
                          className="primary-btn"
                          onClick={() => safeOpenExternal(activeStoryCard.storyUrl)}
                        >
                          {lang === 'kn' ? 'StoryWeaver ನಲ್ಲಿ ಪೂರ್ಣ ಕಥೆ ಓದಿ ↗️' : lang === 'hi' ? 'StoryWeaver पर पूरी कहानी पढ़ें ↗️' : 'Read Full Story on StoryWeaver ↗️'}
                        </button>
                        <button
                          className="secondary-btn"
                          onClick={() => onSpeak(`${activeStoryCard.title}. ${activeStoryCard.synopsis}`)}
                        >
                          <Volume2 size={15} /> {lang === 'kn' ? 'ಕೇಳಿ' : lang === 'hi' ? 'सुनें' : 'Listen'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="story-cards-preview-grid">
                      {readerDoc.storyCards.map((story) => (
                        <article
                          className="story-preview-card"
                          key={story.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setActiveStoryCard(story)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveStoryCard(story);
                            }
                          }}
                        >
                          {story.coverUrl && (
                            <img src={story.coverUrl} alt={story.title} className="story-preview-cover" loading="lazy" />
                          )}
                          <div className="story-preview-body">
                            <div className="library-badges">
                              <span className="source-badge">{story.language}</span>
                              <span className="access-badge">{story.level}</span>
                            </div>
                            <h4>{story.title}</h4>
                            <small className="library-author">{story.author}</small>
                            <p>{story.synopsis}</p>
                          </div>
                        </article>
                      ))}
                    </div>
                  )
                )}

                {!readerLoading && readerDoc?.mode === 'pages' && readerDoc.pages[readerPageIdx] && (
                  <>
                    <article className="pdf-page-sheet" style={{ fontSize: `${readerZoom}rem` }}>
                      <h3>{readerDoc.pages[readerPageIdx].heading}</h3>
                      {readerDoc.pages[readerPageIdx].paragraphs.map((para, i) => (
                        <p key={i}>{para}</p>
                      ))}
                    </article>
                    {readerDoc.pages.length > 1 && (
                      <div className="pdf-page-footer">
                        <button
                          className="secondary-btn"
                          disabled={readerPageIdx === 0}
                          onClick={() => setReaderPageIdx((p) => Math.max(0, p - 1))}
                        >
                          <ChevronLeft size={16} /> {lang === 'kn' ? 'ಹಿಂದಿನ ಪುಟ' : lang === 'hi' ? 'पिछला पृष्ठ' : 'Previous Page'}
                        </button>
                        <small className="muted">
                          {lang === 'kn' ? `ಪುಟ ${readerPageIdx + 1} / ${readerDoc.pages.length}` : lang === 'hi' ? `पृष्ठ ${readerPageIdx + 1} / ${readerDoc.pages.length}` : `Page ${readerPageIdx + 1} / ${readerDoc.pages.length}`}
                        </small>
                        <button
                          className="secondary-btn"
                          disabled={readerPageIdx >= readerDoc.pages.length - 1}
                          onClick={() => setReaderPageIdx((p) => Math.min(readerDoc.pages.length - 1, p + 1))}
                        >
                          {lang === 'kn' ? 'ಮುಂದಿನ ಪುಟ' : lang === 'hi' ? 'अगला पृष्ठ' : 'Next Page'} <ChevronRight size={16} />
                        </button>
                      </div>
                    )}
                  </>
                )}

                {!readerLoading && readerDoc && readerDoc.extractedLinks.length > 0 && (
                  <div className="pdf-links-list">
                    <small className="muted">
                      <strong>Available Chapters & PDFs fetched from {getBookDomain(readerDoc.sourceUrl)} (click to preview right here):</strong>
                    </small>
                    <div className="pdf-links-grid">
                      {readerDoc.extractedLinks.map((lnk) => (
                        <button
                          key={lnk.url}
                          className="pdf-link-chip"
                          onClick={() => loadInAppPreview(selectedBook, lnk.url, lnk.label)}
                        >
                          <FileText size={14} /> {lnk.isPdf ? 'PDF: ' : ''}{lnk.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="drawer-bookmark-box">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder={t.notePlaceholder}
              />
              <button
                className={isSelectedBookmarked ? 'approve-btn' : 'secondary-btn'}
                onClick={() => {
                  onToggleBookmark(selectedBook, noteDraft.trim());
                  onToast(isSelectedBookmarked ? 'Removed bookmark from Offline Vault' : 'Saved book to Offline Vault');
                }}
              >
                <Bookmark size={16} /> {isSelectedBookmarked ? t.bookmarked : t.bookmark}
              </button>
            </div>

            <div className="drawer-ai-section">
              <div className="drawer-ai-header">
                <button
                  className="secondary-btn ai-btn"
                  onClick={() => handleAiExplain(selectedBook)}
                  disabled={aiExplainLoading}
                >
                  <Sparkles size={16} /> {aiExplainLoading ? '...' : t.explainSimply}
                </button>
                <button
                  className="secondary-btn ai-btn"
                  onClick={() => handleAiQuiz(selectedBook)}
                  disabled={aiQuizLoading}
                >
                  <Sparkles size={16} /> {aiQuizLoading ? '...' : t.generateQuiz}
                </button>
                {(isOffline || !aiConfigured) && (
                  <button className="ai-badge-muted" onClick={onOpenAiSetup}>
                    ✨ {t.aiRequires}
                  </button>
                )}
              </div>

              {aiPreviewNotice && (
                <div className="ai-status-row">
                  <span className="ai-badge-muted">{aiPreviewNotice}</span>
                  <button className="secondary-btn" onClick={onOpenAiSetup}>
                    {t.aiSetup}
                  </button>
                </div>
              )}

              {aiExplainText && (
                <div className="ai-callout-card">
                  <div className="ai-status-row">
                    <strong>✨ {t.explainSimply}</strong>
                    {aiExplainCached && <span className="source-badge">{t.cachedOffline}</span>}
                  </div>
                  <p>{aiExplainText}</p>
                </div>
              )}

              {aiQuiz.length > 0 && (
                <div className="ai-quiz-box">
                  {aiQuizCached && <span className="source-badge" style={{ justifySelf: 'start' }}>{t.cachedOffline}</span>}
                  {aiQuiz.map((q, idx) => {
                    const picked = aiQuizPicked[idx];
                    return (
                      <div className="ai-quiz-item" key={idx}>
                        <strong>
                          Q{idx + 1}. {q.question}
                        </strong>
                        <div className="filter-pills">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = picked === optIdx;
                            const isCorrect = optIdx === q.correctIndex;
                            const cls =
                              picked === undefined
                                ? ''
                                : isSelected && isCorrect
                                  ? 'active'
                                  : isSelected && !isCorrect
                                    ? 'wrong-pill'
                                    : isCorrect
                                      ? 'active'
                                      : '';
                            return (
                              <button
                                key={optIdx}
                                className={cls}
                                onClick={() => handlePickQuizOption(selectedBook, idx, optIdx)}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {picked !== undefined && q.explanation && (
                          <small className="muted">
                            {picked === q.correctIndex ? '✓ ' : '• '}
                            {q.explanation}
                          </small>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
