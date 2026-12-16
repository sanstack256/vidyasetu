import { GoogleGenAI } from '@google/genai';

type AiTask =
  | 'explain'
  | 'quiz'
  | 'librarian'
  | 'qa_hint'
  | 'draft_lesson'
  | 'translate_lesson'
  | 'review_upload'
  | 'cluster_brief'
  | 'route_intent'
  | 'define_word'
  | 'socratic_hint'
  | 'simplify_passage'
  | 'scan_to_lesson'
  | 'cluster_qa';

type AppLang = 'en' | 'kn' | 'hi';

interface AiRequestBody {
  task?: AiTask;
  prompt?: string;
  context?: string;
  lang?: AppLang;
  grade?: number;
  expectJson?: boolean;
  imageBase64?: string;
  imageMimeType?: string;
}

interface ServerlessReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: AiRequestBody | string;
}

interface ServerlessRes {
  status: (code: number) => ServerlessRes;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const VALID_TASKS = new Set<AiTask>([
  'explain',
  'quiz',
  'librarian',
  'qa_hint',
  'draft_lesson',
  'translate_lesson',
  'review_upload',
  'cluster_brief',
  'route_intent',
  'define_word',
  'socratic_hint',
  'simplify_passage',
  'scan_to_lesson',
  'cluster_qa',
]);

const SYSTEM_INSTRUCTION =
  'You are VidyaSetu AI, a warm, child-safe teaching assistant for Indian government primary schools (Classes 1 to 5, ages 6 to 11). Keep language simple, encouraging, culturally relevant to rural and semi-urban India, and strictly free of unsafe or adult content. Always respond in the requested language.';

function langLabel(lang: AppLang): string {
  return lang === 'kn' ? 'Kannada (ಕನ್ನಡ)' : lang === 'hi' ? 'Hindi (हिन्दी)' : 'English';
}

function buildTaskSpec(body: Required<Pick<AiRequestBody, 'task' | 'prompt' | 'lang'>> & { context?: string; grade?: number }): {
  userPrompt: string;
  expectJson: boolean;
  useSmartModel: boolean;
  responseSchema?: Record<string, unknown>;
} {
  const grade = body.grade && body.grade >= 1 && body.grade <= 5 ? body.grade : 2;
  const language = langLabel(body.lang);
  const ctx = body.context ? `\nContext: ${body.context.slice(0, 1600)}` : '';

  switch (body.task) {
    case 'explain':
      return {
        expectJson: false,
        useSmartModel: false,
        userPrompt: `Explain "${body.prompt}" for a Class ${grade} student in ${language}. Write exactly 3 short, friendly sentences and include one everyday rural Indian example.${ctx}`,
      };
    case 'quiz':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Create a 2-question multiple-choice quiz in ${language} for Class ${grade} about "${body.prompt}".${ctx}`,
        responseSchema: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              question: { type: 'STRING' },
              options: { type: 'ARRAY', items: { type: 'STRING' } },
              correctIndex: { type: 'INTEGER' },
              explanation: { type: 'STRING' },
            },
            required: ['question', 'options', 'correctIndex', 'explanation'],
          },
        },
      };
    case 'librarian':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `A Class ${grade} student searched the library for: "${body.prompt}". Reply in ${language} with a 1-sentence friendly recommendation and 2 to 4 short search keywords.`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            recommendation: { type: 'STRING' },
            keywords: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['recommendation', 'keywords'],
        },
      };
    case 'qa_hint':
      return {
        expectJson: false,
        useSmartModel: false,
        userPrompt: `Give a short, encouraging Class ${grade} study hint in ${language} answering this student question: "${body.prompt}". Keep it to 2–3 simple sentences.${ctx}`,
      };
    case 'draft_lesson':
      return {
        expectJson: true,
        useSmartModel: true,
        userPrompt: `Draft a compact (<30 KB) Class ${grade} primary school lesson in ${language} on topic "${body.prompt}".${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'subtitle', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        },
      };
    case 'translate_lesson':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Translate the lesson JSON below into natural, child-friendly ${language}. Keep the exact JSON schema.\nInput: ${body.prompt}${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'subtitle', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        },
      };
    case 'review_upload':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Review this Class ${grade} teacher upload in ${language}: "${body.prompt}".${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            gradeFit: { type: 'STRING' },
            safetyStatus: { type: 'STRING' },
            suggestion: { type: 'STRING' },
          },
          required: ['gradeFit', 'safetyStatus', 'suggestion'],
        },
      };
    case 'cluster_brief':
      return {
        expectJson: true,
        useSmartModel: true,
        userPrompt: `Analyze these rural primary school cluster metrics and write a 7-day action plan with 3 concrete, prioritized steps in ${language} for a Block Education Officer.\nMetrics: ${body.prompt}${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            actions: { type: 'ARRAY', items: { type: 'STRING' } },
          },
          required: ['actions'],
        },
      };
    case 'route_intent':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Convert this primary-school user command into a structured UI action in ${language}: "${body.prompt}".${ctx}\nAllowed actions: filter_library, open_item, start_quiz, save_to_vault, ask_qa, answer_directly.`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            action: { type: 'STRING' },
            filters: {
              type: 'OBJECT',
              properties: {
                grade: { type: 'INTEGER' },
                language: { type: 'STRING' },
                category: { type: 'STRING' },
                maxSizeKb: { type: 'INTEGER' },
                keywords: { type: 'ARRAY', items: { type: 'STRING' } },
              },
            },
            targetId: { type: 'STRING' },
            friendlyReply: { type: 'STRING' },
          },
          required: ['action', 'friendlyReply'],
        },
      };
    case 'define_word':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Define the word "${body.prompt}" simply for a Class ${grade} student in ${language} with 1 short meaning sentence and 1 everyday example sentence.${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            meaning: { type: 'STRING' },
            example: { type: 'STRING' },
          },
          required: ['word', 'meaning', 'example'],
        },
      };
    case 'socratic_hint':
      return {
        expectJson: false,
        useSmartModel: false,
        userPrompt: `A Class ${grade} student missed a question twice. Give 1 gentle Socratic hint in ${language} that guides them without revealing the final answer.\nQuestion: "${body.prompt}"${ctx}`,
      };
    case 'simplify_passage':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Rewrite this passage for ${body.prompt} reading level in ${language}. If level is "challenge", include 1 bonus critical-thinking question.${ctx}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            bonusQuestion: { type: 'STRING' },
          },
          required: ['paragraphs'],
        },
      };
    case 'scan_to_lesson':
      return {
        expectJson: true,
        useSmartModel: true,
        userPrompt: `Extract a compact (<30 KB) primary school lesson from this textbook/chalkboard photo in ${language}. Detect grade (1-5), subject (Mathematics, EVS, English, Kannada, Hindi), title, 3-4 clean paragraphs, 1 quiz prompt, and its correct answer. ${body.prompt}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            title: { type: 'STRING' },
            subtitle: { type: 'STRING' },
            grade: { type: 'INTEGER' },
            subject: { type: 'STRING' },
            language: { type: 'STRING' },
            paragraphs: { type: 'ARRAY', items: { type: 'STRING' } },
            quizPrompt: { type: 'STRING' },
            correctAnswer: { type: 'STRING' },
          },
          required: ['title', 'grade', 'subject', 'paragraphs', 'quizPrompt', 'correctAnswer'],
        },
      };
    case 'cluster_qa':
      return {
        expectJson: true,
        useSmartModel: false,
        userPrompt: `Group these unanswered primary school student questions by topic and draft 1 helpful shared teacher reply per cluster in ${language}.\nQuestions JSON: ${body.prompt}`,
        responseSchema: {
          type: 'OBJECT',
          properties: {
            clusters: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  topic: { type: 'STRING' },
                  questionIds: { type: 'ARRAY', items: { type: 'INTEGER' } },
                  sharedReply: { type: 'STRING' },
                },
                required: ['topic', 'questionIds', 'sharedReply'],
              },
            },
          },
          required: ['clusters'],
        },
      };
  }
}

function cleanJsonString(raw: string): string {
  return raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/, '').trim();
}

function mapAiError(err: unknown): { status: number; code: string; error: string } {
  const msg = err instanceof Error ? err.message : String(err);
  const statusProp = typeof err === 'object' && err !== null && 'status' in err ? Number((err as { status?: number }).status) : 0;

  if (statusProp === 429 || /429|rate limit|quota|resource_exhausted/i.test(msg)) {
    return { status: 429, code: 'rate_limited', error: 'AI helper is busy right now. Please try again in a minute.' };
  }
  if (statusProp === 401 || statusProp === 403 || /401|403|api key not valid|permission|unauthorized/i.test(msg)) {
    return { status: 401, code: 'invalid_key', error: 'The configured Gemini API key is invalid or lacks permission.' };
  }
  if (/timeout|aborted|timed out/i.test(msg)) {
    return { status: 504, code: 'ai_timeout', error: 'AI request timed out on slow connection. Please try again.' };
  }
  return { status: 502, code: 'ai_error', error: 'AI service is temporarily unavailable. Please try again later.' };
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  const isProd = process.env.NODE_ENV === 'production';
  const serverKey = (process.env.GEMINI_API_KEY || '').trim();
  const fastModel = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  const smartModel = (process.env.GEMINI_SMART_MODEL || 'gemini-4-hydrogen').trim();

  if (req.method === 'GET') {
    res.status(200).json({ configured: Boolean(serverKey), serverConfigured: Boolean(serverKey), model: fastModel, smartModel });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const demoHeader = req.headers['x-demo-gemini-key'];
  const demoKey = typeof demoHeader === 'string' ? demoHeader.trim() : '';
  const apiKey = serverKey || (!isProd && demoKey.length > 8 ? demoKey : '');

  if (!apiKey) {
    res.status(503).json({
      code: 'ai_unconfigured',
      error: 'Add GEMINI_API_KEY in server environment settings or AI Setup to enable AI features.',
    });
    return;
  }

  let parsedBody: AiRequestBody = {};
  try {
    parsedBody = typeof req.body === 'string' ? (JSON.parse(req.body) as AiRequestBody) : (req.body || {});
  } catch {
    res.status(400).json({ error: 'Invalid JSON request body' });
    return;
  }

  const task = parsedBody.task;
  const prompt = typeof parsedBody.prompt === 'string' ? parsedBody.prompt.trim() : '';
  const lang: AppLang = parsedBody.lang === 'kn' || parsedBody.lang === 'hi' ? parsedBody.lang : 'en';

  if (!task || !VALID_TASKS.has(task) || !prompt) {
    res.status(400).json({ error: 'Valid task and prompt are required.' });
    return;
  }

  const spec = buildTaskSpec({
    task,
    prompt,
    context: parsedBody.context,
    lang,
    grade: parsedBody.grade,
  });
  const expectJson = parsedBody.expectJson ?? spec.expectJson;
  const modelUsed = spec.useSmartModel ? smartModel : fastModel;

  const contents = parsedBody.imageBase64
    ? [
        {
          role: 'user',
          parts: [
            { text: spec.userPrompt },
            {
              inlineData: {
                mimeType: parsedBody.imageMimeType || 'image/jpeg',
                data: parsedBody.imageBase64,
              },
            },
          ],
        },
      ]
    : spec.userPrompt;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model: modelUsed,
      contents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        temperature: 0.4,
        maxOutputTokens: 700,
        ...(expectJson ? { responseMimeType: 'application/json' } : {}),
        ...(expectJson && spec.responseSchema ? { responseSchema: spec.responseSchema } : {}),
      },
    });

    const rawText = (response.text || '').trim();
    if (expectJson) {
      try {
        const data = JSON.parse(cleanJsonString(rawText));
        res.status(200).json({ task, lang, data, modelUsed });
        return;
      } catch {
        res.status(502).json({ code: 'malformed_json', error: 'AI returned an unreadable format. Please try again.' });
        return;
      }
    }

    res.status(200).json({ task, lang, data: rawText, modelUsed });
  } catch (err) {
    const mapped = mapAiError(err);
    res.status(mapped.status).json({ code: mapped.code, error: mapped.error });
  }
}
