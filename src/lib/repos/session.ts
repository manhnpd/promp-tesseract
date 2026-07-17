/**
 * Sessions repository — per docs/superpowers/specs/2026-07-17-auth-session-hardening-design.md
 *
 * Server-side `sessions` table is the source of truth for "is this
 * cookie still valid". The cookie itself only holds sessionId.
 *
 * Pattern: pure async functions, no class wrappers, errors thrown as
 * RepoError for the policy layer to catch.
 */
import { eq, and, isNull, gt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getPgClient } from '@/lib/db/client.pg';
import { sessions } from '@/lib/db/schema.pg';
import { asRepoError } from '@/lib/db/errors';

const TOUCH_INTERVAL_MS = 5 * 60 * 1000; // 5 min

export interface CreateSessionInput {
  userId: number;
  ip?: string | null;
  userAgent?: string | null;
  deviceLabel?: string | null;
  /** Absolute expiry time. Default 7 days. */
  expiresAt?: Date;
}

// Auto-migration: if the sessions table doesn't exist yet (the S3A
// migration was committed but never run), create it on the fly. This
// is a safety net until the migration is properly automated.
async function ensureSessionsTable(): Promise<void> {
  const db = getPgClient();
  try {
    await db.execute({
      sql: 'SELECT 1 FROM sessions LIMIT 1',
    } as never);
  } catch {
    // Table doesn't exist. Create it.
    try {
      await db.execute({
        sql: `CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
          expires_at TEXT NOT NULL,
          revoked_at TEXT,
          ip TEXT,
          user_agent TEXT,
          device_label TEXT,
          rotation_gen INTEGER NOT NULL DEFAULT 1
        )`,
      } as never);
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id) WHERE revoked_at IS NULL',
      } as never);
      await db.execute({
        sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at) WHERE revoked_at IS NULL',
      } as never);
      console.warn('[sessions] auto-created sessions table');
    } catch (e) {
      console.error('[sessions] failed to auto-create table', e);
      throw e;
    }
  }
}

export async function createSession(input: CreateSessionInput): Promise<{ id: string }> {
  try {
    await ensureSessionsTable();
    const id = randomUUID();
    const expiresAt = input.expiresAt ?? new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const db = getPgClient();
    await db.insert(sessions).values({
      id,
      userId: input.userId,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      deviceLabel: input.deviceLabel ?? null,
      expiresAt: expiresAt.toISOString(),
    });
    return { id };
  } catch (err) {
    throw asRepoError(err);
  }
}

export interface SessionRow {
  id: string;
  userId: number;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  ip: string | null;
  userAgent: string | null;
  deviceLabel: string | null;
  rotationGen: number;
}

export type ValidateResult =
  | { ok: true; session: SessionRow }
  | { ok: false; reason: 'not_found' | 'expired' | 'revoked' | 'idle' };

/**
 * Validate a session. Returns the row if active, or a reason.
 * - 'not_found': no row with this id
 * - 'expired': expires_at < now
 * - 'revoked': revoked_at is set
 * - 'idle': last_seen_at older than 24h (idle timeout)
 */
export async function validateSession(id: string, options: { idleTimeoutMs?: number } = {}): Promise<ValidateResult> {
  try {
    const idleTimeout = options.idleTimeoutMs ?? 24 * 60 * 60 * 1000;
    const now = new Date();
    const db = getPgClient();
    const rows = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .limit(1);
    const row = rows[0];
    if (!row) return { ok: false, reason: 'not_found' };
    if (row.revokedAt) return { ok: false, reason: 'revoked' };
    if (new Date(row.expiresAt) < now) return { ok: false, reason: 'expired' };
    if (new Date(row.lastSeenAt) < new Date(now.getTime() - idleTimeout)) {
      return { ok: false, reason: 'idle' };
    }
    return { ok: true, session: row };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Throttled touch: only update if `now - last_seen_at > 5 min`.
 * Returns true if updated.
 */
export async function touchSession(id: string): Promise<boolean> {
  try {
    const db = getPgClient();
    const now = new Date();
    const cutoff = new Date(now.getTime() - TOUCH_INTERVAL_MS);
    const newExpiry = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const result = await db
      .update(sessions)
      .set({ lastSeenAt: now.toISOString(), expiresAt: newExpiry.toISOString() })
      .where(and(eq(sessions.id, id), gt(sessions.lastSeenAt, cutoff.toISOString()), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return result.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeSession(id: string, userId: number): Promise<number> {
  try {
    const db = getPgClient();
    const result = await db
      .update(sessions)
      .set({ revokedAt: new Date().toISOString() })
      .where(and(eq(sessions.id, id), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return result.length;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeAllForUser(
  userId: number,
  exceptSessionId?: string,
): Promise<number> {
  try {
    const db = getPgClient();
    const where = exceptSessionId
      ? and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          sql`${sessions.id} <> ${exceptSessionId}`,
        )
      : and(eq(sessions.userId, userId), isNull(sessions.revokedAt));
    const result = await db
      .update(sessions)
      .set({ revokedAt: new Date().toISOString() })
      .where(where)
      .returning({ id: sessions.id });
    return result.length;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listActiveSessionsForUser(userId: number): Promise<SessionRow[]> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date().toISOString()),
        ),
      );
    return rows;
  } catch (err) {
    throw asRepoError(err);
  }
}
