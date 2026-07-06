import { createClient, type Client, type InArgs, type Value } from '@libsql/client';
import path from 'node:path';
import fs from 'node:fs';

/**
 * Database client. Uses Turso (libSQL) if configured via env, otherwise local SQLite file.
 *
 * - Local dev (default): `file:./data/app.db`
 * - Turso cloud: `TURSO_DATABASE_URL=libsql://...` + `TURSO_AUTH_TOKEN=...`
 *
 * SQL interface is identical regardless of backend.
 */

const TURSO_URL = process.env.TURSO_DATABASE_URL;
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN;

const DB_DIR = path.join(process.cwd(), 'data');
const LOCAL_PATH = path.join(DB_DIR, 'app.db');

declare global {
  // eslint-disable-next-line no-var
  var __db__: Client | undefined;
}

function buildClient(): Client {
  if (TURSO_URL) {
    return createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });
  }
  if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
  return createClient({ url: `file:${LOCAL_PATH}` });
}

function getClient(): Client {
  if (!global.__db__) {
    global.__db__ = buildClient();
  }
  return global.__db__;
}

async function ensureSchema() {
  const c = getClient();
  await c.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT UNIQUE NOT NULL,
        name TEXT,
        password_hash TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )`,
      `CREATE TABLE IF NOT EXISTS prompts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        slug TEXT UNIQUE NOT NULL,
        original TEXT NOT NULL,
        enhanced TEXT NOT NULL,
        changes TEXT NOT NULL,
        quality TEXT NOT NULL,
        model TEXT NOT NULL,
        framework TEXT NOT NULL,
        language TEXT NOT NULL,
        persona TEXT,
        granularity TEXT,
        output_format TEXT,
        is_public INTEGER DEFAULT 0,
        view_count INTEGER DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_prompts_user ON prompts(user_id, created_at DESC)`,
      `CREATE INDEX IF NOT EXISTS idx_prompts_public ON prompts(is_public, created_at DESC)`,
      `CREATE TABLE IF NOT EXISTS vietqr_payments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        plan TEXT NOT NULL,
        amount_vnd INTEGER NOT NULL,
        add_info TEXT NOT NULL,
        order_code TEXT UNIQUE NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        expires_at TEXT NOT NULL,
        confirmed_by INTEGER,
        confirmed_at TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,
      `CREATE INDEX IF NOT EXISTS idx_vietqr_status ON vietqr_payments(status, created_at DESC)`,
    ],
    'write',
  );
}

/* ====================================================================== */
/*  Async-friendly helpers (mimic better-sqlite3's prepare/get/all/run)   */
/* ====================================================================== */

export interface QueryRow {
  [column: string]: Value;
}

export async function queryOne<T = QueryRow>(sql: string, args: InArgs = []): Promise<T | null> {
  const r = await getClient().execute({ sql, args });
  const row = r.rows[0];
  return (row ? (row as unknown as T) : null);
}

export async function queryAll<T = QueryRow>(sql: string, args: InArgs = []): Promise<T[]> {
  const r = await getClient().execute({ sql, args });
  return r.rows as unknown as T[];
}

export async function queryRun(
  sql: string,
  args: InArgs = [],
): Promise<{ lastInsertRowid: number; changes: number }> {
  const r = await getClient().execute({ sql, args });
  return {
    lastInsertRowid: Number(r.lastInsertRowid ?? 0),
    changes: Number(r.rowsAffected ?? 0),
  };
}

/* ====================================================================== */
/*  Backwards-compat: keep `db.prepare()` object that LOOKS synchronous.  */
/*  In practice, data.ts uses queryOne/queryAll/queryRun directly.        */
/* ====================================================================== */

export type SqlValue = string | number | null;
export const db = {
  backend: () => (TURSO_URL ? 'turso' : 'sqlite'),
  /** Initialise schema on first call. Returns once schema is ready. */
  async ready() {
    await ensureSchema();
  },
  queryOne,
  queryAll,
  queryRun,
};

export function dbBackend(): 'turso' | 'sqlite' {
  return TURSO_URL ? 'turso' : 'sqlite';
}
