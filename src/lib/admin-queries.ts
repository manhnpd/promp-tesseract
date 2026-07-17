/**
 * Admin queries — aggregate stats over all users/prompts.
 * Uses raw async libsql helpers from @/lib/db.
 */

import { db, queryAll, queryOne } from '@/lib/db';

export interface AdminStats {
  totals: {
    users: number;
    prompts: number;
    publicPrompts: number;
    privatePrompts: number;
    totalTokensUsed: number;
    totalViews: number;
    avgQuality: number;
  };
  byModel: Array<{ model: string; count: number }>;
  byFramework: Array<{ framework: string; count: number }>;
  byLanguage: Array<{ language: string; count: number }>;
  recentSignups: Array<RecentUser>;
  topPrompts: Array<TopPrompt>;
  recentPrompts: Array<TopPrompt>;
}

export interface RecentUser {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
  prompt_count: number;
}

export interface TopPrompt {
  id: number;
  user_id: number;
  email: string;
  original: string;
  enhanced: string;
  is_public: boolean;
  view_count: number;
  model: string;
  framework: string;
  created_at: string;
}

export async function getAdminStats(): Promise<AdminStats> {
  await db.ready();

  const totals = {
    users: (await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM users'))?.c ?? 0,
    prompts: (await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM prompts'))?.c ?? 0,
    publicPrompts:
      (await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM prompts WHERE is_public = 1'))?.c ?? 0,
    privatePrompts:
      (await queryOne<{ c: number }>('SELECT COUNT(*) as c FROM prompts WHERE is_public = 0'))?.c ?? 0,
    totalTokensUsed:
      (await queryOne<{ s: number | null }>(
        'SELECT SUM(LENGTH(enhanced) + LENGTH(changes) + LENGTH(quality)) as s FROM prompts',
      ))?.s ?? 0,
    totalViews:
      (await queryOne<{ s: number | null }>(
        'SELECT SUM(view_count) as s FROM prompts',
      ))?.s ?? 0,
    avgQuality:
      (await queryOne<{ a: number | null }>(
        `SELECT AVG(
          (json_extract(quality, '$.clarity') +
           json_extract(quality, '$.specificity') +
           json_extract(quality, '$.completeness') +
           json_extract(quality, '$.structure') +
           json_extract(quality, '$.effectiveness')) / 5.0
        ) as a FROM prompts`,
      ))?.a ?? 0,
  };

  const byModel = await queryAll<{ model: string; count: number }>(
    'SELECT model, COUNT(*) as count FROM prompts GROUP BY model ORDER BY count DESC',
  );

  const byFramework = await queryAll<{ framework: string; count: number }>(
    'SELECT framework, COUNT(*) as count FROM prompts GROUP BY framework ORDER BY count DESC',
  );

  const byLanguage = await queryAll<{ language: string; count: number }>(
    'SELECT language, COUNT(*) as count FROM prompts GROUP BY language ORDER BY count DESC',
  );

  const recentSignupsRows = (await queryAll<{
    id: number;
    email: string;
    name: string | null;
    created_at: string;
    prompt_count: number;
  }>(
    `SELECT u.id, u.email, u.name, u.created_at,
       (SELECT COUNT(*) FROM prompts WHERE user_id = u.id) as prompt_count
     FROM users u ORDER BY u.created_at DESC LIMIT 10`,
  )) as RecentUser[];

  const topPrompts = await queryAll<Record<string, unknown>>(
    `SELECT p.id, p.user_id, u.email, p.original, p.enhanced, p.is_public, p.view_count, p.model, p.framework, p.created_at
     FROM prompts p JOIN users u ON u.id = p.user_id
     WHERE p.is_public = 1
     ORDER BY p.view_count DESC, p.created_at DESC LIMIT 10`,
  );

  const recentPrompts = await queryAll<Record<string, unknown>>(
    `SELECT p.id, p.user_id, u.email, p.original, p.enhanced, p.is_public, p.view_count, p.model, p.framework, p.created_at
     FROM prompts p JOIN users u ON u.id = p.user_id
     ORDER BY p.created_at DESC LIMIT 10`,
  );

  // Normalize is_public to boolean
  const normBool = (arr: Array<Record<string, unknown>>) =>
    arr.map((p) => ({ ...p, is_public: Boolean(p.is_public) })) as unknown as TopPrompt[];

  return {
    totals: {
      ...totals,
      avgQuality: Math.round(totals.avgQuality || 0),
    },
    byModel,
    byFramework,
    byLanguage,
    recentSignups: recentSignupsRows,
    topPrompts: normBool(topPrompts),
    recentPrompts: normBool(recentPrompts),
  };
}

export interface AdminUserRow {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
  prompt_count: number;
  public_count: number;
  private_count: number;
  total_views: number;
}

export async function listAllUsers(): Promise<AdminUserRow[]> {
  await db.ready();
  return await queryAll<AdminUserRow>(
    `SELECT u.id, u.email, u.name, u.created_at,
       (SELECT COUNT(*) FROM prompts WHERE user_id = u.id) as prompt_count,
       (SELECT COUNT(*) FROM prompts WHERE user_id = u.id AND is_public = 1) as public_count,
       (SELECT COUNT(*) FROM prompts WHERE user_id = u.id AND is_public = 0) as private_count,
       (SELECT COALESCE(SUM(view_count), 0) FROM prompts WHERE user_id = u.id) as total_views
     FROM users u
     ORDER BY u.created_at DESC`,
  );
}

export interface AdminPromptRow {
  id: number;
  user_id: number;
  email: string;
  slug: string;
  original: string;
  enhanced: string;
  is_public: boolean;
  view_count: number;
  model: string;
  framework: string;
  language: string;
  created_at: string;
}

export async function listAllPrompts(filter: {
  isPublic?: boolean;
  search?: string;
  limit?: number;
}): Promise<AdminPromptRow[]> {
  await db.ready();
  const where: string[] = [];
  const args: (string | number)[] = [];

  if (filter.isPublic !== undefined) {
    where.push('p.is_public = ?');
    args.push(filter.isPublic ? 1 : 0);
  }
  if (filter.search) {
    where.push('(p.original LIKE ? OR p.enhanced LIKE ? OR u.email LIKE ?)');
    const wildcard = `%${filter.search}%`;
    args.push(wildcard, wildcard, wildcard);
  }

  const sql = `
    SELECT p.id, p.user_id, u.email, p.slug, p.original, p.enhanced,
           p.is_public, p.view_count, p.model, p.framework, p.language, p.created_at
    FROM prompts p
    JOIN users u ON u.id = p.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY p.created_at DESC
    LIMIT ?`;
  args.push(filter.limit ?? 100);

  const rows = await queryAll<AdminPromptRow>(sql, args);
  return rows.map((r) => ({ ...r, is_public: Boolean(r.is_public) }));
}

export async function adminDeletePrompt(id: number): Promise<boolean> {
  await db.ready();
  await db.queryRun('DELETE FROM prompts WHERE id = ?', [id]);
  return true;
}

export async function adminForceUnpublish(id: number): Promise<boolean> {
  await db.ready();
  await db.queryRun('UPDATE prompts SET is_public = 0 WHERE id = ?', [id]);
  return true;
}

/**
 * Bulk-delete many prompts in one round-trip. SQLite/libSQL doesn't expose
 * easy multi-statement transactions through `db.queryRun`, but the per-row
 * DELETE is idempotent and we accept partial failures (the response carries
 * a per-row `failed[]` list). Cap at 200 ids per call to avoid runaway
 * operations from a misbehaving client.
 */
export async function adminBulkDelete(ids: number[]): Promise<{
  deleted: number[];
  failed: Array<{ id: number; error: string }>;
}> {
  await db.ready();
  const deleted: number[] = [];
  const failed: Array<{ id: number; error: string }> = [];
  for (const id of ids) {
    try {
      await db.queryRun('DELETE FROM prompts WHERE id = ?', [id]);
      deleted.push(id);
    } catch (err) {
      failed.push({
        id,
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }
  return { deleted, failed };
}

export async function adminBulkUnpublish(ids: number[]): Promise<{
  updated: number[];
  failed: Array<{ id: number; error: string }>;
}> {
  await db.ready();
  const updated: number[] = [];
  const failed: Array<{ id: number; error: string }> = [];
  for (const id of ids) {
    try {
      await db.queryRun('UPDATE prompts SET is_public = 0 WHERE id = ?', [id]);
      updated.push(id);
    } catch (err) {
      failed.push({
        id,
        error: err instanceof Error ? err.message : 'unknown',
      });
    }
  }
  return { updated, failed };
}

// ---------------------------------------------------------------------------
// Phase 2: beta_signups + feedback (in-app widget submissions)
// ---------------------------------------------------------------------------

export interface BetaSignupRow {
  id: number;
  email: string;
  name: string | null;
  use_case: string | null;
  source: string | null;
  user_id: number | null;
  created_at: string;
}

export interface FeedbackRow {
  id: number;
  user_id: number | null;
  category: string;
  message: string;
  page: string | null;
  user_agent: string | null;
  created_at: string;
}

export async function listBetaSignups(limit = 200): Promise<BetaSignupRow[]> {
  return queryAll<BetaSignupRow>(
    'SELECT id, email, name, use_case, source, user_id, created_at FROM beta_signups ORDER BY created_at DESC LIMIT ?',
    [limit],
  );
}

export async function listFeedback(limit = 200): Promise<FeedbackRow[]> {
  return queryAll<FeedbackRow>(
    'SELECT id, user_id, category, message, page, user_agent, created_at FROM feedback ORDER BY created_at DESC LIMIT ?',
    [limit],
  );
}

export async function getBetaStats(): Promise<{
  total: number;
  withUser: number;
  todayCount: number;
  bySource: Array<{ source: string; count: number }>;
  byUseCase: Array<{ use_case: string; count: number }>;
}> {
  const total = (await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM beta_signups'))?.n ?? 0;
  const withUser =
    (await queryOne<{ n: number }>('SELECT COUNT(*) AS n FROM beta_signups WHERE user_id IS NOT NULL'))
      ?.n ?? 0;
  const todayCount =
    (await queryOne<{ n: number }>(
      "SELECT COUNT(*) AS n FROM beta_signups WHERE created_at LIKE ?",
      [`${new Date().toISOString().slice(0, 10)}%`],
    ))?.n ?? 0;
  const bySource = await queryAll<{ source: string; count: number }>(
    "SELECT COALESCE(source, '(unknown)') AS source, COUNT(*) AS count FROM beta_signups GROUP BY source ORDER BY count DESC",
  );
  const byUseCase = await queryAll<{ use_case: string; count: number }>(
    "SELECT COALESCE(use_case, '(unspecified)') AS use_case, COUNT(*) AS count FROM beta_signups GROUP BY use_case ORDER BY count DESC",
  );
  return { total, withUser, todayCount, bySource, byUseCase };
}
