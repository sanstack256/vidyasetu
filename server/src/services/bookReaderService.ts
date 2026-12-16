import type { DatabaseAdapter } from '../db/database.js';

export interface BookReaderAttachment {
  label: string;
  url: string;
  isPdf: boolean;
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
  extractedLinks: BookReaderAttachment[];
}

const ALLOWED_DOMAINS = [
  'storyweaver.org.in',
  'ncert.nic.in',
  'epathshala.ncert.gov.in',
  'textbooks.karnataka.gov.in',
  'gutenberg.org',
  'gutendex.com',
  'openlibrary.org',
  'archive.org',
];

export function isAllowedEducationalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function htmlToParagraphs(html: string): string[] {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ');

  const blocks = withoutScripts
    .replace(/<\/(p|div|h1|h2|h3|h4|li|br|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  return decodeEntities(blocks)
    .split(/\n+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 25 && !/^cookie|^skip to|^copyright/i.test(line));
}

function extractLinksFromHtml(html: string, baseUrl: string): BookReaderAttachment[] {
  const found: BookReaderAttachment[] = [];
  const seen = new Set<string>();
  const regex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null && found.length < 12) {
    const href = match[1].trim();
    const label = decodeEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) continue;
    try {
      const resolved = new URL(href, baseUrl).toString();
      if (!isAllowedEducationalUrl(resolved)) continue;
      const isPdf = /\.pdf(\?|$)/i.test(resolved);
      if (!isPdf && (label.length < 4 || label.length > 90)) continue;
      if (!isPdf && !/(chapter|class|book|story|textbook|math|science|english|kannada|hindi|evs|unit)/i.test(`${label} ${resolved}`)) {
        continue;
      }
      if (seen.has(resolved)) continue;
      seen.add(resolved);
      found.push({
        label: label || (isPdf ? 'PDF Chapter' : 'Open Section'),
        url: resolved,
        isPdf,
      });
    } catch {
      // Ignore malformed URLs
    }
  }

  return found.sort((a, b) => Number(b.isPdf) - Number(a.isPdf));
}

function paginateParagraphs(title: string, paragraphs: string[], maxPages = 30): BookReaderDocument['pages'] {
  const pages: BookReaderDocument['pages'] = [];
  let current: string[] = [];
  let currentChars = 0;

  for (const para of paragraphs) {
    if (current.length > 0 && currentChars + para.length > 1050) {
      pages.push({
        pageNumber: pages.length + 1,
        heading: pages.length === 0 ? title : `${title} — Page ${pages.length + 1}`,
        paragraphs: current,
      });
      if (pages.length >= maxPages) break;
      current = [];
      currentChars = 0;
    }
    current.push(para);
    currentChars += para.length;
  }

  if (current.length > 0 && pages.length < maxPages) {
    pages.push({
      pageNumber: pages.length + 1,
      heading: pages.length === 0 ? title : `${title} — Page ${pages.length + 1}`,
      paragraphs: current,
    });
  }

  return pages;
}

function buildPortalReaderFallback(title: string, author: string, source: string, url: string): BookReaderDocument['pages'] {
  return [
    {
      pageNumber: 1,
      heading: title,
      paragraphs: [
        `Publisher / Source: ${author} (${source}).`,
        `This open-access educational resource is hosted at ${new URL(url).hostname}. Some government and storybook portals render dynamically with client-side scripts or require direct chapter selection.`,
        'Tip: Use the search bar in VidyaSetu Digital Library (e.g. "Alice", "Aesop", "Fables", "Nature", "Science") to fetch full multi-page public-domain books from Project Gutenberg and Open Library directly inside this in-app reader, or open any VidyaSetu Offline Lesson for instant offline reading.',
      ],
    },
  ];
}

export type RawFetcher = (url: string, init?: RequestInit) => Promise<{
  ok: boolean;
  headers?: { get: (name: string) => string | null };
  text?: () => Promise<string>;
  json?: () => Promise<unknown>;
}>;

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export async function fetchReadableBook(
  db: DatabaseAdapter,
  params: { url: string; title: string; author: string; source: string },
  rawFetcher: RawFetcher = (url, init) => fetch(url, init),
): Promise<BookReaderDocument> {
  const { url, title, author, source } = params;
  const cacheKey = `read_v3:${url}`;

  const cachedRow = db
    .prepare('SELECT results_json, cached_at FROM library_search_cache WHERE query_key = ?')
    .get<{ results_json: string; cached_at: string }>(cacheKey);

  if (cachedRow) {
    const age = Date.now() - new Date(cachedRow.cached_at).getTime();
    if (age < CACHE_TTL_MS) {
      const parsed = JSON.parse(cachedRow.results_json) as BookReaderDocument;
      return { ...parsed, cached: true };
    }
  }

  // 1. Direct PDF URL -> native inline PDF viewer via our proxy
  if (/\.pdf(\?|$)/i.test(url)) {
    const doc: BookReaderDocument = {
      mode: 'pdf',
      title,
      author,
      source,
      sourceUrl: url,
      fetchedLive: true,
      cached: false,
      pdfProxyUrl: `/api/library/proxy-pdf?url=${encodeURIComponent(url)}`,
      pages: [],
      extractedLinks: [],
    };
    return doc;
  }

  // 1b. StoryWeaver official public JSON API (avoids SPA shell HTML)
  if (/storyweaver\.org\.in/i.test(url)) {
    try {
      const parsedUrl = new URL(url);
      const langParam = parsedUrl.searchParams.get('language');
      const levelParam = parsedUrl.searchParams.get('level');
      const catParam = parsedUrl.searchParams.get('category');
      const apiParams = new URLSearchParams({ per_page: '8' });
      if (langParam) apiParams.append('languages[]', langParam);
      if (levelParam) apiParams.append('levels[]', levelParam);
      if (catParam) apiParams.append('categories[]', catParam);

      const apiUrl = `https://storyweaver.org.in/api/v1/books-search?${apiParams.toString()}`;
      const res = await rawFetcher(apiUrl, {
        headers: { 'User-Agent': 'VidyaSetu-Digital-Library/1.0', Accept: 'application/json' },
      });
      if (res.ok && res.json) {
        const json = (await res.json()) as {
          ok?: boolean;
          data?: Array<{
            id: number;
            slug?: string;
            title: string;
            language?: string;
            level?: string;
            description?: string;
            authors?: Array<{ name: string }>;
            coverImage?: { sizes?: Array<{ url: string }> };
          }>;
        };
        const items = json.data || [];
        if (items.length > 0) {
          const storyCards: BookReaderStoryCard[] = items.map((item) => {
            const slug = item.slug || String(item.id);
            return {
              id: String(item.id),
              slug,
              title: item.title,
              author: item.authors?.map((a) => a.name).join(', ') || 'Pratham Books – StoryWeaver',
              language: item.language || langParam || 'English',
              level: item.level ? `Level ${item.level}` : 'Primary',
              synopsis: item.description || 'Open-licensed CC-BY illustrated storybook from Pratham Books StoryWeaver.',
              coverUrl: item.coverImage?.sizes?.[0]?.url || null,
              storyUrl: `https://storyweaver.org.in/en/stories/${slug}`,
            };
          });

          const doc: BookReaderDocument = {
            mode: 'stories',
            title,
            author,
            source,
            sourceUrl: url,
            fetchedLive: true,
            cached: false,
            pages: [],
            storyCards,
            extractedLinks: [],
          };
          db.prepare('INSERT OR REPLACE INTO library_search_cache (query_key, results_json, cached_at) VALUES (?, ?, ?)').run(
            cacheKey,
            JSON.stringify(doc),
            new Date().toISOString(),
          );
          return doc;
        }
      }
    } catch {
      // Fall through if StoryWeaver API is unreachable
    }
  }

  // 2. Internet Archive item -> official inline embed + metadata
  const archiveMatch = url.match(/archive\.org\/details\/([^/?#]+)/i);
  if (archiveMatch) {
    const iaId = archiveMatch[1];
    const doc: BookReaderDocument = {
      mode: 'embed',
      title,
      author,
      source,
      sourceUrl: url,
      fetchedLive: true,
      cached: false,
      embedUrl: `https://archive.org/embed/${encodeURIComponent(iaId)}`,
      pages: [
        {
          pageNumber: 1,
          heading: title,
          paragraphs: [
            `Reading "${title}" by ${author} via Internet Archive's embedded open book viewer.`,
            'Use the page arrows inside the reader frame above to flip through scanned pages like a PDF.',
          ],
        },
      ],
      extractedLinks: [],
    };
    db.prepare('INSERT OR REPLACE INTO library_search_cache (query_key, results_json, cached_at) VALUES (?, ?, ?)').run(
      cacheKey,
      JSON.stringify(doc),
      new Date().toISOString(),
    );
    return doc;
  }

  // 3. Open Library Work URL -> fetch Open Library JSON API
  const olWorkMatch = url.match(/openlibrary\.org(\/works\/[^/?#]+)/i);
  if (olWorkMatch) {
    try {
      const res = await rawFetcher(`https://openlibrary.org${olWorkMatch[1]}.json`, {
        headers: { 'User-Agent': 'VidyaSetu-Digital-Library/1.0' },
      });
      if (res.ok && res.json) {
        const data = (await res.json()) as {
          title?: string;
          description?: string | { value?: string };
          subjects?: string[];
          first_sentence?: string | { value?: string };
          excerpts?: Array<{ excerpt?: string }>;
        };
        const paras: string[] = [];
        const desc = typeof data.description === 'string' ? data.description : data.description?.value;
        const firstSent = typeof data.first_sentence === 'string' ? data.first_sentence : data.first_sentence?.value;
        if (firstSent) paras.push(firstSent);
        if (desc) paras.push(...desc.split(/\n+/).map((s) => s.trim()).filter(Boolean));
        if (Array.isArray(data.excerpts)) {
          for (const ex of data.excerpts) {
            if (ex.excerpt) paras.push(ex.excerpt);
          }
        }
        if (Array.isArray(data.subjects) && data.subjects.length > 0) {
          paras.push(`Topics covered: ${data.subjects.slice(0, 12).join(', ')}.`);
        }

        const doc: BookReaderDocument = {
          mode: 'pages',
          title: data.title || title,
          author,
          source,
          sourceUrl: url,
          fetchedLive: true,
          cached: false,
          pages: paras.length > 0 ? paginateParagraphs(data.title || title, paras) : buildPortalReaderFallback(title, author, source, url),
          extractedLinks: [],
        };
        db.prepare('INSERT OR REPLACE INTO library_search_cache (query_key, results_json, cached_at) VALUES (?, ?, ?)').run(
          cacheKey,
          JSON.stringify(doc),
          new Date().toISOString(),
        );
        return doc;
      }
    } catch {
      // Fall through to generic fetch
    }
  }

  // 4. Live server-side fetch for Gutenberg HTML/TXT, StoryWeaver, NCERT, KTBS
  try {
    const res = await rawFetcher(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VidyaSetu-Library/1.0)',
        Accept: 'text/html,text/plain,application/pdf,*/*',
      },
    });

    if (res.ok) {
      const contentType = (res.headers?.get('content-type') || '').toLowerCase();
      if (contentType.includes('application/pdf')) {
        return {
          mode: 'pdf',
          title,
          author,
          source,
          sourceUrl: url,
          fetchedLive: true,
          cached: false,
          pdfProxyUrl: `/api/library/proxy-pdf?url=${encodeURIComponent(url)}`,
          pages: [],
          extractedLinks: [],
        };
      }

      const rawText = res.text ? await res.text() : '';
      let paragraphs: string[] = [];
      let extractedLinks: BookReaderAttachment[] = [];

      if (contentType.includes('text/plain') || !rawText.includes('<html')) {
        // Strip Project Gutenberg header/footer markers if present
        let cleaned = rawText;
        const startIdx = cleaned.search(/\*\*\*\s*START OF (THE|THIS) PROJECT GUTENBERG/i);
        if (startIdx !== -1) {
          const lineEnd = cleaned.indexOf('\n', startIdx);
          cleaned = cleaned.slice(lineEnd !== -1 ? lineEnd : startIdx);
        }
        const endIdx = cleaned.search(/\*\*\*\s*END OF (THE|THIS) PROJECT GUTENBERG/i);
        if (endIdx !== -1) {
          cleaned = cleaned.slice(0, endIdx);
        }
        paragraphs = cleaned
          .split(/\r?\n\s*\r?\n/)
          .map((p) => p.replace(/\s+/g, ' ').trim())
          .filter((p) => p.length >= 20);
      } else {
        extractedLinks = extractLinksFromHtml(rawText, url);
        paragraphs = htmlToParagraphs(rawText);
      }

      const pages =
        paragraphs.length > 0
          ? paginateParagraphs(title, paragraphs)
          : buildPortalReaderFallback(title, author, source, url);

      const doc: BookReaderDocument = {
        mode: 'pages',
        title,
        author,
        source,
        sourceUrl: url,
        fetchedLive: paragraphs.length > 0 || extractedLinks.length > 0,
        cached: false,
        pages,
        extractedLinks,
      };

      db.prepare('INSERT OR REPLACE INTO library_search_cache (query_key, results_json, cached_at) VALUES (?, ?, ?)').run(
        cacheKey,
        JSON.stringify(doc),
        new Date().toISOString(),
      );
      return doc;
    }
  } catch {
    // Graceful offline / unreachable fallback
  }

  return {
    mode: 'pages',
    title,
    author,
    source,
    sourceUrl: url,
    fetchedLive: false,
    cached: false,
    pages: buildPortalReaderFallback(title, author, source, url),
    extractedLinks: [],
  };
}
