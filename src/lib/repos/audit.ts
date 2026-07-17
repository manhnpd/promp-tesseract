/**
 * Audit repository — log and read admin/sensitive actions.
 *
 * Used by admin tooling, payment callbacks, and any other action
 * where observability is required.
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { desc, eq, gte, lte, and, sql } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { getDialect } from '@/lib/drizzle/index';
import { queryAll, queryRun } from '@/lib/db';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

/**
 * Audit log lives in the SQLite app.db for both dialects today
 * (the existing codebase writes to a `audit_log` table in
 * ensureBillingSchema). This repo bridges that table.
 */
export interface AuditEvent {
  id: number;
  user_id: number | null;
  action: string;
  meta: string | null;
  created_at: string;
}

export async function logEvent(input: {
  userId?: number | null;
  action: string;
  meta?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    const db = getDialect();
    if (db === 'pg') {
      // PG path not yet wired — defer to dedicated audit table.
      throw new RepoError(
        'unknown',
        'audit log on PG: not yet migrated, use sqlite for now',
      );
    }
    await queryRun(
      `INSERT INTO audit_log (user_id, action, meta, created_at)
       VALUES (?, ?, ?, datetime('now'))`,
      [
        input.userId ?? null,
        input.action,
        input.meta ? JSON.stringify(input.meta) : null,
      ],
    );
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listEvents(
  options: { limit?: number; since?: string; until?: string } = {},
): Promise<AuditEvent[]> {
  const { limit = 100, since, until } = options;
  try {
    const db = getDialect();
    if (db === 'pg') {
      throw new RepoError('unknown', 'audit read on PG not yet migrated');
    }
    const where: string[] = [];
    const args: (string | number)[] = [];
    if (since) { where.push('created_at >= ?'); args.push(since); }
    if (until) { where.push('created_at <= ?'); args.push(until); }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    return await queryAll<AuditEvent>(
      `SELECT id, user_id, action, meta, created_at
         FROM audit_log
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT ?`,
      [...args, limit],
    );
  } catch (err) {
    throw asRepoError(err);
  }
}
