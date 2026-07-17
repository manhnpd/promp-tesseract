/**
 * Auth repository — look up the user behind a session.
 *
 * Spec §7.1 / §7.2.
 *
 * v2 (Supabase Auth): user identity lives in auth.users, not our
 * schema. This repo just reads from auth.users to validate the
 * session and return a User shape.
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq } from 'drizzle-orm';
import type { InferSelectModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { authUsers } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type User = InferSelectModel<typeof authUsers>;

export async function getUserBySession(userId: string): Promise<User> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(authUsers)
      .where(eq(authUsers.id, userId))
      .limit(1);
    if (!rows[0]) throw new RepoError('session_invalid', 'user not found for session');
    return rows[0];
  } catch (err) {
    throw asRepoError(err, 'session_invalid');
  }
}
