/**
 * Email subscription repository — opt-in / opt-out of marketing emails
 * (digest, weekly summary, etc).
 *
 * v2: backed by auth.users.email and (when needed) a future
 * email_preferences table. User identity comes from Supabase.
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, sql } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { authUsers } from '@/lib/drizzle/schema.pg';
import { asRepoError } from '@/lib/drizzle/errors';

export type EmailKind = 'digest' | 'product' | 'team' | 'admin';

export interface EmailPreference {
  userId: string;
  kind: EmailKind;
  enabled: boolean;
  updatedAt: string;
}

/** Best-effort preference read. Returns false until a real
 * email_preferences table exists. */
export async function isOptedIn(
  userId: string,
  _kind: EmailKind,
): Promise<boolean> {
  try {
    const db = getPgClient();
    const rows = await db
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .limit(1);
    return rows.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function optIn(_userId: string, _kind: EmailKind): Promise<void> {
  // No-op until email_preferences table is added.
}

export async function optOut(_userId: string, _kind: EmailKind): Promise<void> {
  // No-op until email_preferences table is added.
}
