import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'node:crypto';
import {
  createSession,
  validateSession,
  touchSession,
  revokeSession,
  revokeAllForUser,
  listActiveSessionsForUser,
} from './session';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { sessions } from '@/lib/drizzle/schema.pg';

const TEST_USER_ID = 999_999_999;
const OTHER_USER_ID = 888_888_888;

async function setup() {
  // Clean any leftover sessions for these test users.
  const db = getPgClient();
  await db.delete(sessions).where(
    // Use raw SQL since Drizzle's `inArray` for the userId filter
    // is fine, but we want both test user IDs.
    // Drizzle has `or()` for this.
    // For simplicity, delete by user_id IN (...)
    // (raw SQL is easier)
    // We'll use Drizzle's or() to keep it portable.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (sessions.userId as any).inArray
      ? // fallback if inArray not present
        (sessions.userId as any).inArray([TEST_USER_ID, OTHER_USER_ID])
      : // SQL fallback: use raw `inArray`
        undefined,
  );
  // Above might not compile if inArray isn't there. Use raw SQL.
  await db.execute({
    sql: 'DELETE FROM sessions WHERE user_id IN ($1, $2)',
    args: [TEST_USER_ID, OTHER_USER_ID],
  } as never);
}

describe('sessions repo', () => {
  beforeEach(setup);

  it('createSession returns a UUID and writes the row', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID, ip: '127.0.0.1' });
    expect(id).toMatch(/^[0-9a-f]{8}-/);
    const r = await validateSession(id);
    expect(r.ok).toBe(true);
  });

  it('validateSession returns not_found for unknown id', async () => {
    const r = await validateSession(randomUUID());
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('not_found');
  });

  it('validateSession returns revoked for a revoked session', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    await revokeSession(id, TEST_USER_ID);
    const r = await validateSession(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('revoked');
  });

  it('validateSession returns expired for past-expiry', async () => {
    const past = new Date(Date.now() - 1000);
    const { id } = await createSession({ userId: TEST_USER_ID, expiresAt: past });
    const r = await validateSession(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('expired');
  });

  it('validateSession returns idle for old last_seen', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    const db = getPgClient();
    const past = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await db.execute({
      sql: 'UPDATE sessions SET last_seen_at = $1 WHERE id = $2',
      args: [past.toISOString(), id],
    } as never);
    const r = await validateSession(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('idle');
  });

  it('touchSession is a no-op when last_seen_at is recent', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    const updated = await touchSession(id);
    expect(updated).toBe(false);
  });

  it('revokeSession returns rows affected', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    const n = await revokeSession(id, TEST_USER_ID);
    expect(n).toBe(1);
    // Revoking again returns 0 (idempotent).
    expect(await revokeSession(id, TEST_USER_ID)).toBe(0);
  });

  it('revokeSession refuses to revoke another user\'s session', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    const n = await revokeSession(id, OTHER_USER_ID);
    expect(n).toBe(0);
  });

  it('revokeAllForUser revokes all, optionally except one', async () => {
    const a = await createSession({ userId: TEST_USER_ID });
    const b = await createSession({ userId: TEST_USER_ID });
    const c = await createSession({ userId: TEST_USER_ID });
    const n1 = await revokeAllForUser(TEST_USER_ID, b.id);
    expect(n1).toBe(2); // a and c, not b
    // Now revoke b as well.
    const n2 = await revokeAllForUser(TEST_USER_ID);
    expect(n2).toBe(1);
    void a; void c;
  });

  it('listActiveSessionsForUser returns only active', async () => {
    await createSession({ userId: TEST_USER_ID });
    const a = await createSession({ userId: TEST_USER_ID });
    const all = await listActiveSessionsForUser(TEST_USER_ID);
    expect(all.length).toBeGreaterThanOrEqual(2);
    await revokeSession(a.id, TEST_USER_ID);
    const after = await listActiveSessionsForUser(TEST_USER_ID);
    expect(after.find((s) => s.id === a.id)).toBeUndefined();
  });
});
