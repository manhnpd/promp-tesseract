/**
 * Audit log. Records admin / destructive actions for compliance.
 */

import { db, queryAll, queryOne } from '@/lib/db';

export interface AuditEntry {
  id: number;
  actor_id: number;
  actor_email: string;
  action: string;
  target_type: 'prompt' | 'user' | 'system';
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
  targetType: 'prompt' | 'user' | 'system';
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
    target_type: 'prompt' | 'user' | 'system';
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

function safeParse<T = unknown>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
