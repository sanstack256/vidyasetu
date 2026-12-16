import type { LibraryBook } from '../data/libraryCatalog.ts';
import { apiClient } from './apiClient.ts';

const LIBRARY_CACHE_KEY = 'vidyasetu_library_cache_v1';

interface CachedEntry {
  query: string;
  books: LibraryBook[];
  savedAt: number;
}

type CacheStore = Record<string, CachedEntry>;

function readCache(): CacheStore {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LIBRARY_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CacheStore) : {};
  } catch {
    return {};
  }
}

function writeCache(cache: CacheStore): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep at most 15 most recent queries so localStorage stays lightweight
    const entries = Object.entries(cache)
      .sort((a, b) => b[1].savedAt - a[1].savedAt)
      .slice(0, 15);
    window.localStorage.setItem(LIBRARY_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota issues
  }
}

export function getAllCachedWebBooks(): LibraryBook[] {
  const cache = readCache();
  const seen = new Set<string>();
  const out: LibraryBook[] = [];
  for (const entry of Object.values(cache).sort((a, b) => b.savedAt - a.savedAt)) {
    for (const book of entry.books) {
      if (!seen.has(book.id)) {
        seen.add(book.id);
        out.push(book);
      }
    }
  }
  return out;
}

async function fetchDirectPublicApis(query: string): Promise<LibraryBook[]> {
  const trimmed = query.trim();
  const gutendexUrl = trimmed
    ? `https://gutendex.com/books/?search=${encodeURIComponent(trimmed)}`
    : 'https://gutendex.com/books/?topic=children';
  const openLibraryUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(trimmed || 'children stories')}&limit=12&fields=key,title,author_name,first_publish_year,cover_i,ia,language,has_fulltext`;

  const [gutenRes, olRes] = await Promise.allSettled([fetch(gutendexUrl), fetch(openLibraryUrl)]);
  const books: LibraryBook[] = [];

  if (gutenRes.status === 'fulfilled' && gutenRes.value.ok) {
    try {
      const data = (await gutenRes.value.json()) as {
        results?: Array<{
          id: number;
          title: string;
          authors?: Array<{ name: string }>;
          languages?: string[];
          formats?: Record<string, string>;
        }>;
      };
      for (const item of (data.results || []).slice(0, 8)) {
        const formats = item.formats || {};
        const readUrl =
          formats['text/html'] ||
          formats['text/html; charset=utf-8'] ||
          formats['text/plain; charset=utf-8'] ||
          `https://www.gutenberg.org/ebooks/${item.id}`;
        books.push({
          id: `gutenberg-${item.id}`,
          title: item.title,
          author: item.authors?.[0]?.name || 'Project Gutenberg',
          source: 'Gutendex',
          accessType: 'web',
          grade: null,
          subject: 'Storybooks',
          language: item.languages?.[0] || 'en',
          category: 'Web Books',
          readUrl,
          coverUrl: formats['image/jpeg'] || null,
          description: 'Free public-domain book from Project Gutenberg.',
        });
      }
    } catch {
      // Ignore parse failure
    }
  }

  if (olRes.status === 'fulfilled' && olRes.value.ok) {
    try {
      const data = (await olRes.value.json()) as {
        docs?: Array<{
          key: string;
          title: string;
          author_name?: string[];
          first_publish_year?: number;
          cover_i?: number;
          ia?: string[];
          language?: string[];
        }>;
      };
      for (const doc of (data.docs || []).slice(0, 8)) {
        const readUrl = doc.ia?.[0]
          ? `https://archive.org/details/${doc.ia[0]}`
          : `https://openlibrary.org${doc.key}`;
        books.push({
          id: `openlibrary-${doc.key.replace(/[^a-zA-Z0-9]/g, '')}`,
          title: doc.title,
          author: doc.author_name?.[0] || 'Open Library',
          source: 'OpenLibrary',
          accessType: 'web',
          grade: null,
          subject: 'Storybooks',
          language: doc.language?.[0] || 'en',
          category: 'Web Books',
          readUrl,
          coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
          description: doc.first_publish_year
            ? `Open Library edition (${doc.first_publish_year}).`
            : 'Open Library catalog book.',
        });
      }
    } catch {
      // Ignore parse failure
    }
  }

  return books;
}

export async function searchLiveLibraryBooks(
  query: string,
  isOffline: boolean,
): Promise<{ books: LibraryBook[]; fromCache: boolean; error?: string }> {
  const key = (query.trim() || 'children').toLowerCase();
  const cache = readCache();

  if (isOffline) {
    const cached = cache[key]?.books || getAllCachedWebBooks().filter((b) =>
      !query.trim() ||
      `${b.title} ${b.author} ${b.description}`.toLowerCase().includes(query.trim().toLowerCase()),
    );
    return { books: cached, fromCache: true };
  }

  try {
    // Prefer server-side cached proxy first (avoids CORS and shares 24h school cache)
    const serverRes = await apiClient.searchLibrary(query.trim());
    const mapped: LibraryBook[] = serverRes.results.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      source: b.source,
      accessType: b.source === 'VidyaSetu' ? 'offline' : 'web',
      grade: b.grade,
      subject: (b.subject as LibraryBook['subject']) || 'Storybooks',
      language: b.language,
      category: (b.category as LibraryBook['category']) || 'Web Books',
      readUrl: b.readUrl,
      coverUrl: b.coverUrl,
      description: b.description,
      sizeKb: b.sizeKb,
    }));
    if (mapped.length > 0) {
      cache[key] = { query: key, books: mapped, savedAt: Date.now() };
      writeCache(cache);
      return { books: mapped, fromCache: serverRes.cached };
    }
  } catch {
    // Fall back to direct public API calls when running standalone without Express backend
  }

  try {
    const directBooks = await fetchDirectPublicApis(query);
    if (directBooks.length > 0) {
      cache[key] = { query: key, books: directBooks, savedAt: Date.now() };
      writeCache(cache);
      return { books: directBooks, fromCache: false };
    }
  } catch {
    // Graceful network fallback
  }

  if (cache[key]) {
    return { books: cache[key].books, fromCache: true };
  }

  return {
    books: [],
    fromCache: false,
    error: 'Could not reach external book servers. Curated portals and offline books remain available.',
  };
}
