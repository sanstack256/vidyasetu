import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });
dotenv.config();

export interface ServerConfig {
  port: number;
  nodeEnv: string;
  isProduction: boolean;
  jwtSecret: string;
  dbPath: string;
  clientOrigin: string;
  geminiApiKey: string;
  geminiModel: string;
  geminiSmartModel: string;
  uploadMaxBytes: number;
}

export function loadConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  return {
    port: Number(process.env.PORT || 4000),
    nodeEnv,
    isProduction: nodeEnv === 'production',
    jwtSecret: process.env.JWT_SECRET || 'vidyasetu-local-dev-secret-change-in-prod',
    dbPath: process.env.DB_PATH || path.resolve(process.cwd(), 'server/vidyasetu.db'),
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    geminiApiKey: process.env.GEMINI_API_KEY || '',
    geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    geminiSmartModel: process.env.GEMINI_SMART_MODEL || 'gemini-4-hydrogen',
    uploadMaxBytes: Number(process.env.UPLOAD_MAX_BYTES || 5 * 1024 * 1024),
  };
}

export const config = loadConfig();
