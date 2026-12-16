import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

export interface StatementResult {
  changes: number;
  lastInsertRowid: number | bigint;
}

export interface PreparedStatement {
  run(...params: unknown[]): StatementResult;
  get<T = Record<string, unknown>>(...params: unknown[]): T | undefined;
  all<T = Record<string, unknown>>(...params: unknown[]): T[];
}

export interface DatabaseAdapter {
  exec(sql: string): void;
  prepare(sql: string): PreparedStatement;
  transaction<T>(fn: () => T): T;
  close(): void;
}

function openRawDatabase(dbPath: string): DatabaseAdapter {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  try {
    const BetterSqlite3 = require('better-sqlite3');
    const db = new BetterSqlite3(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    return {
      exec: (sql: string) => db.exec(sql),
      prepare: (sql: string) => db.prepare(sql),
      transaction: <T>(fn: () => T) => db.transaction(fn)(),
      close: () => db.close(),
    };
  } catch {
    // Fallback to Node.js built-in node:sqlite when native better-sqlite3 bindings are unavailable
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    return {
      exec: (sql: string) => db.exec(sql),
      prepare: (sql: string) => {
        const stmt = db.prepare(sql);
        return {
          run: (...params: unknown[]) => stmt.run(...params),
          get: <T = Record<string, unknown>>(...params: unknown[]) => stmt.get(...params) as T | undefined,
          all: <T = Record<string, unknown>>(...params: unknown[]) => stmt.all(...params) as T[],
        };
      },
      transaction: <T>(fn: () => T) => {
        db.exec('BEGIN');
        try {
          const result = fn();
          db.exec('COMMIT');
          return result;
        } catch (err) {
          db.exec('ROLLBACK');
          throw err;
        }
      },
      close: () => db.close(),
    };
  }
}

export function migrateSchema(db: DatabaseAdapter): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schools (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      cluster_name TEXT NOT NULL,
      active_learners INTEGER NOT NULL DEFAULT 0,
      last_synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('student', 'teacher', 'admin', 'officer')),
      grade INTEGER,
      school_id INTEGER REFERENCES schools(id),
      preferred_lang TEXT NOT NULL DEFAULT 'en' CHECK(preferred_lang IN ('en', 'kn', 'hi')),
      stars INTEGER NOT NULL DEFAULT 0,
      streak_days INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      grade INTEGER NOT NULL CHECK(grade BETWEEN 1 AND 5),
      subject TEXT NOT NULL,
      language TEXT NOT NULL,
      size_kb INTEGER NOT NULL DEFAULT 68,
      content_json TEXT NOT NULL,
      is_teacher_pick INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published', 'pending_review', 'rejected')),
      author_id INTEGER REFERENCES users(id),
      author_name TEXT NOT NULL DEFAULT 'VidyaSetu Editorial',
      file_name TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      source TEXT NOT NULL CHECK(source IN ('StoryWeaver', 'NCERT', 'KTBS', 'OpenLibrary', 'Gutendex', 'VidyaSetu')),
      grade INTEGER,
      subject TEXT NOT NULL,
      language TEXT NOT NULL,
      category TEXT NOT NULL,
      read_url TEXT NOT NULL,
      cover_url TEXT,
      description TEXT NOT NULL,
      size_kb INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS offline_vault (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      item_type TEXT NOT NULL CHECK(item_type IN ('lesson', 'book')),
      item_id TEXT NOT NULL,
      saved_at TEXT NOT NULL,
      UNIQUE(user_id, item_type, item_id)
    );

    CREATE TABLE IF NOT EXISTS activity_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL CHECK(activity_type IN ('lesson_quiz', 'tap_to_match', 'math_lab')),
      reference_id TEXT NOT NULL,
      grade INTEGER NOT NULL DEFAULT 2,
      language TEXT NOT NULL DEFAULT 'en',
      completed INTEGER NOT NULL DEFAULT 1,
      stars_awarded INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_event_id TEXT UNIQUE,
      user_id INTEGER REFERENCES users(id),
      student_name TEXT NOT NULL DEFAULT 'Student',
      grade INTEGER NOT NULL DEFAULT 2,
      subject TEXT NOT NULL DEFAULT 'General',
      language TEXT NOT NULL DEFAULT 'en',
      question_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('answered', 'waiting', 'ai_hint')),
      teacher_reply TEXT,
      ai_hint TEXT,
      created_at TEXT NOT NULL,
      answered_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ai_cache (
      cache_key TEXT PRIMARY KEY,
      feature TEXT NOT NULL,
      language TEXT NOT NULL,
      response_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_events (
      client_event_id TEXT PRIMARY KEY,
      user_id INTEGER REFERENCES users(id),
      event_type TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS library_search_cache (
      query_key TEXT PRIMARY KEY,
      results_json TEXT NOT NULL,
      cached_at TEXT NOT NULL
    );
  `);
}

export function createDatabase(dbPath: string): DatabaseAdapter {
  const db = openRawDatabase(dbPath);
  migrateSchema(db);
  return db;
}
