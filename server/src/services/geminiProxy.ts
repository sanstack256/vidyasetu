import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type { DatabaseAdapter } from '../db/database.js';
import type { ServerConfig } from '../config.js';

export class AiUnconfiguredError extends Error {
  code = 'ai_unconfigured' as const;
  constructor(message = 'Gemini AI is not configured on this server. Set GEMINI_API_KEY in server/.env.') {
    super(message);
    this.name = 'AiUnconfiguredError';
  }
}

export type AiGenerateFn = (params: {
  apiKey: string;
  model: string;
  prompt: string;
  expectJson?: boolean;
  responseSchema?: Record<string, unknown>;
  imageBase64?: string;
  imageMimeType?: string;
}) => Promise<string>;

export const defaultAiGenerator: AiGenerateFn = async ({
  apiKey,
  model,
  prompt,
  expectJson,
  responseSchema,
  imageBase64,
  imageMimeType,
}) => {
  const ai = new GoogleGenAI({ apiKey });
  const contents = imageBase64
    ? [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: imageMimeType || 'image/jpeg',
                data: imageBase64,
              },
            },
          ],
        },
      ]
    : prompt;

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      systemInstruction:
        'You are VidyaSetu AI, a warm, child-safe teaching assistant for Indian government primary schools (Classes 1 to 5, ages 6 to 11). Keep language simple, encouraging, culturally relevant to rural India, and strictly free of unsafe content.',
      temperature: 0.4,
      maxOutputTokens: 700,
      ...(expectJson ? { responseMimeType: 'application/json' } : {}),
      ...(expectJson && responseSchema ? { responseSchema } : {}),
    },
  });
  return response.text || '';
};

export interface GeminiProxy {
  isConfigured(demoKey?: string): boolean;
  runCached<T>(params: {
    feature: string;
    language: string;
    cacheInput: unknown;
    prompt: string;
    demoKey?: string;
    expectJson?: boolean;
    responseSchema?: Record<string, unknown>;
    useSmartModel?: boolean;
    imageBase64?: string;
    imageMimeType?: string;
    parse?: (raw: string) => T;
  }): Promise<{ data: T; cached: boolean; modelUsed: string }>;
}

export function createGeminiProxy(
  db: DatabaseAdapter,
  config: ServerConfig,
  generator: AiGenerateFn = defaultAiGenerator,
): GeminiProxy {
  function resolveKey(demoKey?: string): string {
    if (config.geminiApiKey) return config.geminiApiKey;
    if (!config.isProduction && demoKey && demoKey.trim().length > 8) {
      return demoKey.trim();
    }
    return '';
  }

  return {
    isConfigured(demoKey?: string): boolean {
      return Boolean(resolveKey(demoKey));
    },

    async runCached<T>({
      feature,
      language,
      cacheInput,
      prompt,
      demoKey,
      expectJson,
      responseSchema,
      useSmartModel,
      imageBase64,
      imageMimeType,
      parse,
    }: {
      feature: string;
      language: string;
      cacheInput: unknown;
      prompt: string;
      demoKey?: string;
      expectJson?: boolean;
      responseSchema?: Record<string, unknown>;
      useSmartModel?: boolean;
      imageBase64?: string;
      imageMimeType?: string;
      parse?: (raw: string) => T;
    }): Promise<{ data: T; cached: boolean; modelUsed: string }> {
      const modelUsed = useSmartModel ? config.geminiSmartModel : config.geminiModel;
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ feature, language, cacheInput }))
        .digest('hex');
      const cacheKey = `${feature}:${language}:${hash}`;

      const cachedRow = db
        .prepare('SELECT response_json FROM ai_cache WHERE cache_key = ?')
        .get<{ response_json: string }>(cacheKey);

      if (cachedRow) {
        return { data: JSON.parse(cachedRow.response_json) as T, cached: true, modelUsed };
      }

      const apiKey = resolveKey(demoKey);
      if (!apiKey) {
        throw new AiUnconfiguredError();
      }

      const raw = await generator({
        apiKey,
        model: modelUsed,
        prompt,
        expectJson,
        responseSchema,
        imageBase64,
        imageMimeType,
      });

      const data = parse ? parse(raw) : (raw as unknown as T);

      db.prepare(
        'INSERT OR REPLACE INTO ai_cache (cache_key, feature, language, response_json, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(cacheKey, feature, language, JSON.stringify(data), new Date().toISOString());

      return { data, cached: false, modelUsed };
    },
  };
}
