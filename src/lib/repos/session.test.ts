import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { sql } from 'drizzle-orm';
import * as schema from '@/lib/drizzle/schema.sqlite';
import {
  createSession,
  validateSession,
  touchSession,
  revokeSession,
  revokeAllForUser,
  listActiveSessionsForUser,
} from './session';
import { getSqliteClient } from '@/lib/drizzle';

// Use an in-memory SQLite for tests so CI doesn't need the
// `./data/app.db` file. The `var` declaration + `vi.mock` at the
// top of the file are intentional — vi.mock factories run at
// module-load time (before `const` declarations execute), so we
// need a `var` to avoid a TDZ ReferenceError.
// eslint-disable-next-line no-var
var testClient = drizzle(createClient({ url: 'file::memory:?cache=shared' }), { schema });
vi.mock('@/lib/drizzle', () => ({
  getSqliteClient: () => testClient,
}));

const TEST_USER_ID = 999_999_999;
const OTHER_USER_ID = 888_888_888;

beforeAll(async () => {
  // Apply migrations to set up the schema in the in-memory DB.
  await migrate(testClient, { migrationsFolder: './drizzle/migrations.sqlite' });
  await testClient.run(sql`
    INSERT OR IGNORE INTO users (id, email, password_hash) VALUES
      (${TEST_USER_ID}, ${`test-${TEST_USER_ID}@example.local`}, 'x'),
      (${OTHER_USER_ID}, ${`test-${OTHER_USER_ID}@example.local`}, 'x')
  `);
});

async function setup() {
  const dbClient = getSqliteClient();
  await dbClient.run(
    sql`DELETE FROM sessions WHERE user_id IN (${TEST_USER_ID}, ${OTHER_USER_ID})`,
  );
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
    const dbClient = getSqliteClient();
    const { id } = await createSession({ userId: TEST_USER_ID });
    const past = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await dbClient.run(
      sql`UPDATE sessions SET last_seen_at = ${past.toISOString()} WHERE id = ${id}`,
    );
    const r = await validateSession(id);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('idle');
  });

  it('touchSession is a no-op when last_seen_at is recent', async () => {
    const dbClient = getSqliteClient();
    const { id } = await createSession({ userId: TEST_USER_ID });
    // Override the just-created last_seen_at to a value 1 minute ago
    // — well within the 5-minute throttle window.
    const recent = new Date(Date.now() - 60 * 1000).toISOString();
    await dbClient.run(
      sql`UPDATE sessions SET last_seen_at = ${recent} WHERE id = ${id}`,
    );
    const updated = await touchSession(id);
    expect(updated).toBe(false);
  });

  it('touchSession updates when last_seen_at is older than the throttle window', async () => {
    const dbClient = getSqliteClient();
    const { id } = await createSession({ userId: TEST_USER_ID });
    // Set last_seen_at to 10 minutes ago — past the 5-minute throttle.
    const old = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    await dbClient.run(
      sql`UPDATE sessions SET last_seen_at = ${old} WHERE id = ${id}`,
    );
    const updated = await touchSession(id);
    expect(updated).toBe(true);
  });

  it('revokeSession returns rows affected', async () => {
    const { id } = await createSession({ userId: TEST_USER_ID });
    const n = await revokeSession(id, TEST_USER_ID);
    expect(n).toBe(1);
    // Revoking again returns 0 (idempotent).
    expect(await revokeSession(id, TEST_USER_ID)).toBe(0);
  });

  it("revokeSession refuses to revoke another user's session", async () => {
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
    void a;
    void c;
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