/**
 * Auth repository — look up the user behind a session.
 *
 * Spec §7.1 / §7.2.
 *
 * v2 (Supabase Auth): user identity lives in auth.users, not our
 * schema. This repo just reads from auth.users to validate the
 * session and return a User shape.
 */
import { eq } from 'drizzle-orm';
import type { InferSelectModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { authUsers } from '@/lib/db/schema.pg';
import { RepoError, asRepoError } from '@/lib/db/errors';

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
