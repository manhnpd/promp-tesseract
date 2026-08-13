/**
 * Drizzle DB entry point. Selects the active backend based on env.
 *
 * Spec §4.1: Application code imports from here, never from the dialect
 * modules directly. The repo layer wraps every query.
 */
import { getSqliteClient, type SqliteClient } from './client.sqlite';
import { getPgClient, type PgClient } from './client.pg';

export type Dialect = 'sqlite' | 'pg';

export function getDialect(): Dialect {
  return (process.env.DATABASE_DIALECT as Dialect) ?? 'sqlite';
}

/** Get the dialect-agnostic DB handle. Returns the union of the two clients. */
export function getDb(): SqliteClient | PgClient {
  return getDialect() === 'pg' ? getPgClient() : getSqliteClient();
}

// Phase A (sub-task #1e): the repo layer needs direct access to the
// typed SQLite client (the `getDb()` union return type loses the
// SQLite-specific query builder surface). Re-export the dialect
// factories + types so repos can `import { getSqliteClient } from
// '@/lib/drizzle'`.
export { getSqliteClient, getPgClient };
export type { SqliteClient, PgClient };
