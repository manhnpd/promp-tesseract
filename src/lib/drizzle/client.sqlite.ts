/**
 * libSQL / Turso client factory.
 * Used when DATABASE_DIALECT=sqlite (default in dev).
 */
import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import * as schema from './schema.sqlite';

let cached: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getSqliteClient() {
  if (cached) return cached;
  const url = process.env.SQLITE_PATH ?? 'file:./data/dev.db';
  const client = createClient({ url });
  cached = drizzle(client, { schema });
  return cached;
}
