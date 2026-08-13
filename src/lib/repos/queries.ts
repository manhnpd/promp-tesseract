/**
 * Prompts query repository — paginated list, search, filter, sort.
 *
 * Phase A (sub-task #1e.3): Drizzle port of the legacy
 * `src/lib/queries.ts` `listPromptsPaginated` function. The duplicate
 * `listDeletedPrompts` / `emptyTrash` functions in the legacy file
 * have been removed — the canonical versions live in
 * `src/lib/repos/taxonomy.ts` (Phase A 1e.1). Callers that imported
 * them from `@/lib/queries` should switch to `@/lib/taxonomy` (which
 * re-exports from the taxonomy repo).
 */
import { and, eq, like, or, isNull, isNotNull, desc, asc, exists, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { prompts, users, promptTags, tags } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Types — preserved 1:1 from legacy queries.ts so callers don't change.
// ───────────────────────────────────────────────────────────────────────
export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PromptFilters {
  userId?: string | number;
  isPublic?: boolean;
  search?: string;
  tag?: string;
  folderId?: number | null;
  includeDeleted?: boolean;
  page?: number;
  pageSize?: number;
  sort?: 'newest' | 'oldest' | 'most_viewed' | 'most_liked';
}

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

/**
 * Build a Drizzle WHERE expression from PromptFilters. Equivalent
 * to the legacy `buildWhere()` raw-SQL helper.
 */
function buildWhere(f: PromptFilters) {
  const conditions = [];
  if (!f.includeDeleted) {
    conditions.push(isNull(prompts.deletedAt));
  }
  if (f.userId !== undefined) {
    conditions.push(eq(prompts.userId, Number(f.userId)));
  }
  if (f.isPublic !== undefined) {
    // The boolean column was 0/1 in the legacy schema; we map to bool
    // in the Drizzle definition so the eq() takes a real boolean.
    conditions.push(eq(prompts.isPublic, f.isPublic));
  }
  if (f.folderId !== undefined) {
    if (f.folderId === null) {
      conditions.push(isNull(prompts.folderId));
    } else {
      conditions.push(eq(prompts.folderId, f.folderId));
    }
  }
  if (f.search) {
    const w = `%${f.search}%`;
    conditions.push(or(like(prompts.original, w), like(prompts.enhanced, w)));
  }
  if (f.tag) {
    // EXISTS subquery matching the legacy implementation. Drizzle's
    // `exists()` builder produces a correlated subquery.
    conditions.push(
      exists(
        sql`SELECT 1 FROM ${promptTags} pt
            JOIN ${tags} t ON t.id = pt.tag_id
           WHERE pt.prompt_id = ${prompts.id} AND t.slug = ${f.tag}`,
      ),
    );
  }
  return conditions.length > 0 ? and(...conditions) : undefined;
}

function buildOrder(f: PromptFilters) {
  switch (f.sort) {
    case 'oldest':
      return asc(prompts.createdAt);
    case 'most_viewed':
      // Legacy: ORDER BY p.view_count DESC, p.created_at DESC
      return [desc(prompts.viewCount), desc(prompts.createdAt)];
    case 'most_liked':
      // Legacy: "If you add likes count later, switch to that" —
      // still uses view_count as a proxy.
      return [desc(prompts.viewCount), desc(prompts.createdAt)];
    case 'newest':
    default:
      return desc(prompts.createdAt);
  }
}

/**
 * Paginated prompts list with search/filter/sort. Returns a generic
 * PaginatedResult<T> — the caller supplies a `mapper` to shape each
 * row (preserves the legacy signature so existing call sites don't
 * need refactoring).
 */
export async function listPromptsPaginated<T>(
  f: PromptFilters,
  mapper: (_row: Record<string, unknown>) => T,
): Promise<PaginatedResult<T>> {
  const db = getSqliteClient();
  const where = buildWhere(f);
  const order = buildOrder(f);
  const page = Math.max(1, f.page ?? 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, f.pageSize ?? DEFAULT_PAGE_SIZE));
  const offset = (page - 1) * pageSize;

  try {
    // Total count — separate query for pagination metadata.
    const countQuery = db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(prompts)
      .innerJoin(users, eq(users.id, prompts.userId));
    const countRows = where
      ? await countQuery.where(where)
      : await countQuery;
    const total = Number(countRows[0]?.c ?? 0);

    // Data query.
    const dataQuery = db
      .select({
        // The caller-provided mapper expects the raw row shape, so we
        // include the joined `user_email` + `user_name` fields the
        // legacy SELECT had.
        prompt: prompts,
        userEmail: users.email,
        userName: users.name,
      })
      .from(prompts)
      .innerJoin(users, eq(users.id, prompts.userId))
      .orderBy(...(Array.isArray(order) ? order : [order]))
      .limit(pageSize)
      .offset(offset);
    const dataRows = where ? await dataQuery.where(where) : await dataQuery;

    // Flatten into the legacy row shape (snake_case keys) so the
    // mapper closure (built with `p.field` syntax in callers) works
    // without a rewrite. The mapper receives a Record<string, unknown>
    // which the caller casts to its own PromptRow type — that cast
    // is safe because we produce all the same fields.
    const items = dataRows.map((r) => {
      const row: Record<string, unknown> = {
        id: r.prompt.id,
        user_id: r.prompt.userId,
        slug: r.prompt.slug,
        original: r.prompt.original,
        enhanced: r.prompt.enhanced,
        changes: r.prompt.changes,
        quality: r.prompt.quality,
        model: r.prompt.model,
        framework: r.prompt.framework,
        language: r.prompt.language,
        persona: r.prompt.persona,
        granularity: r.prompt.granularity,
        output_format: r.prompt.outputFormat,
        is_public: r.prompt.isPublic,
        view_count: r.prompt.viewCount,
        created_at: r.prompt.createdAt,
        deleted_at: r.prompt.deletedAt,
        folder_id: r.prompt.folderId,
        user_email: r.userEmail,
        user_name: r.userName,
      };
      return mapper(row);
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  } catch (err) {
    throw asRepoError(err);
  }
}
