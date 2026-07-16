/**
 * Server-only analytics helpers — reads/writes to `template_uses` and
 * `template_favorites` via libSQL.
 *
 * The client-side `trackUse` POST shim lives in `templates-analytics.ts`
 * (no `server-only` import so it can be bundled into the client).
 */
import 'server-only';
import { db, queryAll, queryOne, queryRun } from '@/lib/db';

export type { UseAction } from '@/lib/templates-analytics';

/* ------------------------------------------------------------------ */
/*  Popularity + Recent                                                */
/* ------------------------------------------------------------------ */

interface UseRow {
  template_id: string;
  c: number;
}

/**
 * 0-100 popularity score from `template_uses`.
 *   score = min(100, 7d_uses * 10 + 30d_views * 2)
 *   with a floor at 0 so empty data does not pull the score negative.
 */
export async function getPopularity(templateId: string): Promise<number> {
  await db.ready();
  const now = Date.now();
  const cutoff7d = new Date(now - 7 * 86400_000).toISOString().slice(0, 19).replace('T', ' ');
  const cutoff30d = new Date(now - 30 * 86400_000).toISOString().slice(0, 19).replace('T', ' ');

  const uses7d =
    (await queryOne<{ c: number | null }>(
      "SELECT COUNT(*) as c FROM template_uses WHERE template_id = ? AND action = 'use' AND created_at >= ?",
      [templateId, cutoff7d],
    ))?.c ?? 0;
  const views30d =
    (await queryOne<{ c: number | null }>(
      "SELECT COUNT(*) as c FROM template_uses WHERE template_id = ? AND action = 'view' AND created_at >= ?",
      [templateId, cutoff30d],
    ))?.c ?? 0;

  const score = Math.min(100, uses7d * 10 + views30d * 2);
  return Math.max(0, score);
}

export async function getRecent(limit = 10): Promise<string[]> {
  await db.ready();
  const rows = await queryAll<{ template_id: string }>(
    "SELECT template_id FROM template_uses WHERE action = 'use' GROUP BY template_id ORDER BY MAX(created_at) DESC LIMIT ?",
    [limit],
  );
  return rows.map((r) => r.template_id);
}

export async function getFavoritedByUser(
  userId: number | null | undefined,
): Promise<string[]> {
  if (!userId || !Number.isFinite(userId)) return [];
  await db.ready();
  const rows = await queryAll<{ template_id: string }>(
    'SELECT template_id FROM template_favorites WHERE user_id = ? ORDER BY created_at DESC',
    [Number(userId)],
  );
  return rows.map((r) => r.template_id);
}

export async function getPopularThisWeek(
  limit = 5,
): Promise<Array<{ id: string; uses: number }>> {
  await db.ready();
  const cutoff = new Date(Date.now() - 7 * 86400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
  const rows = await queryAll<UseRow>(
    `SELECT template_id, COUNT(*) as c
       FROM template_uses
      WHERE action IN ('use', 'copy') AND created_at >= ?
   GROUP BY template_id
   ORDER BY c DESC
      LIMIT ?`,
    [cutoff, limit],
  );
  return rows.map((r) => ({ id: r.template_id, uses: Number(r.c ?? 0) }));
}

/* ------------------------------------------------------------------ */
/*  Favorites                                                          */
/* ------------------------------------------------------------------ */

export async function addFavorite(userId: number, templateId: string): Promise<void> {
  await db.ready();
  await queryRun(
    'INSERT OR IGNORE INTO template_favorites (user_id, template_id) VALUES (?, ?)',
    [Number(userId), templateId],
  );
}

export async function removeFavorite(
  userId: number,
  templateId: string,
): Promise<void> {
  await db.ready();
  await queryRun(
    'DELETE FROM template_favorites WHERE user_id = ? AND template_id = ?',
    [Number(userId), templateId],
  );
}

export async function isFavorited(
  userId: number,
  templateId: string,
): Promise<boolean> {
  await db.ready();
  const row = await queryOne<{ c: number | null }>(
    'SELECT COUNT(*) as c FROM template_favorites WHERE user_id = ? AND template_id = ?',
    [Number(userId), templateId],
  );
  return (row?.c ?? 0) > 0;
}

/* ------------------------------------------------------------------ */
/*  Usage recorder (called from API route)                             */
/* ------------------------------------------------------------------ */

export async function recordUse(
  templateId: string,
  action: 'view' | 'use' | 'copy',
  userId: number | null,
): Promise<void> {
  await db.ready();
  await queryRun(
    'INSERT INTO template_uses (user_id, template_id, action) VALUES (?, ?, ?)',
    [userId ? Number(userId) : null, templateId, action],
  );
}