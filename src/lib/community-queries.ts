/**
 * Likes + shares schema additions to the existing DB.
 * If table doesn't exist yet, create it lazily on first use.
 */

import { db, queryAll, queryOne, queryRun } from '@/lib/db';

export async function ensureLikesTable(): Promise<void> {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS prompt_likes (
      prompt_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (prompt_id, user_id),
      FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await db.queryRun(
    `CREATE INDEX IF NOT EXISTS idx_likes_prompt ON prompt_likes(prompt_id)`,
  );
  await db.queryRun(
    `CREATE INDEX IF NOT EXISTS idx_likes_user ON prompt_likes(user_id)`,
  );
}

/** Toggle a like — returns the new liked state and updated count.
 *  Throws if either prompt or user doesn't exist.
 */
export async function toggleLike(
  promptId: number,
  userId: number,
): Promise<{ liked: boolean; count: number }> {
  await ensureLikesTable();
  // Verify prompt + user exist before mutating (avoids raw FK errors)
  const prompt = await queryOne<{ id: number }>('SELECT id FROM prompts WHERE id = ?', [promptId]);
  if (!prompt) {
    const err = new Error('Prompt không tồn tại');
    (err as Error & { code?: string }).code = 'prompt_not_found';
    throw err;
  }
  const user = await queryOne<{ id: number }>('SELECT id FROM users WHERE id = ?', [userId]);
  if (!user) {
    const err = new Error('User không tồn tại');
    (err as Error & { code?: string }).code = 'user_not_found';
    throw err;
  }

  const existing = await queryOne<{ prompt_id: number }>(
    'SELECT prompt_id FROM prompt_likes WHERE prompt_id = ? AND user_id = ?',
    [promptId, userId],
  );
  if (existing) {
    await queryRun('DELETE FROM prompt_likes WHERE prompt_id = ? AND user_id = ?', [
      promptId,
      userId,
    ]);
  } else {
    await queryRun(
      'INSERT OR IGNORE INTO prompt_likes (prompt_id, user_id) VALUES (?, ?)',
      [promptId, userId],
    );
  }
  const count = (await queryOne<{ c: number }>(
    'SELECT COUNT(*) as c FROM prompt_likes WHERE prompt_id = ?',
    [promptId],
  ))?.c ?? 0;
  return { liked: !existing, count };
}

export async function getLikeCount(promptId: number): Promise<number> {
  await ensureLikesTable();
  return (
    (await queryOne<{ c: number }>(
      'SELECT COUNT(*) as c FROM prompt_likes WHERE prompt_id = ?',
      [promptId],
    ))?.c ?? 0
  );
}

export async function userLikesSet(
  promptIds: number[],
  userId: number,
): Promise<Set<number>> {
  if (!promptIds.length) return new Set();
  await ensureLikesTable();
  const placeholders = promptIds.map(() => '?').join(',');
  const rows = await queryAll<{ prompt_id: number }>(
    `SELECT prompt_id FROM prompt_likes WHERE user_id = ? AND prompt_id IN (${placeholders})`,
    [userId, ...promptIds],
  );
  return new Set(rows.map((r) => r.prompt_id));
}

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

export async function listTrending(limit = 12): Promise<TrendingPrompt[]> {
  await ensureLikesTable();
  return await queryAll<TrendingPrompt>(
    `SELECT p.id, p.slug, p.original, p.enhanced, p.quality, p.view_count,
            COALESCE(lc.cnt, 0) as like_count, u.email, p.created_at
     FROM prompts p
     JOIN users u ON u.id = p.user_id
     LEFT JOIN (SELECT prompt_id, COUNT(*) as cnt FROM prompt_likes GROUP BY prompt_id) lc
       ON lc.prompt_id = p.id
     WHERE p.is_public = 1
     ORDER BY (p.view_count * 1.0 + lc.cnt * 3.0) DESC, p.created_at DESC
     LIMIT ?`,
    [limit],
  );
}
