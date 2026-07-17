/**
 * Prompt repository — public gallery, private prompts, enhance results.
 *
 * Spec §7.1 / §7.2.
 *
 * ⚠️ Postgres-only — uses getPgClient() + Drizzle schema.pg. With the
 * default SQLite dialect, these functions throw "POSTGRES_URL is
 * required" at runtime. The canonical SQLite path for prompts is
 * src/lib/data.ts (dataSavePrompt / dataListMyPrompts / dataGetPrompt /
 * dataUpdatePrompt). New callers should use the data.ts path; this
 * repo file exists for the planned v2 PG port (see src/lib/db/index.ts).
 *
 * Critical #10 — the two parallel implementations are a known debt.
 * Consolidation is tracked separately; the priority right now is to
 * keep both paths compiling and to ensure callers reach the SQLite
 * path on the default dialect.
 */
import { eq, and, desc, isNull, sql } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { prompts } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type Prompt = InferSelectModel<typeof prompts>;
type NewPrompt = InferInsertModel<typeof prompts>;

export interface PublicPromptSummary {
  id: bigint;
  userId: string;
  slug: string;
  enhanced: string;
  model: string;
  framework: string;
  language: string;
  viewCount: number;
  createdAt: string;
}

type PublicPromptRow = {
  id: bigint;
  userId: string;
  slug: string;
  enhanced: string;
  model: string;
  framework: string;
  language: string;
  viewCount: number;
  createdAt: string;
};

function toPublic(p: PublicPromptRow): PublicPromptSummary {
  return {
    id: p.id,
    userId: p.userId,
    slug: p.slug,
    enhanced: p.enhanced,
    model: p.model,
    framework: p.framework,
    language: p.language,
    viewCount: p.viewCount,
    createdAt: p.createdAt,
  };
}

export async function listPublicPrompts(limit = 60): Promise<PublicPromptSummary[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select({
        id: prompts.id,
        userId: prompts.userId,
        slug: prompts.slug,
        enhanced: prompts.enhanced,
        model: prompts.model,
        framework: prompts.framework,
        language: prompts.language,
        viewCount: prompts.viewCount,
        createdAt: prompts.createdAt,
      })
      .from(prompts)
      .where(and(eq(prompts.isPublic, true), isNull(prompts.deletedAt)))
      .orderBy(desc(prompts.createdAt))
      .limit(limit);
    return rows.map(toPublic);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listMyPrompts(userId: string, limit = 60): Promise<Prompt[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(prompts)
      .where(and(eq(prompts.userId, userId), isNull(prompts.deletedAt)))
      .orderBy(desc(prompts.createdAt))
      .limit(limit);
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getPromptById(id: bigint): Promise<Prompt | null> {
  try {
    const db = getPgClient();
    const rows = await db.select().from(prompts).where(eq(prompts.id, id)).limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getPromptBySlug(slug: string): Promise<Prompt | null> {
  try {
    const db = getPgClient();
    const rows = await db.select().from(prompts).where(eq(prompts.slug, slug)).limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function saveEnhanceResult(input: NewPrompt): Promise<Prompt> {
  try {
    const db = getPgClient();
    const [row] = await db.insert(prompts).values(input).returning();
    if (!row) throw new RepoError('unknown', 'insert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err, 'conflict');
  }
}

export async function incrementViewCount(id: bigint): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .update(prompts)
      .set({ viewCount: sql`${prompts.viewCount} + 1` })
      .where(eq(prompts.id, id));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function softDeletePrompt(id: bigint, userId: string): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .update(prompts)
      .set({ deletedAt: sql`now()` })
      .where(and(eq(prompts.id, id), eq(prompts.userId, userId)));
  } catch (err) {
    throw asRepoError(err);
  }
}
