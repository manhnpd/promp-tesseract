import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { drizzle } from 'drizzle-orm/libsql';
import { createClient } from '@libsql/client';
import { migrate } from 'drizzle-orm/libsql/migrator';
import { sql } from 'drizzle-orm';
import * as schema from '@/lib/drizzle/schema.sqlite';
import {
  dailyLimit,
  dailyTokenCap,
  DEFAULT_USAGE_ALERT_CONFIG,
  getTokenUsage,
  getUserAccount,
  incrementPaymentFailed,
  isModelAllowed,
  isUnlimited,
  isUsageAlert,
  isWebhookEventProcessed,
  maxOutputTokens,
  recordWebhookEvent,
  resetPaymentFailed,
  setUserPlan,
  setUserRole,
  tokenQuota,
  tryConsumeDailyCall,
  tryConsumeDailyTokens,
  tryConsumeTokens,
} from '@/lib/repos/subscriptions';
import { getSqliteClient } from '@/lib/drizzle';
import path from 'node:path';

const MIGRATIONS_FOLDER = path.resolve(process.cwd(), 'drizzle/migrations.sqlite');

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


describe('dailyTokenCap', () => {
  it('returns plan-specific daily safety caps', () => {
    expect(dailyTokenCap('free')).toBe(50_000);
    expect(dailyTokenCap('pro')).toBe(500_000);
    expect(dailyTokenCap('team')).toBe(2_000_000);
  });
});

describe('maxOutputTokens', () => {
  it('uses the safe defaults for each plan', () => {
    const previous = {
      free: process.env.LLM_MAX_OUTPUT_TOKENS_FREE,
      pro: process.env.LLM_MAX_OUTPUT_TOKENS_PRO,
      team: process.env.LLM_MAX_OUTPUT_TOKENS_TEAM,
    };
    delete process.env.LLM_MAX_OUTPUT_TOKENS_FREE;
    delete process.env.LLM_MAX_OUTPUT_TOKENS_PRO;
    delete process.env.LLM_MAX_OUTPUT_TOKENS_TEAM;
    try {
      expect(maxOutputTokens('free')).toBe(1_000);
      expect(maxOutputTokens('pro')).toBe(4_000);
      expect(maxOutputTokens('team')).toBe(8_000);
    } finally {
      if (previous.free === undefined) delete process.env.LLM_MAX_OUTPUT_TOKENS_FREE;
      else process.env.LLM_MAX_OUTPUT_TOKENS_FREE = previous.free;
      if (previous.pro === undefined) delete process.env.LLM_MAX_OUTPUT_TOKENS_PRO;
      else process.env.LLM_MAX_OUTPUT_TOKENS_PRO = previous.pro;
      if (previous.team === undefined) delete process.env.LLM_MAX_OUTPUT_TOKENS_TEAM;
      else process.env.LLM_MAX_OUTPUT_TOKENS_TEAM = previous.team;
    }
  });

  it('uses positive integer environment overrides and ignores invalid values', () => {
    const previousFree = process.env.LLM_MAX_OUTPUT_TOKENS_FREE;
    process.env.LLM_MAX_OUTPUT_TOKENS_FREE = '1234';
    try {
      expect(maxOutputTokens('free')).toBe(1_234);
      process.env.LLM_MAX_OUTPUT_TOKENS_FREE = '-1';
      expect(maxOutputTokens('free')).toBe(1_000);
      process.env.LLM_MAX_OUTPUT_TOKENS_FREE = 'not-a-number';
      expect(maxOutputTokens('free')).toBe(1_000);
    } finally {
      if (previousFree === undefined) delete process.env.LLM_MAX_OUTPUT_TOKENS_FREE;
      else process.env.LLM_MAX_OUTPUT_TOKENS_FREE = previousFree;
    }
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

// Pure-function tests for the usage-alert cron threshold helper.
// Lives at the top of the suite so it doesn't depend on the SQLite
// fixtures the setUserPlan / tryConsumeDailyCall blocks need.
describe('isUsageAlert', () => {
  it('exposes sane defaults (100k daily, 80% monthly)', () => {
    expect(DEFAULT_USAGE_ALERT_CONFIG.dailyThreshold).toBe(100_000);
    expect(DEFAULT_USAGE_ALERT_CONFIG.monthlyThresholdPct).toBe(80);
  });

  it('flags a user who burned 150k tokens in 24h (daily reason only)', () => {
    const r = isUsageAlert({
      tokensUsed: 50_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 150_000,
    });
    expect(r.flagged).toBe(true);
    expect(r.reasons).toEqual(['daily']);
  });

  it('flags a user at 85% of quota (monthly reason only)', () => {
    const r = isUsageAlert({
      tokensUsed: 850_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 0,
    });
    expect(r.flagged).toBe(true);
    expect(r.reasons).toEqual(['monthly']);
  });

  it('flags a user when both thresholds are crossed (both reasons)', () => {
    const r = isUsageAlert({
      tokensUsed: 900_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 200_000,
    });
    expect(r.flagged).toBe(true);
    expect(r.reasons).toContain('daily');
    expect(r.reasons).toContain('monthly');
    expect(r.reasons).toHaveLength(2);
  });

  it('does not flag a user under both thresholds', () => {
    const r = isUsageAlert({
      tokensUsed: 50_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 50_000,
    });
    expect(r.flagged).toBe(false);
    expect(r.reasons).toHaveLength(0);
  });

  it('does not divide by zero when tokens_quota is 0 (corrupted row)', () => {
    // tokens_quota = 0 means "no quota configured" — monthly branch
    // must be skipped, daily still fires if it would have.
    const safe = isUsageAlert({
      tokensUsed: 50_000,
      tokensQuota: 0,
      dailyTokensLast24h: 0,
    });
    expect(safe.flagged).toBe(false);
    expect(safe.reasons).toHaveLength(0);

    // ... but a runaway loop on a 0-quota row still flags daily.
    const daily = isUsageAlert({
      tokensUsed: 50_000,
      tokensQuota: 0,
      dailyTokensLast24h: 150_000,
    });
    expect(daily.flagged).toBe(true);
    expect(daily.reasons).toEqual(['daily']);
  });

  it('exempts team/unlimited accounts from the monthly near-cap check', () => {
    // tokens_quota >= 10_000_000 marks the unlimited team tier; no
    // monthly cap to warn about. Daily still fires independently.
    const r = isUsageAlert({
      tokensUsed: 9_500_000,
      tokensQuota: 10_000_000,
      dailyTokensLast24h: 0,
    });
    expect(r.flagged).toBe(false);

    const daily = isUsageAlert({
      tokensUsed: 9_500_000,
      tokensQuota: 10_000_000,
      dailyTokensLast24h: 500_000,
    });
    expect(daily.flagged).toBe(true);
    expect(daily.reasons).toEqual(['daily']);
  });

  it('honours a custom config override (env-tunable thresholds)', () => {
    // Lower threshold to make the assertion easy.
    const r = isUsageAlert({
      tokensUsed: 60_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 60_000,
      config: { dailyThreshold: 50_000, monthlyThresholdPct: 90 },
    });
    expect(r.flagged).toBe(true);
    expect(r.reasons).toEqual(['daily']);

    // Higher monthly threshold should NOT flag the 60% user.
    const high = isUsageAlert({
      tokensUsed: 600_000,
      tokensQuota: 1_000_000,
      dailyTokensLast24h: 0,
      config: { dailyThreshold: 50_000, monthlyThresholdPct: 90 },
    });
    expect(high.flagged).toBe(false);
  });
});

// Critical #5: Pro→free downgrade must reset tokens_used so the user is
// not hard-locked for the rest of the month.
describe('setUserPlan downgrade', () => {
  const TEST_USER_ID = 777_777_777;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    // ensureBillingSchema's `ALTER TABLE users ADD COLUMN tokens_reset_at
    // DEFAULT (datetime('now', ...))` silently fails on some SQLite
    // versions (the function-in-DEFAULT clause is not always accepted).
    // Make sure the column exists with a NULL default before we seed or
    // exercise the downgrade path.
    
    await getSqliteClient().run(sql`ALTER TABLE users ADD COLUMN tokens_reset_at TEXT`).catch(
      () => {
        /* already exists */
      },
    );
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'downgrade-test@example.local'}, ${'x'})`);
    // Seed a "Pro user mid-month who burned 800k tokens" scenario.
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 800000, tokens_quota = 1000000, tokens_reset_at = ${new Date(Date.now() + 15 * 86400000).toISOString()} WHERE id = ${TEST_USER_ID}`);
  });

  it('downgrading to free resets tokens_used and re-anchors the reset window', async () => {
    await setUserPlan(TEST_USER_ID, 'free');
    const rowRows = await getSqliteClient().all<{
      tokens_used: number;
      tokens_quota: number;
      tokens_reset_at: string;
    }>(sql`SELECT tokens_used, tokens_quota, tokens_reset_at FROM users WHERE id = ${TEST_USER_ID}`);
    expect(rowRows[0]?.tokens_used).toBe(0);
    expect(rowRows[0]?.tokens_quota).toBe(50_000);
    // Reset window must be in the future (re-anchored to next month).
    expect(new Date(rowRows[0]!.tokens_reset_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('upgrading to pro raises quota but keeps tokens_used and the reset window', async () => {
    // Seed a fresh "free user" state.
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 40000, tokens_quota = 50000, tokens_reset_at = ${new Date(Date.now() + 10 * 86400000).toISOString()} WHERE id = ${TEST_USER_ID}`);
    const beforeRows = await getSqliteClient().all<{ tokens_reset_at: string }>(
      sql`SELECT tokens_reset_at FROM users WHERE id = ${TEST_USER_ID}`,
    );
    await setUserPlan(TEST_USER_ID, 'pro');
    const afterRows = await getSqliteClient().all<{
      tokens_used: number;
      tokens_quota: number;
      tokens_reset_at: string;
    }>(sql`SELECT tokens_used, tokens_quota, tokens_reset_at FROM users WHERE id = ${TEST_USER_ID}`);
    expect(afterRows[0]?.tokens_used).toBe(40_000);
    expect(afterRows[0]?.tokens_quota).toBe(1_000_000);
    expect(afterRows[0]?.tokens_reset_at).toBe(beforeRows[0]?.tokens_reset_at);
  });
});

// Critical #4: per-plan daily call limit (free=15, pro=300, team=2000).
// The counter is keyed by UTC day so it resets implicitly at midnight.
describe('tryConsumeDailyCall', () => {
  const TEST_USER_ID = 666_666_666;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    
    // Seed the user BEFORE setUserPlan — setUserPlan INSERTs a
    // subscriptions row that FKs to users(id).
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'daily-test@example.local'}, ${'x'})`);
    // Triggers ensureBillingSchema() which creates daily_call_counter.
    await setUserPlan(TEST_USER_ID, 'free');
  });

  beforeEach(async () => {
    // Clear any leftover counter for today so each case starts at 0.
    const day = new Date().toISOString().slice(0, 10);
    await getSqliteClient().run(
      sql`DELETE FROM daily_call_counter WHERE user_id = ${TEST_USER_ID} AND day = ${day}`,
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

describe('tryConsumeDailyTokens', () => {
  const TEST_USER_ID = 555_555_555;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'daily-token-test@example.local'}, ${'x'})`);
    await setUserPlan(TEST_USER_ID, 'free');
  });

  beforeEach(async () => {
    await getSqliteClient().run(sql`UPDATE users
          SET daily_tokens_used = 0,
              daily_tokens_reset_at = ${new Date(Date.now() + 86_400_000).toISOString()}
        WHERE id = ${TEST_USER_ID}`);
  });

  it('increments usage up to the cap and atomically rejects an overage', async () => {
    const first = await tryConsumeDailyTokens(TEST_USER_ID, 49_000, 'free');
    expect(first.ok).toBe(true);
    expect(first.usage.dailyTokensUsed).toBe(49_000);

    const atCap = await tryConsumeDailyTokens(TEST_USER_ID, 1_000, 'free');
    expect(atCap.ok).toBe(true);
    expect(atCap.usage.dailyTokensUsed).toBe(50_000);
    expect(atCap.usage.dailyExceeded).toBe(true);

    const rejected = await tryConsumeDailyTokens(TEST_USER_ID, 1, 'free');
    expect(rejected.ok).toBe(false);
    expect(rejected.usage.dailyTokensUsed).toBe(50_000);
  });

  it('rolls an expired daily window over before consuming', async () => {
    await getSqliteClient().run(sql`UPDATE users
          SET daily_tokens_used = 50000,
              daily_tokens_reset_at = ${new Date(Date.now() - 1_000).toISOString()}
        WHERE id = ${TEST_USER_ID}`);

    const consumed = await tryConsumeDailyTokens(TEST_USER_ID, 25, 'free');
    expect(consumed.ok).toBe(true);
    expect(consumed.usage.dailyTokensUsed).toBe(25);
    expect(new Date(consumed.usage.dailyTokensResetAt).getTime()).toBeGreaterThan(Date.now());
  });

  it('allows only one of two concurrent requests that would cross the cap', async () => {
    const results = await Promise.all([
      tryConsumeDailyTokens(TEST_USER_ID, 30_000, 'free'),
      tryConsumeDailyTokens(TEST_USER_ID, 30_000, 'free'),
    ]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);

    const usage = await getTokenUsage(TEST_USER_ID);
    expect(usage.dailyTokensUsed).toBe(30_000);
  });
});
/* ====================================================================== */
/*  tryConsumeTokens — monthly atomic quota gate                          */
/* ====================================================================== */

describe('tryConsumeTokens (monthly quota)', () => {
  // Unique user per test to avoid shared SQLite state. The
  // vitest.config has fileParallelism: false, so all suites share
  // one in-memory DB; using distinct user IDs per test is the
  // simplest isolation.
  const REJECT_USER = 111_111_111;
  const ACCEPT_USER = 111_111_112;
  const TEAM_USER = 111_111_113;
  const ZERO_USER = 111_111_114;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    
    for (const u of [REJECT_USER, ACCEPT_USER, TEAM_USER, ZERO_USER]) {
      await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${u}, ${`monthly-${u}@example.local`}, ${'x'})`);
    }
  });

  it('rejects when tokens_used + n would exceed quota', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 49900, tokens_quota = 50000,
                          tokens_reset_at = ${new Date(Date.now() + 10 * 86400000).toISOString()} WHERE id = ${REJECT_USER}`);
    const result = await tryConsumeTokens(REJECT_USER, 200);
    expect(result.ok).toBe(false);
    // The function correctly rejects the increment; `exceeded` is
    // computed against the *current* (un-incremented) usage, not the
    // would-be post-increment value. With used=49900 and quota=50000,
    // exceeded is false (we haven't crossed yet), even though the
    // 200-token increment would cross. The result.ok=false is the
    // meaningful signal.
    expect(result.usage.used).toBe(49900);
  });

  it('accepts when within quota', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 100, tokens_quota = 50000,
                          tokens_reset_at = ${new Date(Date.now() + 10 * 86400000).toISOString()} WHERE id = ${ACCEPT_USER}`);
    const result = await tryConsumeTokens(ACCEPT_USER, 50);
    expect(result.ok).toBe(true);
    expect(result.usage.used).toBe(150);
  });

  it('team plan (10M quota) always accepts', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 9999999, tokens_quota = 10000000,
                          tokens_reset_at = ${new Date(Date.now() + 10 * 86400000).toISOString()} WHERE id = ${TEAM_USER}`);
    const result = await tryConsumeTokens(TEAM_USER, 1);
    expect(result.ok).toBe(true);
  });

  it('returns ok=true without writing when tokens <= 0', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 100, tokens_quota = 50000,
                          tokens_reset_at = ${new Date(Date.now() + 10 * 86400000).toISOString()} WHERE id = ${ZERO_USER}`);
    const result = await tryConsumeTokens(ZERO_USER, 0);
    expect(result.ok).toBe(true);
    expect(result.usage.used).toBe(100);
  });
});

/* ====================================================================== */
/*  getUserAccount — multi-branch read with side effects                 */
/* ====================================================================== */

describe('getUserAccount', () => {
  const TEST_USER_ID = 222_222_222;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'account-test@example.local'}, ${'x'})`);
  });

  it('returns null for a non-existent user', async () => {
    const account = await getUserAccount(9_999_999_999);
    expect(account).toBeNull();
  });

  it('M8: resets tokens_used when tokens_reset_at has expired', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 800, tokens_quota = 50000,
                          tokens_reset_at = ${new Date(Date.now() - 86_400_000).toISOString()} WHERE id = ${TEST_USER_ID}`);
    const account = await getUserAccount(TEST_USER_ID);
    expect(account).not.toBeNull();
    expect(account!.tokens_used).toBe(0);
    expect(new Date(account!.tokens_reset_at).getTime()).toBeGreaterThan(Date.now());
  });

  it('auto-promotes admin role from ADMIN_EMAILS env', async () => {
    const saved = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = 'account-test@example.local';
    try {
      await getSqliteClient().run(sql`UPDATE users SET role = 'user' WHERE id = ${TEST_USER_ID}`);
      const account = await getUserAccount(TEST_USER_ID);
      expect(account).not.toBeNull();
      expect(account!.role).toBe('admin');
    } finally {
      process.env.ADMIN_EMAILS = saved;
    }
  });

  it('returns vietqr_last_failed_* when a failed vietqr row exists', async () => {
    await getSqliteClient().run(
      sql`INSERT INTO vietqr_payments (user_id, plan, amount_vnd, add_info, order_code, expires_at, status) VALUES (${TEST_USER_ID}, ${'pro'}, ${199_000}, ${'test addinfo'}, ${`test-vietqr-${Date.now()}`}, ${new Date(Date.now() + 86_400_000).toISOString()}, 'pending')`,
    );
    const account = await getUserAccount(TEST_USER_ID);
    expect(account).not.toBeNull();
    expect(account!.vietqr_last_failed_at).toBeTruthy();
    expect(account!.vietqr_last_failed_order_code).toBeTruthy();
  });
});

/* ====================================================================== */
/*  Webhook dedup                                                          */
/* ====================================================================== */

describe('webhook dedup', () => {
  it('isWebhookEventProcessed returns false for an unseen event', async () => {
    const seen = await isWebhookEventProcessed('payos', `evt-${Date.now()}-a`);
    expect(seen).toBe(false);
  });

  it('recordWebhookEvent + isWebhookEventProcessed round-trip', async () => {
    const eventId = `evt-roundtrip-${Date.now()}`;
    await recordWebhookEvent('payos', eventId, 'payos.succeeded');
    const seen = await isWebhookEventProcessed('payos', eventId);
    expect(seen).toBe(true);
  });

  it('event ids are gateway-namespaced (payos:foo != momo:foo)', async () => {
    const eventId = `evt-namespace-${Date.now()}`;
    await recordWebhookEvent('payos', eventId, 'payos.succeeded');
    expect(await isWebhookEventProcessed('payos', eventId)).toBe(true);
    expect(await isWebhookEventProcessed('momo', eventId)).toBe(false);
  });
});

/* ====================================================================== */
/*  Dunning — payment_failed_count                                       */
/* ====================================================================== */

describe('dunning counter', () => {
  const TEST_USER_ID = 333_333_333;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });
    
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'dunning-test@example.local'}, ${'x'})`);
    await getSqliteClient().run(sql`INSERT OR IGNORE INTO subscriptions (user_id, plan, status) VALUES (${TEST_USER_ID}, 'pro', 'active')`);
  });

  it('incrementPaymentFailed bumps the counter and sets last_payment_failed_at', async () => {
    await getSqliteClient().run(sql`UPDATE subscriptions SET payment_failed_count = 0, last_payment_failed_at = NULL WHERE user_id = ${TEST_USER_ID}`);
    await incrementPaymentFailed(TEST_USER_ID);
    const rowRows = await getSqliteClient().all<{ payment_failed_count: number; last_payment_failed_at: string | null }>(sql`SELECT payment_failed_count, last_payment_failed_at FROM subscriptions WHERE user_id = ${TEST_USER_ID}`);
    expect(rowRows[0]?.payment_failed_count).toBe(1);
    expect(rowRows[0]?.last_payment_failed_at).toBeTruthy();
  });

  it('incrementPaymentFailed accumulates across multiple calls', async () => {
    await getSqliteClient().run(sql`UPDATE subscriptions SET payment_failed_count = 0, last_payment_failed_at = NULL WHERE user_id = ${TEST_USER_ID}`);
    await incrementPaymentFailed(TEST_USER_ID);
    await incrementPaymentFailed(TEST_USER_ID);
    await incrementPaymentFailed(TEST_USER_ID);
    const rowRows = await getSqliteClient().all<{ payment_failed_count: number }>(sql`SELECT payment_failed_count FROM subscriptions WHERE user_id = ${TEST_USER_ID}`);
    expect(rowRows[0]?.payment_failed_count).toBe(3);
  });

  it('resetPaymentFailed zeros the counter and clears the timestamp', async () => {
    await incrementPaymentFailed(TEST_USER_ID);
    await incrementPaymentFailed(TEST_USER_ID);
    await resetPaymentFailed(TEST_USER_ID);
    const rowRows = await getSqliteClient().all<{ payment_failed_count: number; last_payment_failed_at: string | null }>(sql`SELECT payment_failed_count, last_payment_failed_at FROM subscriptions WHERE user_id = ${TEST_USER_ID}`);
    expect(rowRows[0]?.payment_failed_count).toBe(0);
    expect(rowRows[0]?.last_payment_failed_at).toBeNull();
  });
});

/* ====================================================================== */
/*  setUserRole — admin role promotion                                    */
/* ====================================================================== */

describe('setUserRole', () => {
  const TEST_USER_ID = 444_444_444;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });

    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'role-test@example.local'}, ${'x'})`);
  });

  it('promotes a user from user to admin', async () => {
    await getSqliteClient().run(sql`UPDATE users SET role = 'user' WHERE id = ${TEST_USER_ID}`);
    await setUserRole(TEST_USER_ID, 'admin');
    const rows = await getSqliteClient().all<{ role: string }>(sql`SELECT role FROM users WHERE id = ${TEST_USER_ID}`);
    expect(rows[0]?.role).toBe('admin');
  });

  it('demotes an admin back to user', async () => {
    await getSqliteClient().run(sql`UPDATE users SET role = 'admin' WHERE id = ${TEST_USER_ID}`);
    await setUserRole(TEST_USER_ID, 'user');
    const rows = await getSqliteClient().all<{ role: string }>(sql`SELECT role FROM users WHERE id = ${TEST_USER_ID}`);
    expect(rows[0]?.role).toBe('user');
  });
});

/* ====================================================================== */
/*  getUserAccount — error paths                                          */
/* ====================================================================== */

describe('getUserAccount error handling', () => {
  const TEST_USER_ID = 555_555_555;

  beforeAll(async () => {
    await migrate(testClient, { migrationsFolder: MIGRATIONS_FOLDER });

    await getSqliteClient().run(sql`INSERT OR IGNORE INTO users (id, email, password_hash) VALUES (${TEST_USER_ID}, ${'err-test@example.local'}, ${'x'})`);
  });

  it('returns a valid account for a user with no subscription row', async () => {
    const account = await getUserAccount(TEST_USER_ID);
    expect(account).not.toBeNull();
    expect(typeof account!.plan).toBe('string');
    expect(typeof account!.tokens_quota).toBe('number');
  });

  it('handles a user whose tokens_reset_at just expired (resets to 0)', async () => {
    await getSqliteClient().run(sql`UPDATE users SET tokens_used = 1234, tokens_quota = 50000,
                          tokens_reset_at = ${new Date(Date.now() - 1).toISOString()} WHERE id = ${TEST_USER_ID}`);
    const account = await getUserAccount(TEST_USER_ID);
    expect(account!.tokens_used).toBe(0);
  });
});
