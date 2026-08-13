/**
 * Templates analytics repository — server-side reads + writes for
 * `template_uses` and `template_favorites`.
 *
 * Phase A (sub-task #1e.2): Drizzle port of the legacy
 * `src/lib/templates-analytics.ts` raw-SQL functions. Public API is
 * preserved 1:1 so existing callers (templates routes, dashboard
 * widgets) keep working.
 *
 * The client-side `trackUse` fire-and-forget fetch lives in
 * `src/lib/templates-analytics-client.ts` — unchanged, it doesn't
 * touch the DB.
 */
import { and, eq, gte, sql, desc, inArray } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { templateUses, templateFavorites } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Re-exports — keep the public surface area identical.
// ───────────────────────────────────────────────────────────────────────
export type { UseAction } from '@/lib/templates-analytics-client';
export { trackUse } from '@/lib/templates-analytics-client';

// ───────────────────────────────────────────────────────────────────────
//  Helpers
// ───────────────────────────────────────────────────────────────────────

/**
 * Build the SQLite-compatible 'YYYY-MM-DD HH:MM:SS' cutoff string for
 * a given number of days back. We do the date math in JS (portable
 * across libSQL / Turso) and only compare against the SQLite TEXT
 * representation of created_at. The Drizzle `text` column stores the
 * legacy value verbatim (datetime('now') without 'T' / 'Z').
 */
function cutoffDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}

// ───────────────────────────────────────────────────────────────────────
//  Popularity / recent reads
// ───────────────────────────────────────────────────────────────────────

/**
 * 0-100 popularity score from `template_uses`.
 * Formula (spec §Stage D):
 *   score = min(100, 7d_uses * 10 + 30d_views * 2)
 */
export async function getPopularity(templateId: string): Promise<number> {
  const db = getSqliteClient();
  try {
    const cutoff7d = cutoffDaysAgo(7);
    const cutoff30d = cutoffDaysAgo(30);

    const uses7dRow = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(templateUses)
      .where(
        and(
          eq(templateUses.templateId, templateId),
          eq(templateUses.action, 'use'),
          gte(templateUses.createdAt, cutoff7d),
        ),
      );
    const views30dRow = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(templateUses)
      .where(
        and(
          eq(templateUses.templateId, templateId),
          eq(templateUses.action, 'view'),
          gte(templateUses.createdAt, cutoff30d),
        ),
      );

    const uses7d = Number(uses7dRow[0]?.c ?? 0);
    const views30d = Number(views30dRow[0]?.c ?? 0);

    const score = Math.min(100, uses7d * 10 + views30d * 2);
    return Math.max(0, score);
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Recently used templates — server-side mirror of the localStorage list.
 * Returns template_id strings, newest first, capped at `limit`.
 */
export async function getRecent(limit = 10): Promise<string[]> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({ templateId: templateUses.templateId })
      .from(templateUses)
      .where(eq(templateUses.action, 'use'))
      .groupBy(templateUses.templateId)
      .orderBy(desc(sql`MAX(${templateUses.createdAt})`))
      .limit(limit);
    return rows.map((r) => r.templateId);
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Returns the templates the given user has favorited. Empty array
 * if the user is unauthenticated or has no favorites.
 */
export async function getFavoritedByUser(
  userId: number | null | undefined,
): Promise<string[]> {
  if (!userId || !Number.isFinite(userId)) return [];
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({ templateId: templateFavorites.templateId })
      .from(templateFavorites)
      .where(eq(templateFavorites.userId, Number(userId)))
      .orderBy(desc(templateFavorites.createdAt));
    return rows.map((r) => r.templateId);
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Top-N templates by total use+copy events in the last 7 days.
 * Used by the home dashboard "Popular this week" section.
 */
export async function getPopularThisWeek(
  limit = 5,
): Promise<Array<{ id: string; uses: number }>> {
  const db = getSqliteClient();
  try {
    const cutoff = cutoffDaysAgo(7);
    const rows = await db
      .select({
        templateId: templateUses.templateId,
        uses: sql<number>`COUNT(*)`.as('uses'),
      })
      .from(templateUses)
      .where(
        and(
          inArray(templateUses.action, ['use', 'copy']),
          gte(templateUses.createdAt, cutoff),
        ),
      )
      .groupBy(templateUses.templateId)
      .orderBy(desc(sql`uses`))
      .limit(limit);
    return rows.map((r) => ({ id: r.templateId, uses: Number(r.uses ?? 0) }));
  } catch (err) {
    throw asRepoError(err);
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Favorites CRUD
// ───────────────────────────────────────────────────────────────────────

export async function addFavorite(userId: number, templateId: string): Promise<void> {
  const db = getSqliteClient();
  try {
    // onConflictDoNothing replaces the legacy `INSERT OR IGNORE` —
    // the PK (user_id, template_id) makes the operation idempotent.
    await db
      .insert(templateFavorites)
      .values({ userId: Number(userId), templateId })
      .onConflictDoNothing();
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function removeFavorite(userId: number, templateId: string): Promise<void> {
  const db = getSqliteClient();
  try {
    await db
      .delete(templateFavorites)
      .where(
        and(
          eq(templateFavorites.userId, Number(userId)),
          eq(templateFavorites.templateId, templateId),
        ),
      );
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function isFavorited(userId: number, templateId: string): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const row = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(templateFavorites)
      .where(
        and(
          eq(templateFavorites.userId, Number(userId)),
          eq(templateFavorites.templateId, templateId),
        ),
      );
    return Number(row[0]?.c ?? 0) > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Usage recorder (called from the API route, not from the client)
// ───────────────────────────────────────────────────────────────────────

export async function recordUse(
  templateId: string,
  action: 'view' | 'use' | 'copy',
  userId: number | null,
): Promise<void> {
  const db = getSqliteClient();
  try {
    await db.insert(templateUses).values({
      userId: userId ? Number(userId) : null,
      templateId,
      action,
    });
  } catch (err) {
    throw asRepoError(err);
  }
}
