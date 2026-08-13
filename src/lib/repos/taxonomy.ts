/**
 * Taxonomy repository — tags, folders, prompt_tags, prompt_likes.
 *
 * Phase A (sub-task #1e.1): Drizzle port of the legacy `src/lib/taxonomy.ts`
 * raw-SQL functions. Public API is preserved 1:1 so existing callers
 * don't need to change. The legacy file is now a thin re-export shim
 * from `./repos/taxonomy`.
 *
 * Pattern: pure async functions, errors wrapped as `RepoError` via
 * `asRepoError()` (see spec §7.2 rule 3). Domain errors (e.g. the
 * `forbidden` ownership check) are thrown as plain `Error` and bypass
 * the RepoError mapping — the API layer maps those to 403.
 */
import { eq, and, sql, inArray, isNotNull, isNull, desc, asc } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { tags, folders, promptTags, prompts } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Types — kept identical to the legacy taxonomy.ts so callers don't
//  need a type re-import.
// ───────────────────────────────────────────────────────────────────────
export interface Tag {
  id: number;
  user_id: number;
  slug: string;
  name: string;
  color: string;
  count?: number;
}

export interface Folder {
  id: number;
  user_id: number;
  name: string;
  slug: string;
  color: string;
  count?: number;
}

// ───────────────────────────────────────────────────────────────────────
//  Slugify — kept in lock-step with legacy taxonomy.ts:slugify().
//  Pure function, so we keep it as a local copy rather than importing
//  from the legacy file (which is going away in 1f).
// ───────────────────────────────────────────────────────────────────────
function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'item'
  );
}

// ───────────────────────────────────────────────────────────────────────
//  Tag operations
// ───────────────────────────────────────────────────────────────────────

/**
 * Create a tag for a user, or return the existing one if the slug
 * already exists for that user. Slug is derived from `name` via slugify.
 */
export async function createTag(
  userId: number,
  name: string,
  color = 'gray',
): Promise<Tag> {
  const db = getSqliteClient();
  const slug = slugify(name);
  try {
    const existing = await db
      .select({
        id: tags.id,
        userId: tags.userId,
        slug: tags.slug,
        name: tags.name,
        color: tags.color,
      })
      .from(tags)
      .where(and(eq(tags.userId, userId), eq(tags.slug, slug)))
      .limit(1);
    if (existing.length > 0) {
      const r = existing[0];
      return { id: r.id, user_id: r.userId, slug: r.slug, name: r.name, color: r.color ?? 'gray' };
    }
    const inserted = await db
      .insert(tags)
      .values({ userId, slug, name, color })
      .returning({
        id: tags.id,
        userId: tags.userId,
        slug: tags.slug,
        name: tags.name,
        color: tags.color,
      });
    const r = inserted[0];
    return { id: r.id, user_id: r.userId, slug: r.slug, name: r.name, color: r.color ?? 'gray' };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * List all tags for a user, ordered by usage count (desc) then name.
 * Includes a `count` field with the number of prompts that have each tag.
 */
export async function listTags(userId: number): Promise<Tag[]> {
  const db = getSqliteClient();
  try {
    // LEFT JOIN with COUNT, GROUP BY tag, ORDER BY count DESC.
    // Drizzle's count() returns a string in SQLite (BIGINT represented
    // as text), so we cast in SQL.
    const rows = await db
      .select({
        id: tags.id,
        userId: tags.userId,
        slug: tags.slug,
        name: tags.name,
        color: tags.color,
        count: sql<number>`COUNT(${promptTags.promptId})`.as('count'),
      })
      .from(tags)
      .leftJoin(promptTags, eq(promptTags.tagId, tags.id))
      .where(eq(tags.userId, userId))
      .groupBy(tags.id)
      .orderBy(desc(sql`count`), asc(tags.name));
    return rows.map((r) => ({
      id: r.id,
      user_id: r.userId,
      slug: r.slug,
      name: r.name,
      color: r.color ?? 'gray',
      count: Number(r.count ?? 0),
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Replace the tag set for a prompt. Verifies the prompt belongs to
 * the user (throws plain `Error('forbidden')` for ownership mismatch —
 * the API layer maps that to 403).
 */
export async function setPromptTags(
  promptId: number,
  userId: number,
  tagNames: string[],
): Promise<void> {
  const db = getSqliteClient();
  // Ownership check (plain Error — domain rule, not a DB error).
  const owner = await db
    .select({ userId: prompts.userId })
    .from(prompts)
    .where(eq(prompts.id, promptId))
    .limit(1);
  if (owner.length === 0 || owner[0].userId !== userId) {
    throw new Error('forbidden');
  }

  try {
    // Replace the tag set in one transaction so a failure mid-write
    // doesn't leave the prompt tagless.
    await db.transaction(async (tx) => {
      await tx.delete(promptTags).where(eq(promptTags.promptId, promptId));
      for (const name of tagNames) {
        // createTag handles the "already exists" race via SELECT-then-INSERT.
        const tag = await createTag(userId, name);
        // Insert with onConflictDoNothing-equivalent: we ignore the
        // UNIQUE(prompt_id, tag_id) violation by catching it.
        try {
          await tx.insert(promptTags).values({ promptId, tagId: tag.id });
        } catch (err) {
          // UNIQUE constraint = tag already attached. Idempotent set.
          if (err instanceof Error && /UNIQUE constraint failed/i.test(err.message)) continue;
          throw err;
        }
      }
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Get the tags attached to a single prompt, ordered by name.
 */
export async function getPromptTags(promptId: number): Promise<Tag[]> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({
        id: tags.id,
        userId: tags.userId,
        slug: tags.slug,
        name: tags.name,
        color: tags.color,
      })
      .from(tags)
      .innerJoin(promptTags, eq(promptTags.tagId, tags.id))
      .where(eq(promptTags.promptId, promptId))
      .orderBy(asc(tags.name));
    return rows.map((r) => ({
      id: r.id,
      user_id: r.userId,
      slug: r.slug,
      name: r.name,
      color: r.color ?? 'gray',
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Bulk-load tags for a list of prompt IDs. One query for the whole
 * batch — used by the gallery grid to render tag pills on N cards
 * without N+1 lookups. Returns a Map<promptId, Tag[]> with empty
 * arrays for prompts that have no tags.
 */
export async function getPromptTagsBulk(
  promptIds: number[],
): Promise<Map<number, Tag[]>> {
  const map = new Map<number, Tag[]>();
  for (const id of promptIds) map.set(id, []);
  if (promptIds.length === 0) return map;

  const db = getSqliteClient();
  try {
    const rows = await db
      .select({
        promptId: promptTags.promptId,
        id: tags.id,
        userId: tags.userId,
        slug: tags.slug,
        name: tags.name,
        color: tags.color,
      })
      .from(tags)
      .innerJoin(promptTags, eq(promptTags.tagId, tags.id))
      .where(inArray(promptTags.promptId, promptIds))
      .orderBy(asc(tags.name));
    for (const r of rows) {
      const list = map.get(r.promptId);
      if (list) {
        list.push({
          id: r.id,
          user_id: r.userId,
          slug: r.slug,
          name: r.name,
          color: r.color ?? 'gray',
        });
      }
    }
    return map;
  } catch (err) {
    throw asRepoError(err);
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Folder operations
// ───────────────────────────────────────────────────────────────────────

export async function createFolder(
  userId: number,
  name: string,
  color = 'gray',
): Promise<Folder> {
  const db = getSqliteClient();
  const slug = slugify(name);
  try {
    const existing = await db
      .select({
        id: folders.id,
        userId: folders.userId,
        slug: folders.slug,
        name: folders.name,
        color: folders.color,
      })
      .from(folders)
      .where(and(eq(folders.userId, userId), eq(folders.slug, slug)))
      .limit(1);
    if (existing.length > 0) {
      const r = existing[0];
      return { id: r.id, user_id: r.userId, slug: r.slug, name: r.name, color: r.color ?? 'gray' };
    }
    const inserted = await db
      .insert(folders)
      .values({ userId, slug, name, color })
      .returning({
        id: folders.id,
        userId: folders.userId,
        slug: folders.slug,
        name: folders.name,
        color: folders.color,
      });
    const r = inserted[0];
    return { id: r.id, user_id: r.userId, slug: r.slug, name: r.name, color: r.color ?? 'gray' };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * List all folders for a user, ordered by usage count (desc) then name.
 * Excludes soft-deleted prompts from the count.
 */
export async function listFolders(userId: number): Promise<Folder[]> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({
        id: folders.id,
        userId: folders.userId,
        slug: folders.slug,
        name: folders.name,
        color: folders.color,
        count: sql<number>`COUNT(CASE WHEN ${prompts.deletedAt} IS NULL THEN 1 END)`.as('count'),
      })
      .from(folders)
      .leftJoin(prompts, and(eq(prompts.folderId, folders.id), isNull(prompts.deletedAt)))
      .where(eq(folders.userId, userId))
      .groupBy(folders.id)
      .orderBy(desc(sql`count`), asc(folders.name));
    return rows.map((r) => ({
      id: r.id,
      user_id: r.userId,
      slug: r.slug,
      name: r.name,
      color: r.color ?? 'gray',
      count: Number(r.count ?? 0),
    }));
  } catch (err) {
    throw asRepoError(err);
  }
}

// ───────────────────────────────────────────────────────────────────────
//  Prompt trash / move / duplicate
//
//  These live in the legacy `taxonomy.ts` even though they touch the
//  `prompts` table (not taxonomy tables). Phase A keeps the surface
//  grouped together to minimize call-site churn — a follow-up PR
//  could move them to a `prompts` repo when queries.ts is ported
//  (sub-task #1e.3).
// ───────────────────────────────────────────────────────────────────────

export async function softDeletePrompt(id: number, userId: number): Promise<boolean> {
  const db = getSqliteClient();
  try {
    // Update with deletedAt = now, scoped to user ownership.
    const r = await db
      .update(prompts)
      .set({ deletedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
      .where(and(eq(prompts.id, id), eq(prompts.userId, userId)))
      .returning({ id: prompts.id });
    return r.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listDeletedPrompts(userId: number) {
  const db = getSqliteClient();
  try {
    return await db
      .select()
      .from(prompts)
      .where(and(eq(prompts.userId, userId), isNotNull(prompts.deletedAt)))
      .orderBy(desc(prompts.deletedAt))
      .limit(100);
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function emptyTrash(userId: number): Promise<number> {
  const db = getSqliteClient();
  try {
    const deleted = await db
      .delete(prompts)
      .where(and(eq(prompts.userId, userId), isNotNull(prompts.deletedAt)))
      .returning({ id: prompts.id });
    return deleted.length;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function restorePrompt(id: number, userId: number): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const r = await db
      .update(prompts)
      .set({ deletedAt: null })
      .where(and(eq(prompts.id, id), eq(prompts.userId, userId)))
      .returning({ id: prompts.id });
    return r.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function permanentlyDeletePrompt(
  id: number,
  userId: number,
): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const deleted = await db
      .delete(prompts)
      .where(and(eq(prompts.id, id), eq(prompts.userId, userId)))
      .returning({ id: prompts.id });
    return deleted.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function moveToFolder(
  promptId: number,
  userId: number,
  folderId: number | null,
): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const r = await db
      .update(prompts)
      .set({ folderId })
      .where(and(eq(prompts.id, promptId), eq(prompts.userId, userId)))
      .returning({ id: prompts.id });
    return r.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export interface DuplicatePromptResult {
  id: number;
  slug: string;
}

export async function duplicatePrompt(
  sourceId: number,
  userId: number,
): Promise<DuplicatePromptResult> {
  const db = getSqliteClient();
  try {
    const srcRows = await db
      .select({
        id: prompts.id,
        original: prompts.original,
        enhanced: prompts.enhanced,
        changes: prompts.changes,
        quality: prompts.quality,
        model: prompts.model,
        framework: prompts.framework,
        language: prompts.language,
        persona: prompts.persona,
        granularity: prompts.granularity,
        outputFormat: prompts.outputFormat,
        isPublic: prompts.isPublic,
        folderId: prompts.folderId,
      })
      .from(prompts)
      .where(and(eq(prompts.id, sourceId), eq(prompts.userId, userId)))
      .limit(1);
    if (srcRows.length === 0) throw new Error('Không tìm thấy prompt');
    const src = srcRows[0];

    const slugBase = slugify(src.enhanced.slice(0, 40));
    let slug = `${slugBase}-copy`;
    let n = 1;
    while (true) {
      const dup = await db
        .select({ id: prompts.id })
        .from(prompts)
        .where(eq(prompts.slug, slug))
        .limit(1);
      if (dup.length === 0) break;
      n += 1;
      slug = `${slugBase}-copy-${n}`;
    }
    const inserted = await db
      .insert(prompts)
      .values({
        userId,
        slug,
        original: src.original,
        enhanced: src.enhanced,
        changes: src.changes,
        quality: src.quality,
        model: src.model,
        framework: src.framework,
        language: src.language,
        persona: src.persona,
        granularity: src.granularity,
        outputFormat: src.outputFormat,
        isPublic: false,
        folderId: src.folderId,
      })
      .returning({ id: prompts.id });
    return { id: inserted[0].id, slug };
  } catch (err) {
    throw asRepoError(err);
  }
}
