/**
 * Admin queries — aggregate stats over all users/prompts.
 * Migrated from raw libSQL to Drizzle (1g.F batch 4).
 */

import { eq, sql, desc, count, countDistinct, sum, and, like, or } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users as usersTable,
  prompts as promptsTable,
  betaSignups,
  feedback as feedbackTable,
} from '@/lib/drizzle/schema.sqlite';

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
  const dbClient = getSqliteClient();

  const [usersCount, promptsCount, publicCount, privateCount, tokensRow, viewsRow, avgRow] =
    await Promise.all([
      dbClient.select({ c: count().as('c') }).from(usersTable),
      dbClient.select({ c: count().as('c') }).from(promptsTable),
      dbClient
        .select({ c: count().as('c') })
        .from(promptsTable)
        .where(eq(promptsTable.isPublic, true)),
      dbClient
        .select({ c: count().as('c') })
        .from(promptsTable)
        .where(eq(promptsTable.isPublic, false)),
      dbClient
        .select({
          s: sql<number>`SUM(LENGTH(${promptsTable.enhanced}) + LENGTH(${promptsTable.changes}) + LENGTH(${promptsTable.quality}))`.as('s'),
        })
        .from(promptsTable),
      dbClient.select({ s: sum(promptsTable.viewCount).as('s') }).from(promptsTable),
      dbClient
        .select({
          a: sql<number>`AVG((json_extract(${promptsTable.quality}, '$.clarity') + json_extract(${promptsTable.quality}, '$.specificity') + json_extract(${promptsTable.quality}, '$.completeness') + json_extract(${promptsTable.quality}, '$.structure') + json_extract(${promptsTable.quality}, '$.effectiveness')) / 5.0`.as('a'),
        })
        .from(promptsTable),
    ]);

  const totals = {
    users: Number(usersCount[0]?.c ?? 0),
    prompts: Number(promptsCount[0]?.c ?? 0),
    publicPrompts: Number(publicCount[0]?.c ?? 0),
    privatePrompts: Number(privateCount[0]?.c ?? 0),
    totalTokensUsed: Number(tokensRow[0]?.s ?? 0),
    totalViews: Number(viewsRow[0]?.s ?? 0),
    avgQuality: Number(avgRow[0]?.a ?? 0),
  };

  const [byModel, byFramework, byLanguage] = await Promise.all([
    dbClient
      .select({ model: promptsTable.model, count: count().as('count') })
      .from(promptsTable)
      .groupBy(promptsTable.model)
      .orderBy(desc(count())),
    dbClient
      .select({ framework: promptsTable.framework, count: count().as('count') })
      .from(promptsTable)
      .groupBy(promptsTable.framework)
      .orderBy(desc(count())),
    dbClient
      .select({ language: promptsTable.language, count: count().as('count') })
      .from(promptsTable)
      .groupBy(promptsTable.language)
      .orderBy(desc(count())),
  ]);

  const recentSignupsRowsRaw = await dbClient
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      created_at: usersTable.createdAt,
      prompt_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${usersTable.id})`.as('prompt_count'),
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt))
    .limit(10);
  const recentSignups: RecentUser[] = recentSignupsRowsRaw.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    created_at: r.created_at ?? '',
    prompt_count: Number(r.prompt_count ?? 0),
  }));

  const [topPromptsRaw, recentPromptsRaw] = await Promise.all([
    dbClient
      .select({
        id: promptsTable.id,
        user_id: promptsTable.userId,
        email: usersTable.email,
        original: promptsTable.original,
        enhanced: promptsTable.enhanced,
        is_public: promptsTable.isPublic,
        view_count: promptsTable.viewCount,
        model: promptsTable.model,
        framework: promptsTable.framework,
        created_at: promptsTable.createdAt,
      })
      .from(promptsTable)
      .innerJoin(usersTable, eq(usersTable.id, promptsTable.userId))
      .where(eq(promptsTable.isPublic, true))
      .orderBy(desc(promptsTable.viewCount), desc(promptsTable.createdAt))
      .limit(10),
    dbClient
      .select({
        id: promptsTable.id,
        user_id: promptsTable.userId,
        email: usersTable.email,
        original: promptsTable.original,
        enhanced: promptsTable.enhanced,
        is_public: promptsTable.isPublic,
        view_count: promptsTable.viewCount,
        model: promptsTable.model,
        framework: promptsTable.framework,
        created_at: promptsTable.createdAt,
      })
      .from(promptsTable)
      .innerJoin(usersTable, eq(usersTable.id, promptsTable.userId))
      .orderBy(desc(promptsTable.createdAt))
      .limit(10),
  ]);

  // Normalize is_public to boolean
  const normBool = (arr: typeof topPromptsRaw): TopPrompt[] =>
    arr.map((p) => ({
      ...p,
      is_public: Boolean(p.is_public),
      created_at: p.created_at ?? '',
    }));

  return {
    totals: {
      ...totals,
      avgQuality: Math.round(totals.avgQuality || 0),
    },
    byModel: byModel.map((r) => ({ model: r.model, count: Number(r.count) })),
    byFramework: byFramework.map((r) => ({ framework: r.framework, count: Number(r.count) })),
    byLanguage: byLanguage.map((r) => ({ language: r.language, count: Number(r.count) })),
    recentSignups,
    topPrompts: normBool(topPromptsRaw),
    recentPrompts: normBool(recentPromptsRaw),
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
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      created_at: usersTable.createdAt,
      prompt_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${usersTable.id})`.as('prompt_count'),
      public_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${usersTable.id} AND ${promptsTable.isPublic} = 1)`.as('public_count'),
      private_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${usersTable.id} AND ${promptsTable.isPublic} = 0)`.as('private_count'),
      total_views: sql<number>`(SELECT COALESCE(SUM(${promptsTable.viewCount}), 0) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${usersTable.id})`.as('total_views'),
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    created_at: r.created_at ?? '',
    prompt_count: Number(r.prompt_count ?? 0),
    public_count: Number(r.public_count ?? 0),
    private_count: Number(r.private_count ?? 0),
    total_views: Number(r.total_views ?? 0),
  }));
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
  const dbClient = getSqliteClient();
  const conditions = [];
  if (filter.isPublic !== undefined) {
    conditions.push(eq(promptsTable.isPublic, filter.isPublic));
  }
  if (filter.search) {
    const wildcard = `%${filter.search}%`;
    conditions.push(
      or(
        like(promptsTable.original, wildcard),
        like(promptsTable.enhanced, wildcard),
        like(usersTable.email, wildcard),
      ),
    );
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await dbClient
    .select({
      id: promptsTable.id,
      user_id: promptsTable.userId,
      email: usersTable.email,
      slug: promptsTable.slug,
      original: promptsTable.original,
      enhanced: promptsTable.enhanced,
      is_public: promptsTable.isPublic,
      view_count: promptsTable.viewCount,
      model: promptsTable.model,
      framework: promptsTable.framework,
      language: promptsTable.language,
      created_at: promptsTable.createdAt,
    })
    .from(promptsTable)
    .innerJoin(usersTable, eq(usersTable.id, promptsTable.userId))
    .where(where)
    .orderBy(desc(promptsTable.createdAt))
    .limit(filter.limit ?? 100);
  return rows.map((r) => ({
    ...r,
    created_at: r.created_at ?? '',
    is_public: Boolean(r.is_public),
  }));
}

export async function adminDeletePrompt(id: number): Promise<boolean> {
  const dbClient = getSqliteClient();
  await dbClient.delete(promptsTable).where(eq(promptsTable.id, id));
  return true;
}

export async function adminForceUnpublish(id: number): Promise<boolean> {
  const dbClient = getSqliteClient();
  await dbClient
    .update(promptsTable)
    .set({ isPublic: false })
    .where(eq(promptsTable.id, id));
  return true;
}

/**
 * Bulk-delete many prompts. The per-row DELETE is idempotent and we
 * accept partial failures (the response carries a per-row `failed[]`
 * list). Cap at 200 ids per call to avoid runaway operations from a
 * misbehaving client.
 */
export async function adminBulkDelete(ids: number[]): Promise<{
  deleted: number[];
  failed: Array<{ id: number; error: string }>;
}> {
  const dbClient = getSqliteClient();
  const deleted: number[] = [];
  const failed: Array<{ id: number; error: string }> = [];
  for (const id of ids) {
    try {
      await dbClient.delete(promptsTable).where(eq(promptsTable.id, id));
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
  const dbClient = getSqliteClient();
  const updated: number[] = [];
  const failed: Array<{ id: number; error: string }> = [];
  for (const id of ids) {
    try {
      await dbClient
        .update(promptsTable)
        .set({ isPublic: false })
        .where(eq(promptsTable.id, id));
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
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({
      id: betaSignups.id,
      email: betaSignups.email,
      name: betaSignups.name,
      use_case: betaSignups.useCase,
      source: betaSignups.source,
      user_id: betaSignups.userId,
      created_at: betaSignups.createdAt,
    })
    .from(betaSignups)
    .orderBy(desc(betaSignups.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name,
    use_case: r.use_case,
    source: r.source,
    user_id: r.user_id,
    created_at: r.created_at ?? '',
  }));
}

export async function listFeedback(limit = 200): Promise<FeedbackRow[]> {
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({
      id: feedbackTable.id,
      user_id: feedbackTable.userId,
      category: feedbackTable.category,
      message: feedbackTable.message,
      page: feedbackTable.page,
      user_agent: feedbackTable.userAgent,
      created_at: feedbackTable.createdAt,
    })
    .from(feedbackTable)
    .orderBy(desc(feedbackTable.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    user_id: r.user_id,
    category: r.category,
    message: r.message,
    page: r.page,
    user_agent: r.user_agent,
    created_at: r.created_at ?? '',
  }));
}

export async function getBetaStats(): Promise<{
  total: number;
  withUser: number;
  todayCount: number;
  bySource: Array<{ source: string; count: number }>;
  byUseCase: Array<{ use_case: string; count: number }>;
}> {
  const dbClient = getSqliteClient();
  const todayPrefix = `${new Date().toISOString().slice(0, 10)}%`;
  const [totalRows, withUserRows, todayRows, bySourceRows, byUseCaseRows] = await Promise.all([
    dbClient.select({ n: count().as('n') }).from(betaSignups),
    dbClient
      .select({ n: count().as('n') })
      .from(betaSignups)
      .where(sql`${betaSignups.userId} IS NOT NULL`),
    dbClient
      .select({ n: count().as('n') })
      .from(betaSignups)
      .where(like(betaSignups.createdAt, todayPrefix)),
    dbClient
      .select({
        source: sql<string>`COALESCE(${betaSignups.source}, '(unknown)')`.as('source'),
        count: count().as('count'),
      })
      .from(betaSignups)
      .groupBy(betaSignups.source)
      .orderBy(desc(count())),
    dbClient
      .select({
        use_case: sql<string>`COALESCE(${betaSignups.useCase}, '(unspecified)')`.as('use_case'),
        count: count().as('count'),
      })
      .from(betaSignups)
      .groupBy(betaSignups.useCase)
      .orderBy(desc(count())),
  ]);
  return {
    total: Number(totalRows[0]?.n ?? 0),
    withUser: Number(withUserRows[0]?.n ?? 0),
    todayCount: Number(todayRows[0]?.n ?? 0),
    bySource: bySourceRows.map((r) => ({ source: r.source, count: Number(r.count) })),
    byUseCase: byUseCaseRows.map((r) => ({ use_case: r.use_case, count: Number(r.count) })),
  };
}
