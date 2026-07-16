/**
 * Drizzle relations for the PG dialect — stub for v2.
 *
 * Drizzle's `relations()` API works for cross-table joins in queries,
 * but the auto-pulled file is stale (refers to a `users` table that
 * no longer exists in v2 — user identity is in Supabase's auth.users).
 *
 * We replace the pulled file with a stub for now. Real relations can
 * be hand-written when needed. Most app code uses joins via `eq()`
 * directly, which doesn't require this file.
 */
import { relations } from 'drizzle-orm';

export {};
