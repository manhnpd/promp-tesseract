/**
 * libSQL / Turso client factory.
 * Used when DATABASE_DIALECT=sqlite (default in dev).
 */
import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema.sqlite';

export type SqliteClient = ReturnType<typeof drizzle<typeof schema>>;

let cached: SqliteClient | null = null;

export function getSqliteClient(): SqliteClient {
  if (cached) return cached;
  const url = process.env.SQLITE_PATH ?? 'file:./data/dev.db';
  const client = createClient({ url });
  cached = drizzle(client, { schema });
  return cached;
}
