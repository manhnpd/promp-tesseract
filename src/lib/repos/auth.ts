/**
 * Auth repository — look up the user behind a session.
 *
 * `getUserBySession` is intentionally minimal: the cookie decryption is
 * the responsibility of the calling route (iron-session, jose, etc.).
 * This repo just takes a numeric user id and returns the user, or
 * RepoError('session_invalid') if no such user exists.
 *
 * The original `dataGetUser` shim in src/lib/data.ts uses iron-session's
 * `req.session.userId`. The migration path is:
 *   1. Route decodes session → userId
 *   2. Route calls getUserBySession(userId) → User
 *   3. RepoError('session_invalid') maps to HTTP 401
 */
import { eq } from 'drizzle-orm';
import type { InferSelectModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { users } from '@/lib/db/schema.pg';
import { RepoError, asRepoError } from '@/lib/db/errors';

type User = InferSelectModel<typeof users>;

export async function getUserBySession(userId: bigint): Promise<User> {
  try {
    const db = getPgClient();
    const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!rows[0]) throw new RepoError('session_invalid', 'user not found for session');
    return rows[0];
  } catch (err) {
    throw asRepoError(err, 'session_invalid');
  }
}
