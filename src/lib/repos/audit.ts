/**
 * Audit log repository — Phase A (sub-task #1e.4).
 *
 * Drizzle port of the legacy `src/lib/audit.ts` raw-SQL functions
 * (`logAudit`, `listAuditPaginated`, `listAuditActionTypes`).
 * Public API preserved 1:1 — every existing `logAudit(...)` call site
 * keeps working without a rewrite.
 */
import { and, desc, eq, gte, like, lte, sql, count } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { auditLog } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

// ───────────────────────────────────────────────────────────────────────
//  Public types — identical to legacy audit.ts so callers don't change.
// ───────────────────────────────────────────────────────────────────────
export interface AuditEntry {
  id: number;
  actor_id: number;
  actor_email: string;
  action: string;
  target_type: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
  target_id: string;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  created_at: string;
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
 * ensureAuditTable was the legacy idempotent-CREATE bootstrap.
 * Drizzle migrations own the schema now; this is a no-op kept for
 * backward compat. Will be removed in 1f.
 *
 * @deprecated Drizzle migrations own the schema.
 */
export async function ensureAuditTable(): Promise<void> {
  // No-op. drizzle/migrations.sqlite/0000_*.sql creates audit_log
  // with the same columns + indexes as the legacy CREATE TABLE.
}

/**
 * Record an audit-log entry. Best-effort: callers can `await` it but
 * the legacy code allowed callers to forget — the new repo is the
 * same shape (returns a Promise) so existing call sites don't change.
 */
export async function logAudit(args: {
  actorId?: number;
  actorEmail?: string;
  action: string;
  targetType: 'prompt' | 'user' | 'system' | 'template' | 'invoice' | 'order';
  targetId?: string | number;
  metadata?: Record<string, unknown>;
  ip?: string;
}): Promise<void> {
  const db = getSqliteClient();
  try {
    await db.insert(auditLog).values({
      actorId: args.actorId ?? null,
      actorEmail: args.actorEmail ?? null,
      action: args.action,
      targetType: args.targetType,
      targetId: args.targetId !== undefined ? String(args.targetId) : null,
      metadata: args.metadata ? JSON.stringify(args.metadata) : null,
      ip: args.ip ?? null,
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Filtered + paginated audit log read. Composes the filters into a
 * single WHERE clause; the free-text `search` uses LIKE (fine on
 * small/medium tables; FTS5 can be added later without changing the
 * signature).
 */
export async function listAuditPaginated(
  filters: AuditFilters,
): Promise<AuditPage> {
  const db = getSqliteClient();
  const conditions = [];
  if (filters.action) {
    conditions.push(eq(auditLog.action, filters.action));
  }
  if (filters.actorEmail) {
    // Case-insensitive substring match (LIKE is case-insensitive in
    // SQLite by default for ASCII).
    conditions.push(like(auditLog.actorEmail, `%${filters.actorEmail}%`));
  }
  if (filters.since) {
    conditions.push(gte(auditLog.createdAt, filters.since));
  }
  if (filters.until) {
    conditions.push(lte(auditLog.createdAt, filters.until));
  }
  if (filters.search) {
    // Free-text search across action / actor_email / target_id / ip.
    // SQLite supports OR-of-LIKEs via the `or()` Drizzle helper.
    const w = `%${filters.search}%`;
    conditions.push(
      sql`(${auditLog.action} LIKE ${w} OR ${auditLog.actorEmail} LIKE ${w} OR ${auditLog.targetId} LIKE ${w} OR ${auditLog.ip} LIKE ${w})`,
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;
  const limit = filters.limit ?? 50;
  const offset = filters.offset ?? 0;

  try {
    // Total count.
    const countQuery = db.select({ c: count() }).from(auditLog);
    const countRows = where ? await countQuery.where(where) : await countQuery;
    const total = Number(countRows[0]?.c ?? 0);

    // Data page.
    const dataQuery = db
      .select()
      .from(auditLog)
      .orderBy(desc(auditLog.createdAt))
      .limit(limit)
      .offset(offset);
    const rows = where ? await dataQuery.where(where) : await dataQuery;

    // Drizzle returns camelCase; the public API uses snake_case.
    // Map once at the boundary.
    const entries: AuditEntry[] = rows.map((r) => ({
      id: r.id,
      actor_id: r.actorId ?? 0,
      actor_email: r.actorEmail ?? '',
      action: r.action,
      target_type: r.targetType,
      target_id: r.targetId ?? '',
      metadata: r.metadata ? safeParse(r.metadata) : null,
      ip: r.ip,
      created_at: r.createdAt ?? '',
    }));
    return { entries, total };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Returns the distinct action types in the audit log + a count of
 * each, ordered by count desc. Used by the admin /audit page to
 * populate the action-type filter chips.
 */
export async function listAuditActionTypes(): Promise<Array<{ action: string; count: number }>> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({
        action: auditLog.action,
        count: count(),
      })
      .from(auditLog)
      .groupBy(auditLog.action)
      .orderBy(desc(sql`count`));
    return rows.map((r) => ({ action: r.action, count: Number(r.count ?? 0) }));
  } catch (err) {
    throw asRepoError(err);
  }
}

/** Parse a JSON metadata string, returning null on failure. */
function safeParse(s: string): Record<string, unknown> | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
