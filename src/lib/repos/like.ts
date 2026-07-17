/**
 * Like repository — toggle / count / list likes for prompts.
 *
 * v2: userId is UUID (Supabase auth.users).
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, and, sql } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { promptLikes } from '@/lib/drizzle/schema.pg';
import { asRepoError } from '@/lib/drizzle/errors';

export async function toggleLike(
  userId: string,
  promptId: number,
): Promise<{ liked: boolean; count: number }> {
  try {
    const db = getPgClient();
    return await db.transaction(async (tx) => {
      const deleted = await tx
        .delete(promptLikes)
        .where(
          and(
            eq(promptLikes.userId, userId),
            eq(promptLikes.promptId, promptId),
          ),
        )
        .returning({ userId: promptLikes.userId });
      const liked = deleted.length === 0;
      if (liked) {
        await tx.insert(promptLikes).values({ userId, promptId });
      }
      const [{ count }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(promptLikes)
        .where(eq(promptLikes.promptId, promptId));
      return { liked, count: Number(count) };
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getLikeCount(promptId: number): Promise<number> {
  try {
    const db = getPgClient();
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(promptLikes)
      .where(eq(promptLikes.promptId, promptId));
    return Number(count);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function userLikesSet(
  userId: string,
  promptIds: number[],
): Promise<Set<number>> {
  if (promptIds.length === 0) return new Set();
  try {
    const db = getPgClient();
    const rows = await db
      .select({ promptId: promptLikes.promptId })
      .from(promptLikes)
      .where(eq(promptLikes.userId, userId));
    const set = new Set<number>();
    for (const r of rows) {
      if (promptIds.includes(r.promptId)) set.add(r.promptId);
    }
    return set;
  } catch (err) {
    throw asRepoError(err);
  }
}
