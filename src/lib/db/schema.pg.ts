/**
 * Drizzle schema for Postgres / Supabase backend.
 * Placeholder for P1.3 — replaced in P1.5 by introspecting the current DB.
 */
import { pgTable, text } from 'drizzle-orm/pg-core';

export const _placeholder = pgTable('_placeholder', {
  id: text('id').primaryKey(),
});
