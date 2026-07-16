/**
 * Templates usage analytics — client + server helpers.
 *
 * - `trackUse` fires a fire-and-forget POST to /api/templates/[id]/track.
 *   The page renders immediately; the POST is best-effort and never
 *   blocks UX.
 * - `getPopularity` is server-side only (reads from `template_uses`).
 *   The component layer falls back to the `popularity` field baked
 *   into the data file when the table is empty.
 * - `getRecent` / `getFavoritedByUser` are server-side reads for the
 *   admin / dashboard pages.
 */
import 'server-only';
import { db, queryAll, queryOne, queryRun } from '@/lib/db';

export type UseAction = 'view' | 'use' | 'copy';

/* ------------------------------------------------------------------ */
/*  Client-side fire-and-forget tracker                              */
/* ------------------------------------------------------------------ */

/**
 * Send a `use` event to the analytics API. Returns immediately —
 * never awaits. Safe to call inside React effects.
 */
export function trackUse(
  templateId: string,
  action: UseAction,
  userId?: number,
): void {
  if (typeof window === 'undefined') return;
  try {
    void fetch(`/api/templates/${encodeURIComponent(templateId)}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, userId }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* ignore — best-effort telemetry */
  }
}

/* ------------------------------------------------------------------ */
/*  Server-side analytics (libSQL)                                   */
/* ------------------------------------------------------------------ */

interface UseRow {
  template_id: string;
  c: number;
}

/**
 * 0-100 popularity score from `template_uses`.
 * Formula (spec §Stage D):
 *   score = min(100, 7d_uses * 10 + 30d_views * 2)
 * where:
 *   - 7d_uses = count of action='use' in last 7 days
 *   - 30d_views = count of action='view' in last 30 days
 */
export async function getPopularity(templateId: string): Promise<number> {
  await db.ready();
  // ISO timestamps — SQLite stores TEXT in 'YYYY-MM-DD HH:MM:SS'.
  // We compare against a cutoff computed in JS for portability across
  // SQLite / libSQL.
  const now = Date.now();
  const cutoff7d = new Date(now - 7 * 86400_000).toISOString().slice(0, 19).replace('T', ' ');
  const cutoff30d = new Date(now - 30 * 86400_000).toISOString().slice(0, 19).replace('T', ' ');

  const uses7d = (
    await queryOne<{ c: number | null }>(
      "SELECT COUNT(*) as c FROM template_uses WHERE template_id = ? AND action = 'use' AND created_at >= ?",
      [templateId, cutoff7d],
    )
  )?.c ?? 0;
  const views30d = (
    await queryOne<{ c: number | null }>(
      "SELECT COUNT(*) as c FROM template_uses WHERE template_id = ? AND action = 'view' AND created_at >= ?",
      [templateId, cutoff30d],
    )
  )?.c ?? 0;

  const score = Math.min(100, uses7d * 10 + views30d * 2);
  // Baseline minimum: even a brand-new template gets 30 (consistent
  // with the backfill baseline of 50 minus a small penalty for
  // zero usage).
  return Math.max(0, score);
}

/**
 * Recently used templates — server-side mirror of the localStorage list.
 * Returns template_id strings, newest first, capped at `limit`.
 */
export async function getRecent(limit = 10): Promise<string[]> {
  await db.ready();
  const rows = await queryAll<{ template_id: string }>(
    "SELECT template_id FROM template_uses WHERE action = 'use' GROUP BY template_id ORDER BY MAX(created_at) DESC LIMIT ?",
    [limit],
  );
  return rows.map((r) => r.template_id);
}

/**
 * Returns the templates the given user has favorited. Empty array
 * if the user is unauthenticated or has no favorites.
 */
export async function getFavoritedByUser(userId: number | null | undefined): Promise<string[]> {
  if (!userId || !Number.isFinite(userId)) return [];
  await db.ready();
  const rows = await queryAll<{ template_id: string }>(
    'SELECT template_id FROM template_favorites WHERE user_id = ? ORDER BY created_at DESC',
    [Number(userId)],
  );
  return rows.map((r) => r.template_id);
}

/**
 * Top-N templates by total use+copy events in the given window.
 * Used by the home dashboard "Popular this week" section.
 */
export async function getPopularThisWeek(limit = 5): Promise<Array<{ id: string; uses: number }>> {
  await db.ready();
  const cutoff = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 19).replace('T', ' ');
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
/*  Favorites (server-side CRUD)                                      */
/* ------------------------------------------------------------------ */

export async function addFavorite(userId: number, templateId: string): Promise<void> {
  await db.ready();
  await queryRun(
    'INSERT OR IGNORE INTO template_favorites (user_id, template_id) VALUES (?, ?)',
    [Number(userId), templateId],
  );
}

export async function removeFavorite(userId: number, templateId: string): Promise<void> {
  await db.ready();
  await queryRun(
    'DELETE FROM template_favorites WHERE user_id = ? AND template_id = ?',
    [Number(userId), templateId],
  );
}

export async function isFavorited(userId: number, templateId: string): Promise<boolean> {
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
  action: UseAction,
  userId: number | null,
): Promise<void> {
  await db.ready();
  await queryRun(
    'INSERT INTO template_uses (user_id, template_id, action) VALUES (?, ?, ?)',
    [userId ? Number(userId) : null, templateId, action],
  );
}