import http from 'http';
import https from 'https';
import { Router } from 'express';
import { z } from 'zod';
import type { DatabaseAdapter } from '../db/database.js';
import type { LessonRow } from '../utils/lessonFormat.js';
import { fetchReadableBook, isAllowedEducationalUrl } from '../services/bookReaderService.js';

const NIC_LEGACY_TLS_HOSTS = new Set([
  'ncert.nic.in',
  'epathshala.ncert.gov.in',
  'textbooks.karnataka.gov.in',
]);

function openPdfStream(rawUrl: string, redirectsLeft = 4): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const parsed = new URL(rawUrl);
    const isHttps = parsed.protocol === 'https:';
    const mod = isHttps ? https : http;
    const allowIncompleteChain = NIC_LEGACY_TLS_HOSTS.has(parsed.hostname.toLowerCase());

    const req = mod.get(
      rawUrl,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Accept: 'application/pdf,*/*',
        },
        ...(isHttps && allowIncompleteChain ? { rejectUnauthorized: false } : {}),
      },
      (upstream) => {
        const status = upstream.statusCode || 500;
        const location = upstream.headers.location;
        if (status >= 300 && status < 400 && location && redirectsLeft > 0) {
          upstream.resume();
          const nextUrl = new URL(location, rawUrl).toString();
          if (!isAllowedEducationalUrl(nextUrl)) {
            reject(new Error('Disallowed redirect destination'));
            return;
          }
          openPdfStream(nextUrl, redirectsLeft - 1).then(resolve, reject);
          return;
        }
        resolve(upstream);
      },
    );
    req.setTimeout(30_000, () => {
      req.destroy(new Error('Upstream PDF request timed out'));
    });
    req.on('error', reject);
  });
}

export interface LibrarySearchItem {
  id: string;
  title: string;
  author: string;
  source: 'OpenLibrary' | 'Gutendex' | 'StoryWeaver' | 'NCERT' | 'KTBS' | 'VidyaSetu';
  grade: number | null;
  subject: string;
  language: string;
  category: string;
  readUrl: string;
  coverUrl: string | null;
  description: string;
  sizeKb: number;
}

export type ExternalFetcher = (url: string, init?: RequestInit) => Promise<{
  ok: boolean;
  headers?: { get: (name: string) => string | null };
  text?: () => Promise<string>;
  json: () => Promise<unknown>;
}>;

const listSchema = z.object({
  grade: z.coerce.number().int().min(1).max(5).optional(),
  category: z.string().trim().optional(),
  language: z.string().trim().optional(),
  search: z.string().trim().optional(),
});

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface LibraryBookRow {
  id: number;
  title: string;
  author: string;
  source: LibrarySearchItem['source'];
  grade: number | null;
  subject: string;
  language: string;
  category: string;
  read_url: string;
  cover_url: string | null;
  description: string;
  size_kb: number;
  created_at: string;
}

export function createLibraryRouter(
  db: DatabaseAdapter,
  fetcher: ExternalFetcher = (url) => fetch(url),
): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const parsed = listSchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid library query' });
      return;
    }

    const { grade, category, language, search } = parsed.data;
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (grade !== undefined) {
      conditions.push('grade = ?');
      params.push(grade);
    }
    if (category && category !== 'All' && category !== 'all' && category !== 'Offline-Ready') {
      conditions.push('category = ?');
      params.push(category);
    }
    if (language && language !== 'All' && language !== 'all') {
      conditions.push('language = ?');
      params.push(language);
    }
    if (search) {
      conditions.push('(title LIKE ? OR author LIKE ? OR description LIKE ? OR subject LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(`SELECT * FROM library_books ${whereClause} ORDER BY id ASC`)
      .all<LibraryBookRow>(...params);

    const portalBooks: LibrarySearchItem[] =
      category === 'Offline-Ready'
        ? []
        : rows.map((b) => ({
            id: `book-${b.id}`,
            title: b.title,
            author: b.author,
            source: b.source,
            grade: b.grade,
            subject: b.subject,
            language: b.language,
            category: b.category,
            readUrl: b.read_url,
            coverUrl: b.cover_url,
            description: b.description,
            sizeKb: b.size_kb,
          }));

    // Include published VidyaSetu offline lessons when category allows
    let localBooks: LibrarySearchItem[] = [];
    if (!category || category === 'All' || category === 'all' || category === 'Offline-Ready') {
      const lessonConds = ["status = 'published'"];
      const lessonParams: unknown[] = [];
      if (grade !== undefined) {
        lessonConds.push('grade = ?');
        lessonParams.push(grade);
      }
      if (language && language !== 'All' && language !== 'all') {
        lessonConds.push('language = ?');
        lessonParams.push(language);
      }
      if (search) {
        lessonConds.push('(title LIKE ? OR subtitle LIKE ? OR subject LIKE ?)');
        const term = `%${search}%`;
        lessonParams.push(term, term, term);
      }
      const lessonRows = db
        .prepare(`SELECT * FROM lessons WHERE ${lessonConds.join(' AND ')} ORDER BY id ASC`)
        .all<LessonRow>(...lessonParams);

      localBooks = lessonRows.map((l) => ({
        id: `lesson-${l.id}`,
        title: l.title,
        author: l.author_name,
        source: 'VidyaSetu',
        grade: l.grade,
        subject: l.subject,
        language: l.language,
        category: 'Offline-Ready',
        readUrl: `/l/${l.slug}`,
        coverUrl: null,
        description: l.subtitle,
        sizeKb: l.size_kb,
      }));
    }

    res.json({ books: [...portalBooks, ...localBooks] });
  });

  router.get('/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const queryKey = (q || 'children').toLowerCase();

    const cached = db
      .prepare('SELECT results_json, cached_at FROM library_search_cache WHERE query_key = ?')
      .get<{ results_json: string; cached_at: string }>(queryKey);

    if (cached) {
      const age = Date.now() - new Date(cached.cached_at).getTime();
      if (age < CACHE_TTL_MS) {
        res.json({ query: q || 'children', cached: true, results: JSON.parse(cached.results_json) });
        return;
      }
    }

    const gutendexUrl = q
      ? `https://gutendex.com/books/?search=${encodeURIComponent(q)}`
      : 'https://gutendex.com/books/?topic=children';
    const openLibraryUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(q || 'children stories')}&limit=10&fields=key,title,author_name,first_publish_year,cover_i,ia,language,has_fulltext`;

    const results: LibrarySearchItem[] = [];
    let externalSucceeded = false;

    const [gutenSettled, olSettled] = await Promise.allSettled([fetcher(gutendexUrl), fetcher(openLibraryUrl)]);

    if (gutenSettled.status === 'fulfilled' && gutenSettled.value.ok) {
      try {
        const data = (await gutenSettled.value.json()) as {
          results?: Array<{
            id: number;
            title: string;
            authors?: Array<{ name: string }>;
            languages?: string[];
            formats?: Record<string, string>;
          }>;
        };
        externalSucceeded = true;
        for (const item of (data.results || []).slice(0, 8)) {
          const formats = item.formats || {};
          const readUrl =
            formats['text/html'] ||
            formats['text/html; charset=utf-8'] ||
            formats['text/plain; charset=utf-8'] ||
            `https://www.gutenberg.org/ebooks/${item.id}`;
          results.push({
            id: `gutenberg-${item.id}`,
            title: item.title,
            author: item.authors?.[0]?.name || 'Project Gutenberg',
            source: 'Gutendex',
            grade: null,
            subject: 'Storybooks',
            language: item.languages?.[0] || 'en',
            category: 'Web Books',
            readUrl,
            coverUrl: formats['image/jpeg'] || null,
            description: 'Free public-domain book from Project Gutenberg.',
            sizeKb: 0,
          });
        }
      } catch {
        // Ignore parse failures
      }
    }

    if (olSettled.status === 'fulfilled' && olSettled.value.ok) {
      try {
        const data = (await olSettled.value.json()) as {
          docs?: Array<{
            key: string;
            title: string;
            author_name?: string[];
            cover_i?: number;
            ia?: string[];
            language?: string[];
            first_publish_year?: number;
          }>;
        };
        externalSucceeded = true;
        for (const doc of (data.docs || []).slice(0, 8)) {
          const readUrl = doc.ia?.[0]
            ? `https://archive.org/details/${doc.ia[0]}`
            : `https://openlibrary.org${doc.key}`;
          results.push({
            id: `openlibrary-${doc.key.replace(/[^a-zA-Z0-9]/g, '')}`,
            title: doc.title,
            author: doc.author_name?.[0] || 'Open Library',
            source: 'OpenLibrary',
            grade: null,
            subject: 'Storybooks',
            language: doc.language?.[0] || 'en',
            category: 'Web Books',
            readUrl,
            coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg` : null,
            description: doc.first_publish_year
              ? `Open Library catalog entry (${doc.first_publish_year}).`
              : 'Open Library catalog entry.',
            sizeKb: 0,
          });
        }
      } catch {
        // Ignore parse failures
      }
    }

    if (externalSucceeded && results.length > 0) {
      db.prepare(
        'INSERT OR REPLACE INTO library_search_cache (query_key, results_json, cached_at) VALUES (?, ?, ?)',
      ).run(queryKey, JSON.stringify(results), new Date().toISOString());
      res.json({ query: q || 'children', cached: false, results });
      return;
    }

    // Fallback to stale cache or local library_books when offline/unreachable
    if (cached) {
      res.json({ query: q || 'children', cached: true, offlineFallback: true, results: JSON.parse(cached.results_json) });
      return;
    }

    const fallbackRows = db
      .prepare(
        'SELECT * FROM library_books WHERE title LIKE ? OR description LIKE ? OR subject LIKE ? LIMIT 10',
      )
      .all<LibraryBookRow>(`%${q}%`, `%${q}%`, `%${q}%`);

    res.json({
      query: q || 'children',
      cached: false,
      offlineFallback: true,
      results: fallbackRows.map((b) => ({
        id: `book-${b.id}`,
        title: b.title,
        author: b.author,
        source: b.source,
        grade: b.grade,
        subject: b.subject,
        language: b.language,
        category: b.category,
        readUrl: b.read_url,
        coverUrl: b.cover_url,
        description: b.description,
        sizeKb: b.size_kb,
      })),
    });
  });

  // In-app web book fetcher & document paginator
  router.get('/read', async (req, res) => {
    const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const title = typeof req.query.title === 'string' ? req.query.title.trim() : 'Digital Book';
    const author = typeof req.query.author === 'string' ? req.query.author.trim() : 'Open Access';
    const source = typeof req.query.source === 'string' ? req.query.source.trim() : 'Web';

    if (!url || !isAllowedEducationalUrl(url)) {
      res.status(400).json({ error: 'Only verified open-access educational URLs can be previewed.' });
      return;
    }

    const doc = await fetchReadableBook(db, { url, title, author, source }, fetcher);
    res.json(doc);
  });

  // Inline PDF proxy so external educational PDFs stream and render directly inside VidyaSetu
  router.get('/proxy-pdf', async (req, res) => {
    const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!url || !isAllowedEducationalUrl(url)) {
      res.status(400).json({ error: 'Invalid or disallowed PDF URL' });
      return;
    }

    try {
      const upstream = await openPdfStream(url);
      const status = upstream.statusCode || 500;
      if (status < 200 || status >= 300) {
        upstream.resume();
        res.status(502).json({ error: `Upstream PDF returned HTTP ${status}` });
        return;
      }
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline');
      if (upstream.headers['content-length']) {
        res.setHeader('Content-Length', upstream.headers['content-length']);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      upstream.pipe(res);
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to load PDF from source' });
    }
  });

  return router;
}
