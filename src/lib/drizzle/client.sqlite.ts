/**
 * libSQL / Turso client factory.
 * Used when DATABASE_DIALECT=sqlite (default in dev).
 *
 * Phase A (sub-task #1e): the URL resolution must match `src/lib/db.ts`
 * exactly so the legacy bootstrap (`ensureSchema()`) and the Drizzle
 * repos see the same data. Legacy uses `TURSO_DATABASE_URL` env var
 * (Turso cloud) with `file:./data/app.db` as the local default —
 * we mirror that contract. The `SQLITE_PATH` env var is a
 * pre-Phase-A escape hatch kept for one release for callers that
 * set it explicitly; if both are set, `TURSO_DATABASE_URL` wins.
 */
import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema.sqlite';

export type SqliteClient = ReturnType<typeof drizzle<typeof schema>>;

let cached: SqliteClient | null = null;

export function getSqliteClient(): SqliteClient {
  if (cached) return cached;
  const url =
    process.env.TURSO_DATABASE_URL ??
    process.env.SQLITE_PATH ??
    'file:./data/app.db';
  const authToken = process.env.TURSO_AUTH_TOKEN;
  const client = createClient({ url, authToken });
  cached = drizzle(client, { schema });
  return cached;
}
