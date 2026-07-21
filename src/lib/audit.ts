/**
 * Audit log. Records admin / destructive actions for compliance.
 */

import { db, queryAll, queryOne } from '@/lib/db';

export interface AuditEntry {
  id: number;
  actor_id: number;
  actor_email: string;
  action: string;
  // Phase 3 Agent 2 added `invoice` + `order` for refund flows. Kept
  // as a string-literal union so the admin console can render distinct
  // chips per target type without juggling free-form strings.
  target_type: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
  target_id: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
}

export async function ensureAuditTable() {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id INTEGER,
      actor_email TEXT,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata TEXT,
      ip TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    )
  `);
  await db.queryRun(
    'CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_log(target_type, target_id)',
  );
  await db.queryRun(
    'CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_log(actor_id, created_at DESC)',
  );
}

export async function logAudit(args: {
  actorId?: number;
  actorEmail?: string;
  action: string;
  targetType: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
  targetId?: string | number;
  metadata?: Record<string, unknown>;
  ip?: string;
}): Promise<void> {
  await ensureAuditTable();
  await db.queryRun(
    `INSERT INTO audit_log (actor_id, actor_email, action, target_type, target_id, metadata, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      args.actorId ?? null,
      args.actorEmail ?? null,
      args.action,
      args.targetType,
      String(args.targetId ?? ''),
      args.metadata ? JSON.stringify(args.metadata) : null,
      args.ip ?? null,
    ],
  );
}

export async function listAudit(limit = 100): Promise<AuditEntry[]> {
  await ensureAuditTable();
  const rows = (await queryAll(
    'SELECT id, actor_id, actor_email, action, target_type, target_id, metadata, ip, created_at FROM audit_log ORDER BY created_at DESC LIMIT ?',
    [limit],
  )) as Array<{
    id: number;
    actor_id: number;
    actor_email: string;
    action: string;
    target_type: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
    target_id: string;
    metadata: string | null;
    ip: string | null;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    actor_id: r.actor_id,
    actor_email: r.actor_email ?? '',
    action: r.action,
    target_type: r.target_type,
    target_id: r.target_id,
    metadata: r.metadata ? safeParse(r.metadata) : null,
    ip: r.ip,
    created_at: r.created_at,
  }));
}

export interface AuditFilters {
  /** Free-text substring. Matches action, actor_email, target_id, ip. */
  search?: string;
  /** Exact action name, e.g. 'oauth_login'. */
  action?: string;
  /** Substring match against actor_email (case-insensitive). */
  actorEmail?: string;
  /** ISO date (inclusive lower bound on created_at). */
  since?: string;
  /** ISO date (exclusive upper bound on created_at). */
  until?: string;
  /** Pagination. Default `limit=50`, `offset=0`. */
  limit?: number;
  offset?: number;
}

export interface AuditPage {
  entries: AuditEntry[];
  total: number;
}

/**
 * Filtered + paginated audit log read.
 *
 * Page-by-page so /admin/audit can lazy-load 50 entries at a time. The
 * filters compose into `WHERE` clauses against `idx_audit_target` and
 * `idx_audit_actor` (see `ensureAuditTable()`). The free-text `search`
 * uses LIKE — fine on small/medium tables; if growth warrants, FTS5
 * can be added later without changing this signature.
 */
export async function listAuditPaginated(filters: AuditFilters): Promise<AuditPage> {
  await ensureAuditTable();
  const where: string[] = [];
  const args: (string | number)[] = [];

  if (filters.action) {
    where.push('action = ?');
    args.push(filters.action);
  }
  if (filters.actorEmail) {
    where.push('LOWER(actor_email) LIKE ?');
    args.push(`%${filters.actorEmail.toLowerCase()}%`);
  }
  if (filters.since) {
    where.push('created_at >= ?');
    args.push(filters.since);
  }
  if (filters.until) {
    where.push('created_at < ?');
    args.push(filters.until);
  }
  if (filters.search) {
    const w = `%${filters.search}%`;
    where.push(
      '(action LIKE ? OR actor_email LIKE ? OR target_id LIKE ? OR ip LIKE ? OR metadata LIKE ?)',
    );
    args.push(w, w, w, w, w);
  }

  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;
  const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const totalRow = await queryOne<{ c: number }>(
    `SELECT COUNT(*) as c FROM audit_log ${whereSql}`,
    args,
  );
  const total = totalRow?.c ?? 0;

  const rows = await queryAll<{
    id: number;
    actor_id: number;
    actor_email: string;
    action: string;
    target_type: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
    target_id: string;
    metadata: string | null;
    ip: string | null;
    created_at: string;
  }>(
    `SELECT id, actor_id, actor_email, action, target_type, target_id, metadata, ip, created_at
     FROM audit_log
     ${whereSql}
     ORDER BY created_at DESC, id DESC
     LIMIT ? OFFSET ?`,
    [...args, limit, offset],
  );

  const entries: AuditEntry[] = rows.map((r) => ({
    id: r.id,
    actor_id: r.actor_id,
    actor_email: r.actor_email ?? '',
    action: r.action,
    target_type: r.target_type,
    target_id: r.target_id,
    metadata: r.metadata ? safeParse(r.metadata) : null,
    ip: r.ip,
    created_at: r.created_at,
  }));

  return { entries, total };
}

/**
 * Distinct action names currently in the audit log, ordered by frequency
 * then name. Used by the audit page action-type filter dropdown.
 */
export async function listAuditActionTypes(): Promise<Array<{ action: string; count: number }>> {
  await ensureAuditTable();
  return await queryAll<{ action: string; count: number }>(
    'SELECT action, COUNT(*) as count FROM audit_log GROUP BY action ORDER BY count DESC, action ASC',
  );
}

function safeParse<T = unknown>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
