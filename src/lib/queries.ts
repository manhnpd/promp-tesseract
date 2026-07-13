/**
 * Pagination + filtering + search helpers for prompts.
 */

import { db, queryAll, queryOne, queryRun } from '@/lib/db';

// InArgs from libsql: array of primitives
type InArgs = ReadonlyArray<string | number | null>;

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface PromptFilters {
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

function buildWhere(f: PromptFilters): { sql: string; args: InArgs } {
  const where: string[] = [];
  const args: Array<string | number | null> = [];
  if (!f.includeDeleted) where.push('(p.deleted_at IS NULL)');
  if (f.userId !== undefined) {
    where.push('p.user_id = ?');
    args.push(Number(f.userId));
  }
  if (f.isPublic !== undefined) {
    where.push('p.is_public = ?');
    args.push(f.isPublic ? 1 : 0);
  }
  if (f.folderId !== undefined) {
    if (f.folderId === null) {
      where.push('p.folder_id IS NULL');
    } else {
      where.push('p.folder_id = ?');
      args.push(f.folderId);
    }
  }
  if (f.search) {
    where.push('(p.original LIKE ? OR p.enhanced LIKE ?)');
    const w = `%${f.search}%`;
    args.push(w, w);
  }
  if (f.tag) {
    where.push(`EXISTS (
      SELECT 1 FROM prompt_tags pt
      JOIN tags t ON t.id = pt.tag_id
      WHERE pt.prompt_id = p.id AND t.slug = ?
    )`);
    args.push(f.tag);
  }
  return {
    sql: where.length ? 'WHERE ' + where.join(' AND ') : '',
    args: args as InArgs,
  };
}

function buildOrder(f: PromptFilters): string {
  switch (f.sort) {
    case 'oldest':
      return 'ORDER BY p.created_at ASC';
    case 'most_viewed':
      return 'ORDER BY p.view_count DESC, p.created_at DESC';
    case 'most_liked':
      // If you add likes count later, switch to that
      return 'ORDER BY p.view_count DESC, p.created_at DESC';
    case 'newest':
    default:
      return 'ORDER BY p.created_at DESC';
  }
}

export async function listPromptsPaginated<T>(
  f: PromptFilters,
  mapper: (_row: Record<string, unknown>) => T,
): Promise<PaginatedResult<T>> {
  const { sql: whereSql, args: whereArgs } = buildWhere(f);
  const order = buildOrder(f);
  const page = Math.max(1, f.page ?? 1);
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, f.pageSize ?? DEFAULT_PAGE_SIZE));
  const offset = (page - 1) * pageSize;

  const countRow = (await queryOne<{ c: number }>(
    `SELECT COUNT(*) as c FROM prompts p ${whereSql}`,
    whereArgs as Array<string | number | null> | undefined,
  )) ?? { c: 0 };
  const total = Number(countRow.c) || 0;

  const rows = (await queryAll(
    `SELECT p.*, u.email as user_email, u.name as user_name FROM prompts p
     JOIN users u ON u.id = p.user_id
     ${whereSql}
     ${order}
     LIMIT ? OFFSET ?`,
    [...whereArgs, pageSize, offset],
  )) as Array<Record<string, unknown>>;

  return {
    items: rows.map(mapper),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listDeletedPrompts(userId: number) {
  await db.ready();
  return await queryAll(
    `SELECT * FROM prompts WHERE user_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 100`,
    [userId],
  );
}

export async function emptyTrash(userId: number): Promise<number> {
  await db.ready();
  const r = await queryRun(
    'DELETE FROM prompts WHERE user_id = ? AND deleted_at IS NOT NULL',
    [userId],
  );
  return r.changes;
}
