import type { SeedLessonContent } from '../db/seed.js';

export interface LessonRow {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  grade: number;
  subject: string;
  language: string;
  size_kb: number;
  content_json: string;
  is_teacher_pick: number;
  status: string;
  author_id: number | null;
  author_name: string;
  file_name: string | null;
  created_at: string;
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch] || ch));
}

export function parseLessonContent(raw: string, fallbackTitle: string, fallbackSubtitle: string): SeedLessonContent {
  try {
    const parsed = JSON.parse(raw) as Partial<SeedLessonContent>;
    return {
      titleLocalized: parsed.titleLocalized || { en: fallbackTitle, kn: fallbackTitle, hi: fallbackTitle },
      descriptionLocalized: parsed.descriptionLocalized || { en: fallbackSubtitle, kn: fallbackSubtitle, hi: fallbackSubtitle },
      type: parsed.type || 'Story',
      paragraphs: parsed.paragraphs || { en: [fallbackSubtitle], kn: [fallbackSubtitle], hi: [fallbackSubtitle] },
      visualCounterItems: parsed.visualCounterItems,
      quiz: Array.isArray(parsed.quiz) ? parsed.quiz : [],
    };
  } catch {
    return {
      titleLocalized: { en: fallbackTitle, kn: fallbackTitle, hi: fallbackTitle },
      descriptionLocalized: { en: fallbackSubtitle, kn: fallbackSubtitle, hi: fallbackSubtitle },
      type: 'Story',
      paragraphs: { en: [fallbackSubtitle], kn: [fallbackSubtitle], hi: [fallbackSubtitle] },
      quiz: [],
    };
  }
}

export function formatLessonRow(row: LessonRow) {
  const parsed = parseLessonContent(row.content_json, row.title, row.subtitle);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    titleLocalized: parsed.titleLocalized,
    descriptionLocalized: parsed.descriptionLocalized,
    grade: row.grade,
    subject: row.subject,
    language: row.language,
    type: parsed.type,
    sizeKb: row.size_kb,
    content: parsed.paragraphs,
    visualCounterItems: parsed.visualCounterItems || [],
    quiz: parsed.quiz,
    isTeacherPick: Boolean(row.is_teacher_pick),
    status: row.status,
    authorId: row.author_id,
    authorName: row.author_name,
    fileName: row.file_name,
    createdAt: row.created_at,
  };
}

export function renderStandaloneLessonHtml(row: LessonRow, lang: 'en' | 'kn' | 'hi' = 'en'): string {
  const parsed = parseLessonContent(row.content_json, row.title, row.subtitle);
  const title = escapeHtml(parsed.titleLocalized[lang] || row.title);
  const subtitle = escapeHtml(parsed.descriptionLocalized[lang] || row.subtitle);
  const paragraphs = (parsed.paragraphs[lang] || parsed.paragraphs.en || [])
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('');

  const visualStrip = parsed.visualCounterItems?.length
    ? `<div class="visual">${parsed.visualCounterItems.map((i) => `<span>${escapeHtml(i)}</span>`).join('')}</div>`
    : '';

  const quizHtml = parsed.quiz
    .slice(0, 2)
    .map((q, idx) => {
      const qText = escapeHtml(q.question[lang] || q.question.en);
      const opts = (q.options[lang] || q.options.en || [])
        .map(
          (opt, optIdx) =>
            `<button type="button" class="opt" onclick="check(this,${idx},${optIdx === q.correct})">${escapeHtml(opt)}</button>`,
        )
        .join('');
      return `<div class="q"><strong>Q${idx + 1}. ${qText}</strong><div class="opts">${opts}</div><small id="res-${idx}"></small></div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · VidyaSetu</title>
<style>
body{font-family:system-ui,-apple-system,sans-serif;max-width:680px;margin:0 auto;padding:18px;background:#F8FAF9;color:#0F172A;line-height:1.55}
header{background:#064E3B;color:#fff;padding:16px 18px;border-radius:12px}
header small{opacity:.85;display:block;font-size:12px;letter-spacing:.04em;text-transform:uppercase}
header h1{margin:4px 0 4px;font-size:22px}
.card{background:#fff;border:1px solid #D1E7DD;border-radius:12px;padding:16px;margin-top:14px}
.visual{font-size:28px;display:flex;gap:10px;padding:10px;background:#E6F4EE;border-radius:10px;margin-bottom:10px}
.q{margin-top:12px;padding-top:10px;border-top:1px solid #E2E8F0}
.opts{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.opt{border:1px solid #064E3B;background:#E6F4EE;color:#064E3B;padding:8px 12px;border-radius:8px;font-weight:600;cursor:pointer}
.opt.ok{background:#064E3B;color:#fff}
.opt.no{background:#FEE2E2;color:#991B1B;border-color:#991B1B}
footer{margin-top:18px;font-size:12px;color:#475569;text-align:center}
</style>
</head>
<body>
<header>
<small>VidyaSetu · Class ${row.grade} · ${escapeHtml(row.subject)} · ${row.size_kb} KB</small>
<h1>${title}</h1>
<div>${subtitle}</div>
</header>
<main class="card">
${visualStrip}
${paragraphs}
</main>
${quizHtml ? `<section class="card"><h2>Self-Check Quiz</h2>${quizHtml}</section>` : ''}
<footer>VidyaSetu Offline Classroom Noticeboard · Slug: ${escapeHtml(row.slug)}</footer>
<script>
function check(btn,idx,ok){
  btn.classList.add(ok?'ok':'no');
  var el=document.getElementById('res-'+idx);
  if(el) el.textContent=ok?'Correct! Well done.':'Try again!';
}
</script>
</body>
</html>`;
}
