/**
 * Community queries repository — prompt_likes CRUD + trending.
 *
 * Phase A (sub-task #1e.3): Drizzle port of the legacy
 * `src/lib/community-queries.ts` raw-SQL functions. Public API is
 * preserved 1:1 so existing callers (gallery, api/likes) keep
 * working.
 */
import { and, eq, inArray, desc, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { prompts, users, promptLikes } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

export interface TrendingPrompt {
  id: number;
  slug: string;
  original: string;
  enhanced: string;
  quality: Record<string, number>;
  view_count: number;
  like_count: number;
  email: string;
  created_at: string;
}

/**
 * Custom error class for community-queries lookups. The legacy code
 * attached a `.code` string to the Error; the API layer switches on
 * this. Repo layer throws plain Error with the .code; asRepoError()
 * is for unexpected DB failures, not domain lookups.
 */
class NotFoundError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'NotFoundError';
    this.code = code;
  }
}

/**
 * ensureLikesTable was the legacy idempotent-CREATE bootstrap for
 * `prompt_likes`. Drizzle migrations own the schema now, so this
 * is a no-op. Kept for 1e.3 backward compat; will be removed in 1f.
 *
 * @deprecated Drizzle migrations own the schema.
 */
export async function ensureLikesTable(): Promise<void> {
  // No-op. drizzle/migrations.sqlite/0000_*.sql creates prompt_likes
  // with the same columns + indexes as the legacy CREATE TABLE.
}

/**
 * Toggle a like — returns the new liked state and updated count.
 * Throws a NotFoundError (with `.code = 'prompt_not_found'` or
 * `.code = 'user_not_found'`) if either row doesn't exist.
 */
export async function toggleLike(
  promptId: number,
  userId: number,
): Promise<{ liked: boolean; count: number }> {
  const db = getSqliteClient();
  try {
    // Verify prompt + user exist before mutating (avoids raw FK errors).
    const promptRow = await db
      .select({ id: prompts.id })
      .from(prompts)
      .where(eq(prompts.id, promptId))
      .limit(1);
    if (promptRow.length === 0) {
      throw new NotFoundError('prompt_not_found', 'Prompt không tồn tại');
    }
    const userRow = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (userRow.length === 0) {
      throw new NotFoundError('user_not_found', 'User không tồn tại');
    }

    // Check existing like.
    const existing = await db
      .select({ promptId: promptLikes.promptId })
      .from(promptLikes)
      .where(and(eq(promptLikes.promptId, promptId), eq(promptLikes.userId, userId)))
      .limit(1);

    if (existing.length > 0) {
      await db
        .delete(promptLikes)
        .where(and(eq(promptLikes.promptId, promptId), eq(promptLikes.userId, userId)));
    } else {
      // onConflictDoNothing replaces `INSERT OR IGNORE` — the PK
      // (prompt_id, user_id) makes the operation idempotent.
      await db
        .insert(promptLikes)
        .values({ promptId, userId })
        .onConflictDoNothing();
    }

    // Return the post-toggle count.
    const countRow = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(promptLikes)
      .where(eq(promptLikes.promptId, promptId));
    return { liked: existing.length === 0, count: Number(countRow[0]?.c ?? 0) };
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getLikeCount(promptId: number): Promise<number> {
  const db = getSqliteClient();
  try {
    const row = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(promptLikes)
      .where(eq(promptLikes.promptId, promptId));
    return Number(row[0]?.c ?? 0);
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Returns the Set of prompt IDs (from the given list) that the user
 * has liked. Empty set if the list is empty.
 */
export async function userLikesSet(
  promptIds: number[],
  userId: number,
): Promise<Set<number>> {
  if (promptIds.length === 0) return new Set();
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({ promptId: promptLikes.promptId })
      .from(promptLikes)
      .where(
        and(eq(promptLikes.userId, userId), inArray(promptLikes.promptId, promptIds)),
      );
    return new Set(rows.map((r) => r.promptId));
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Top-N public prompts ranked by (view_count + 3 × like_count). The
 * legacy formula has likes weighted 3x over views (since a like is
 * a stronger engagement signal than a view).
 */
export async function listTrending(limit = 12): Promise<TrendingPrompt[]> {
  const db = getSqliteClient();
  try {
    // Subquery for per-prompt like counts.
    const likeCountSubquery = db
      .select({
        promptId: promptLikes.promptId,
        cnt: sql<number>`COUNT(*)`.as('cnt'),
      })
      .from(promptLikes)
      .groupBy(promptLikes.promptId)
      .as('lc');

    const rows = await db
      .select({
        id: prompts.id,
        slug: prompts.slug,
        original: prompts.original,
        enhanced: prompts.enhanced,
        quality: prompts.quality,
        viewCount: prompts.viewCount,
        likeCount: sql<number>`COALESCE(${likeCountSubquery.cnt}, 0)`.as('like_count'),
        email: users.email,
        createdAt: prompts.createdAt,
      })
      .from(prompts)
      .innerJoin(users, eq(users.id, prompts.userId))
      .leftJoin(likeCountSubquery, eq(likeCountSubquery.promptId, prompts.id))
      .where(eq(prompts.isPublic, true))
      .orderBy(
        desc(sql`(${prompts.viewCount} * 1.0 + COALESCE(${likeCountSubquery.cnt}, 0) * 3.0)`),
        desc(prompts.createdAt),
      )
      .limit(limit);

    return rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      original: r.original,
      enhanced: r.enhanced,
      // Legacy stored quality as JSON text. The Drizzle schema also
      // declares it as `text`, so the cast is safe.
      quality: JSON.parse(r.quality ?? '{}') as Record<string, number>,
      view_count: r.viewCount,
      like_count: Number(r.likeCount ?? 0),
      email: r.email,
      created_at: r.createdAt ?? '',
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}
