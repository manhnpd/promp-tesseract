/**
 * Drizzle schema for libSQL / Turso backend.
 * Placeholder for P1.3 — replaced in P1.5 by introspecting the current DB.
 */
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const _placeholder = sqliteTable('_placeholder', {
  id: text('id').primaryKey(),
});
