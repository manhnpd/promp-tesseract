/**
 * Like repository — toggle / count / list likes for prompts.
 *
 * Note: prompt_likes.promptId and userId are bigint(..., mode: 'number')
 * — Drizzle exposes them as `number` because the auto-pulled schema
 * picked the JS-number mode for composite-key tables. The other repos
 * (user/auth) use `bigint` because their id columns are bigserial bigint.
 */
import { eq, and, sql } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { promptLikes, prompts } from '@/lib/db/schema.pg';
import { RepoError, asRepoError } from '@/lib/db/errors';

export async function toggleLike(
  userId: number,
  promptId: number,
): Promise<{ liked: boolean; count: number }> {
  try {
    const db = getPgClient();
    return await db.transaction(async (tx) => {
      // Remove if exists, else insert.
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
  userId: number,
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
