/**
 * Template repository — template usage analytics and favorites.
 *
 * Note: template *metadata* (title, body, category) is served from
 * src/data/templates.ts (in-memory), not the DB. This repo covers the
 * persisted analytics and user-specific state.
 *
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, and, desc, sql } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { templateUses, templateFavorites } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type TemplateUse = InferSelectModel<typeof templateUses>;
type TemplateFavorite = InferSelectModel<typeof templateFavorites>;
export type TemplateAction = 'view' | 'use' | 'copy';

export async function recordUse(
  templateId: string,
  action: TemplateAction,
  userId?: string | null,
): Promise<void> {
  try {
    const db = getPgClient();
    await db.insert(templateUses).values({
      templateId,
      action,
      userId: userId ?? null,
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getRecentUses(
  templateId: string,
  limit = 20,
): Promise<TemplateUse[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(templateUses)
      .where(eq(templateUses.templateId, templateId))
      .orderBy(desc(templateUses.createdAt))
      .limit(limit);
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function addFavorite(
  userId: string,
  templateId: string,
): Promise<TemplateFavorite> {
  try {
    const db = getPgClient();
    const [row] = await db
      .insert(templateFavorites)
      .values({ userId, templateId })
      .onConflictDoNothing({
        target: [templateFavorites.userId, templateFavorites.templateId],
      })
      .returning();
    if (!row) {
      // Already favorited — return existing.
      const existing = await db
        .select()
        .from(templateFavorites)
        .where(
          and(
            eq(templateFavorites.userId, userId),
            eq(templateFavorites.templateId, templateId),
          ),
        )
        .limit(1);
      if (!existing[0]) throw new RepoError('unknown', 'favorite not found after upsert');
      return existing[0];
    }
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function removeFavorite(
  userId: string,
  templateId: string,
): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .delete(templateFavorites)
      .where(
        and(
          eq(templateFavorites.userId, userId),
          eq(templateFavorites.templateId, templateId),
        ),
      );
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listFavorites(
  userId: string,
  limit = 60,
): Promise<TemplateFavorite[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(templateFavorites)
      .where(eq(templateFavorites.userId, userId))
      .orderBy(desc(templateFavorites.createdAt))
      .limit(limit);
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}
