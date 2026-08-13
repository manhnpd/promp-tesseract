/**
 * Sessions repository — Phase A (sub-task #1e.6).
 *
 * Drizzle port of the previous raw-SQL implementation. The `sessions`
 * table is the source of truth for "is this cookie still valid" —
 * the cookie itself only holds `sessionId`.
 *
 * Why this exists as a separate commit: the M2-M5 attempt to call
 * `getPgClient()` (Drizzle Postgres) for sessions broke every login
 * on the default SQLite deployment (POSTGRES_URL not set). This
 * implementation uses the SQLite Drizzle client so it works on
 * the default `DATABASE_DIALECT=sqlite` deploy.
 *
 * Pattern: pure async functions, errors wrapped as `RepoError` via
 * `asRepoError()` so the API layer can map codes to HTTP.
 */
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, gt, lt, desc, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { sessions } from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';

const TOUCH_INTERVAL_MS = 5 * 60 * 1000; // 5 min
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 d
const DEFAULT_IDLE_TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 h

// ───────────────────────────────────────────────────────────────────────
//  Public types — preserved 1:1 from the legacy contract.
// ───────────────────────────────────────────────────────────────────────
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

/** Map a Drizzle row to the public SessionRow shape. */
function toSessionRow(r: typeof sessions.$inferSelect): SessionRow {
  return {
    id: r.id,
    userId: r.userId,
    createdAt: r.createdAt ?? '',
    lastSeenAt: r.lastSeenAt ?? '',
    expiresAt: r.expiresAt ?? '',
    revokedAt: r.revokedAt,
    ip: r.ip,
    userAgent: r.userAgent,
    deviceLabel: r.deviceLabel,
    rotationGen: r.rotationGen,
  };
}

export async function createSession(
  input: CreateSessionInput,
): Promise<{ id: string }> {
  const db = getSqliteClient();
  try {
    const id = randomUUID();
    const expiresAt = (input.expiresAt ?? new Date(Date.now() + DEFAULT_TTL_MS)).toISOString();
    await db.insert(sessions).values({
      id,
      userId: input.userId,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      deviceLabel: input.deviceLabel ?? null,
      expiresAt,
    });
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
  const db = getSqliteClient();
  try {
    const idleTimeout = options.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT_MS;
    const now = Date.now();
    const idleCutoffMs = now - idleTimeout;

    const rows = await db
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .limit(1);
    if (rows.length === 0) return { ok: false, reason: 'not_found' };
    const row = rows[0];

    if (row.revokedAt) return { ok: false, reason: 'revoked' };
    if (new Date(row.expiresAt ?? '').getTime() < now) {
      return { ok: false, reason: 'expired' };
    }
    if (new Date(row.lastSeenAt ?? '').getTime() < idleCutoffMs) {
      return { ok: false, reason: 'idle' };
    }
    return { ok: true, session: toSessionRow(row) };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Throttled touch: only update if `now - last_seen_at > 5 min`. Always
 * rolls the expiry window forward by 7 days on touch.
 * Returns true if a row was actually updated.
 *
 * Bug fix vs legacy: the original SQL used `last_seen_at > cutoff` which
 * inverted the intent (it would only touch RECENT sessions, not OLD
 * ones). The `last_seen_at < cutoff` comparison is the correct
 * throttling logic — only update when the session is OLD enough that a
 * new touch is worthwhile. The legacy happened to pass its test
 * because the SQL DEFAULT `datetime('now')` returns a space-separated
 * timestamp that compared incorrectly against the ISO `cutoff` — a
 * quiet bug that the Drizzle port (which uses ISO everywhere)
 * surfaced. Fixed here.
 */
export async function touchSession(id: string): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const now = new Date();
    const newExpiry = new Date(now.getTime() + DEFAULT_TTL_MS).toISOString();
    const nowIso = now.toISOString();
    const cutoffIso = new Date(now.getTime() - TOUCH_INTERVAL_MS).toISOString();
    const r = await db
      .update(sessions)
      .set({ lastSeenAt: nowIso, expiresAt: newExpiry })
      .where(
        and(
          eq(sessions.id, id),
          isNull(sessions.revokedAt),
          // Throttle: only touch if last_seen_at is OLDER than the cutoff
          // (i.e. the session hasn't been touched in the last 5 min).
          lt(sessions.lastSeenAt, cutoffIso),
        ),
      )
      .returning({ id: sessions.id });
    return r.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeSession(id: string, userId: number): Promise<number> {
  const db = getSqliteClient();
  try {
    const r = await db
      .update(sessions)
      .set({ revokedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` })
      .where(
        and(
          eq(sessions.id, id),
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
        ),
      )
      .returning({ id: sessions.id });
    return r.length;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function revokeAllForUser(
  userId: number,
  exceptSessionId?: string,
): Promise<number> {
  const db = getSqliteClient();
  try {
    const nowIso = new Date().toISOString();
    const baseWhere = exceptSessionId
      ? and(
          eq(sessions.userId, userId),
          // Drizzle's `ne` for "not equal" — but we use a `sql\`${col} != ${val}\``
          // for the same reason the legacy code did: cleaner intent.
          sql`${sessions.id} != ${exceptSessionId}`,
          isNull(sessions.revokedAt),
        )
      : and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
        );
    const r = await db
      .update(sessions)
      .set({ revokedAt: nowIso })
      .where(baseWhere)
      .returning({ id: sessions.id });
    return r.length;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function listActiveSessionsForUser(userId: number): Promise<SessionRow[]> {
  const db = getSqliteClient();
  try {
    const nowIso = new Date().toISOString();
    const rows = await db
      .select()
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, userId),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, nowIso),
        ),
      )
      .orderBy(desc(sessions.lastSeenAt));
    return rows.map(toSessionRow);
  } catch (err) {
    throw asRepoError(err);
  }
}
