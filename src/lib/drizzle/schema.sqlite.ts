/**
 * Drizzle schema for libSQL / Turso backend.
 *
 * ⚠️ INTENTIONALLY A PLACEHOLDER (#46). The runtime SQLite schema is
 * defined as raw SQL in `src/lib/db.ts` `ensureSchema()` and as runtime
 * CREATE TABLEs in the `processed_events`, `daily_call_counter`, etc.
 * blocks. The codebase has not adopted Drizzle for the SQLite path
 * (only session.ts uses Drizzle, and only for the Postgres scaffold
 * that was removed in #40).
 *
 * The placeholder exists only so `drizzle.config.sqlite.ts` points at a
 * real file (drizzle-kit would error on a missing schema path).
 * `npm run db:gen` against this file produces a no-op migration that
 * contains only the `_placeholder` table — running it on a real DB
 * would create a useless empty table. Do NOT run `npm run db:gen` for
 * SQLite. New schemas should be added to `src/lib/db.ts` `ensureSchema()`.
 *
 * If/when the project decides to migrate to Drizzle SQLite, populate
 * this file with the real definitions matching `ensureSchema()` and
 * run `npm run db:gen` then. See issue #46.
 */
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const _placeholder = sqliteTable('_placeholder', {
  id: text('id').primaryKey(),
});
