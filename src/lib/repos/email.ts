/**
 * Email subscription repository — opt-in / opt-out of marketing emails
 * (digest, weekly summary, etc).
 *
 * Backed by a simple in-DB table of (user_id, kind, opted_in, updated_at).
 * Today this is not yet a real table — for now the repo defers to
 * the users table fields (last_digest_at, onboarded_at) and the
 * `email` column. A proper email_preferences table will be added
 * in a future migration.
 */
import { eq, sql } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { users } from '@/lib/db/schema.pg';
import { asRepoError } from '@/lib/db/errors';

export type EmailKind = 'digest' | 'product' | 'team' | 'admin';

export interface EmailPreference {
  userId: bigint;
  kind: EmailKind;
  enabled: boolean;
  updatedAt: string;
}

/**
 * Returns whether the user is opted in to the given email kind.
 * Today: digest and product use `last_digest_at IS NOT NULL` and
 * the user's general email opt-in (no granular controls yet).
 */
export async function isOptedIn(
  userId: number,
  kind: EmailKind,
): Promise<boolean> {
  try {
    const db = getPgClient();
    const rows = await db
      .select({ lastDigestAt: users.lastDigestAt })
      .from(users)
      .where(eq(users.id, BigInt(userId)))
      .limit(1);
    if (!rows[0]) return false;
    if (kind === 'digest') return rows[0].lastDigestAt != null;
    // product / team / admin: default off until granular table exists
    return false;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function optIn(
  userId: number,
  kind: EmailKind,
): Promise<void> {
  try {
    const db = getPgClient();
    if (kind === 'digest') {
      await db
        .update(users)
        .set({ lastDigestAt: sql`now()` })
        .where(eq(users.id, BigInt(userId)));
    }
    // Other kinds: no-op until granular table exists.
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function optOut(
  userId: number,
  kind: EmailKind,
): Promise<void> {
  try {
    const db = getPgClient();
    if (kind === 'digest') {
      await db
        .update(users)
        .set({ lastDigestAt: null })
        .where(eq(users.id, BigInt(userId)));
    }
  } catch (err) {
    throw asRepoError(err);
  }
}
