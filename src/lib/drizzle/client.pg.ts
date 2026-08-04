/**
 * Postgres / Supabase client factory.
 * Used when DATABASE_DIALECT=pg.
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.pg';

export type PgClient = ReturnType<typeof drizzle<typeof schema>>;

let cached: PgClient | null = null;

export function getPgClient(): PgClient {
  if (cached) return cached;
  const url = process.env.POSTGRES_URL;
  if (!url) {
    throw new Error('POSTGRES_URL is required when DATABASE_DIALECT=pg');
  }
  const client = postgres(url, { max: 10 });
  cached = drizzle(client, { schema });
  return cached;
}
