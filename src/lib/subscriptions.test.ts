import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import {
  dailyLimit,
  isModelAllowed,
  isUnlimited,
  setUserPlan,
  tokenQuota,
  tryConsumeDailyCall,
} from '@/lib/subscriptions';
import { db, queryOne, queryRun } from '@/lib/db';

describe('tokenQuota', () => {
  it('returns plan-specific quotas', () => {
    expect(tokenQuota('free')).toBe(50_000);
    expect(tokenQuota('pro')).toBe(1_000_000);
    expect(tokenQuota('team')).toBe(10_000_000);
  });
});

describe('dailyLimit', () => {
  it('returns plan-specific daily call limits', () => {
    expect(dailyLimit('free')).toBe(15);
    expect(dailyLimit('pro')).toBe(300);
    expect(dailyLimit('team')).toBe(2_000);
  });
});

describe('isUnlimited', () => {
  it('only team is unlimited', () => {
    expect(isUnlimited('free')).toBe(false);
    expect(isUnlimited('pro')).toBe(false);
    expect(isUnlimited('team')).toBe(true);
  });
});

describe('isModelAllowed', () => {
  it('free users only get gemini-flash', () => {
    expect(isModelAllowed('free', 'gemini-flash')).toBe(true);
    expect(isModelAllowed('free', 'claude-haiku')).toBe(false);
    expect(isModelAllowed('free', 'gpt-4o-mini')).toBe(false);
  });

  it('pro + team users get all models', () => {
    for (const plan of ['pro', 'team'] as const) {
      expect(isModelAllowed(plan, 'gemini-flash')).toBe(true);
      expect(isModelAllowed(plan, 'claude-haiku')).toBe(true);
      expect(isModelAllowed(plan, 'gpt-4o-mini')).toBe(true);
    }
  });
});

// Critical #5: Pro→free downgrade must reset tokens_used so the user is
// not hard-locked for the rest of the month.
describe('setUserPlan downgrade', () => {
  const TEST_USER_ID = 777_777_777;

  beforeAll(async () => {
    // ensureBillingSchema's `ALTER TABLE users ADD COLUMN tokens_reset_at
    // DEFAULT (datetime('now', ...))` silently fails on some SQLite
    // versions (the function-in-DEFAULT clause is not always accepted).
    // Make sure the column exists with a NULL default before we seed or
    // exercise the downgrade path.
    await db.ready();
    await queryRun(`ALTER TABLE users ADD COLUMN tokens_reset_at TEXT`).catch(
      () => {
        /* already exists */
      },
    );
    await queryRun(
      `INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (?, ?, ?)`,
      [TEST_USER_ID, 'downgrade-test@example.local', 'x'],
    );
    // Seed a "Pro user mid-month who burned 800k tokens" scenario.
    await queryRun(
      `UPDATE users SET tokens_used = 800000, tokens_quota = 1000000, tokens_reset_at = ? WHERE id = ?`,
      [new Date(Date.now() + 15 * 86400000).toISOString(), TEST_USER_ID],
    );
  });

  it('downgrading to free resets tokens_used and re-anchors the reset window', async () => {
    await setUserPlan(TEST_USER_ID, 'free');
    const row = await queryOne<{
      tokens_used: number;
      tokens_quota: number;
      tokens_reset_at: string;
    }>('SELECT tokens_used, tokens_quota, tokens_reset_at FROM users WHERE id = ?', [
      TEST_USER_ID,
    ]);
    expect(row?.tokens_used).toBe(0);
    expect(row?.tokens_quota).toBe(50_000);
    // Reset window must be in the future (re-anchored to next month).
    expect(new Date(row!.tokens_reset_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('upgrading to pro raises quota but keeps tokens_used and the reset window', async () => {
    // Seed a fresh "free user" state.
    await queryRun(
      `UPDATE users SET tokens_used = 40000, tokens_quota = 50000, tokens_reset_at = ? WHERE id = ?`,
      [new Date(Date.now() + 10 * 86400000).toISOString(), TEST_USER_ID],
    );
    const before = await queryOne<{ tokens_reset_at: string }>(
      'SELECT tokens_reset_at FROM users WHERE id = ?',
      [TEST_USER_ID],
    );
    await setUserPlan(TEST_USER_ID, 'pro');
    const after = await queryOne<{
      tokens_used: number;
      tokens_quota: number;
      tokens_reset_at: string;
    }>('SELECT tokens_used, tokens_quota, tokens_reset_at FROM users WHERE id = ?', [
      TEST_USER_ID,
    ]);
    expect(after?.tokens_used).toBe(40_000);
    expect(after?.tokens_quota).toBe(1_000_000);
    expect(after?.tokens_reset_at).toBe(before?.tokens_reset_at);
  });
});

// Critical #4: per-plan daily call limit (free=15, pro=300, team=2000).
// The counter is keyed by UTC day so it resets implicitly at midnight.
describe('tryConsumeDailyCall', () => {
  const TEST_USER_ID = 666_666_666;

  beforeAll(async () => {
    await db.ready();
    // Seed the user BEFORE setUserPlan — setUserPlan INSERTs a
    // subscriptions row that FKs to users(id).
    await queryRun(
      `INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (?, ?, ?)`,
      [TEST_USER_ID, 'daily-test@example.local', 'x'],
    );
    // Triggers ensureBillingSchema() which creates daily_call_counter.
    await setUserPlan(TEST_USER_ID, 'free');
  });

  beforeEach(async () => {
    // Clear any leftover counter for today so each case starts at 0.
    const day = new Date().toISOString().slice(0, 10);
    await queryRun(
      'DELETE FROM daily_call_counter WHERE user_id = ? AND day = ?',
      [TEST_USER_ID, day],
    );
  });

  it('returns ok=true and increments the counter on each call up to the limit', async () => {
    for (let i = 1; i <= dailyLimit('free'); i++) {
      const r = await tryConsumeDailyCall(TEST_USER_ID, 'free');
      expect(r.ok).toBe(true);
      expect(r.used).toBe(i);
      expect(r.limit).toBe(15);
    }
  });

  it('returns ok=false once the limit is reached', async () => {
    // Burn through the whole free quota.
    for (let i = 0; i < dailyLimit('free'); i++) {
      await tryConsumeDailyCall(TEST_USER_ID, 'free');
    }
    const r = await tryConsumeDailyCall(TEST_USER_ID, 'free');
    expect(r.ok).toBe(false);
    expect(r.used).toBe(15);
    expect(r.limit).toBe(15);
  });

  it('enforces the per-plan limit independently (free=15, pro=300)', async () => {
    // Free user exhausts at 15.
    for (let i = 0; i < 15; i++) {
      await tryConsumeDailyCall(TEST_USER_ID, 'free');
    }
    const freeHit = await tryConsumeDailyCall(TEST_USER_ID, 'free');
    expect(freeHit.ok).toBe(false);

    // Same user on the pro plan gets the pro limit (300) — the counter
    // is shared (per user, per day) so it already shows 15 used; the
    // next call should still succeed because pro allows 300.
    const proUnder = await tryConsumeDailyCall(TEST_USER_ID, 'pro');
    expect(proUnder.ok).toBe(true);
    expect(proUnder.limit).toBe(300);
    expect(proUnder.used).toBe(16); // 15 prior + this one
  });
});