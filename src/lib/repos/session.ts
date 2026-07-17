/**
 * Sessions repository — server-side `sessions` table is the source of truth
 * for "is this cookie still valid". The cookie itself only holds `sessionId`.
 *
 * Implementation: raw SQL via `@/lib/db` (libSQL/Turso). This matches the
 * backend that `db.ts ensureSchema()` uses to create the `sessions` table.
 *
 * The previous implementation called `getPgClient()` (Drizzle Postgres),
 * which threw `POSTGRES_URL is required` whenever the active dialect was
 * SQLite (the default per `src/lib/db/index.ts`). Every login broke on the
 * default deployment. See Critical #1 in the bug audit.
 *
 * Pattern: pure async functions, errors wrapped as `RepoError` via
 * `asRepoError()` so the API layer can map codes to HTTP.
 */
import { randomUUID } from 'node:crypto';
import { queryAll, queryOne, queryRun } from '@/lib/db';
import { asRepoError } from '@/lib/drizzle/errors';

const TOUCH_INTERVAL_MS = 5 * 60 * 1000; // 5 min
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 d
const DEFAULT_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 h

export interface CreateSessionInput {
  userId: number;
  ip?: string | null;
  userAgent?: string | null;
  deviceLabel?: string | null;
  /** Absolute expiry time. Default 7 days. */
  expiresAt?: Date;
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

export async function createSession(input: CreateSessionInput): Promise<{ id: string }> {
  try {
    const id = randomUUID();
    const expiresAt = (input.expiresAt ?? new Date(Date.now() + DEFAULT_TTL_MS)).toISOString();
    await queryRun(
      `INSERT INTO sessions (id, user_id, ip, user_agent, device_label, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.userId,
        input.ip ?? null,
        input.userAgent ?? null,
        input.deviceLabel ?? null,
        expiresAt,
      ],
    );
    return { id };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Validate a session. Returns the row if active, or a reason.
 * - 'not_found': no row with this id
 * - 'expired': expires_at < now
 * - 'revoked': revoked_at is set
 * - 'idle': last_seen_at older than `idleTimeoutMs` (default 24h)
 */
export async function validateSession(
  id: string,
  options: { idleTimeoutMs?: number } = {},
): Promise<ValidateResult> {
  try {
    const idleTimeout = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
    const now = Date.now();
    const idleCutoff = new Date(now - idleTimeout).toISOString();
    const row = await queryOne<SessionRow>(
      `SELECT id,
              user_id     AS userId,
              created_at  AS createdAt,
              last_seen_at AS lastSeenAt,
              expires_at  AS expiresAt,
              revoked_at  AS revokedAt,
              ip,
              user_agent  AS userAgent,
              device_label AS deviceLabel,
              rotation_gen AS rotationGen
         FROM sessions
        WHERE id = ?
        LIMIT 1`,
      [id],
    );
    if (!row) return { ok: false, reason: 'not_found' };
    if (row.revokedAt) return { ok: false, reason: 'revoked' };
    if (new Date(row.expiresAt).getTime() < now) return { ok: false, reason: 'expired' };
    if (new Date(row.lastSeenAt).getTime() < new Date(idleCutoff).getTime()) {
      return { ok: false, reason: 'idle' };
    }
    return { ok: true, session: row };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Throttled touch: only update if `now - last_seen_at > 5 min`. Always
 * rolls the expiry window forward by 7 days on touch.
 * Returns true if a row was actually updated.
 */
export async function touchSession(id: string): Promise<boolean> {
  try {
    const now = new Date();
    const newExpiry = new Date(now.getTime() + DEFAULT_TTL_MS).toISOString();
    const cutoff = new Date(now.getTime() - TOUCH_INTERVAL_MS).toISOString();
    const result = await queryRun(
      `UPDATE sessions
          SET last_seen_at = ?,
              expires_at  = ?
        WHERE id = ?
          AND revoked_at IS NULL
          AND last_seen_at > ?`,
      [now.toISOString(), newExpiry, id, cutoff],
    );
    return result.changes > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeSession(id: string, userId: number): Promise<number> {
  try {
    const result = await queryRun(
      `UPDATE sessions
          SET revoked_at = ?
        WHERE id = ?
          AND user_id = ?
          AND revoked_at IS NULL`,
      [new Date().toISOString(), id, userId],
    );
    return result.changes;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeAllForUser(
  userId: number,
  exceptSessionId?: string,
): Promise<number> {
  try {
    const sql = exceptSessionId
      ? `UPDATE sessions
            SET revoked_at = ?
          WHERE user_id = ?
            AND id != ?
            AND revoked_at IS NULL`
      : `UPDATE sessions
            SET revoked_at = ?
          WHERE user_id = ?
            AND revoked_at IS NULL`;
    const args = exceptSessionId
      ? [new Date().toISOString(), userId, exceptSessionId]
      : [new Date().toISOString(), userId];
    const result = await queryRun(sql, args);
    return result.changes;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listActiveSessionsForUser(userId: number): Promise<SessionRow[]> {
  try {
    return await queryAll<SessionRow>(
      `SELECT id,
              user_id     AS userId,
              created_at  AS createdAt,
              last_seen_at AS lastSeenAt,
              expires_at  AS expiresAt,
              revoked_at  AS revokedAt,
              ip,
              user_agent  AS userAgent,
              device_label AS deviceLabel,
              rotation_gen AS rotationGen
         FROM sessions
        WHERE user_id = ?
          AND revoked_at IS NULL
          AND expires_at > ?
        ORDER BY last_seen_at DESC`,
      [userId, new Date().toISOString()],
    );
  } catch (err) {
    throw asRepoError(err);
  }
}