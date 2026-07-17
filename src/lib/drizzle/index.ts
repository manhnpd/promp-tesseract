/**
 * Drizzle DB entry point. Selects the active backend based on env.
 *
 * Spec §4.1: Application code imports from here, never from the dialect
 * modules directly. The repo layer wraps every query.
 */
import { getSqliteClient } from './client.sqlite';
import { getPgClient } from './client.pg';

type SqliteClient = ReturnType<typeof getSqliteClient>;
type PgClient = ReturnType<typeof getPgClient>;

export type Dialect = 'sqlite' | 'pg';

export function getDialect(): Dialect {
  return (process.env.DATABASE_DIALECT as Dialect) ?? 'sqlite';
}

export function getDb(): SqliteClient | PgClient {
  return getDialect() === 'pg' ? getPgClient() : getSqliteClient();
}
