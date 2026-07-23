/**
 * Subscription + token quota system.
 *
 * Two parallel concepts:
 * 1. `subscriptions` table — plan state (free / pro / team)
 * 2. `users` columns — `role` (user | admin), monthly token quota fields,
 *    and daily token safety-cap fields
 *
 * Token quota resets monthly. Per-plan quotas:
 *   free:  50,000 tokens / month +  15 calls / day
 *   pro: 1,000,000 tokens / month + 300 calls / day
 *   team: unlimited                  + 2000 calls / day
 */

import { db, queryOne, queryRun, withTransaction } from '@/lib/db';
import {
  PLAN_LABELS,
  PLAN_PRICES_USD,
  PLAN_PRICES_VND,
  type Plan,
} from '@/lib/subscription-plans';

export {
  PLAN_LABELS,
  PLAN_PRICES_USD,
  PLAN_PRICES_VND,
  type Plan,
} from '@/lib/subscription-plans';

export type Role = 'user' | 'admin';

export interface Subscription {
  user_id: number;
  plan: Plan;
  status: 'active' | 'canceled' | 'past_due' | 'incomplete';
  current_period_end: number | null;
  /** Number of consecutive payment failures recorded for this account. */
  payment_failed_count: number;
}

export interface UserAccount {
  id: number;
  email: string;
  name: string | null;
  role: Role;
  plan: Plan;
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string;
  subscription_status: Subscription['status'] | null;
  current_period_end: number | null;
  /** Dunning counter. Increments when a payment fails and resets on success. */
  payment_failed_count: number;
  /** Phase 3 (Agent 4): ISO timestamp of the user's most recent VietQR
   *  row that did NOT land in `confirmed`. Used by the VietQR retry
   *  banner.
   *  `null` if the user has never started a VietQR session. */
  vietqr_last_failed_at: string | null;
  /** Phase 3 (Agent 4): most-recent non-confirmed VietQR order_code, if
   *  any — surfaced to the UI so the banner can deep-link to a retry
   *  page that pre-populates the QR session. */
  vietqr_last_failed_order_code: string | null;
}

/* ====================================================================== */
/*  Schema                                                                */
/* ====================================================================== */

/**
 * Idempotent migrations for the users + subscriptions tables.
 * Safe to call on every request — uses CREATE IF NOT EXISTS and ALTER ... catch.
 */
export async function ensureBillingSchema(): Promise<void> {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id INTEGER PRIMARY KEY,
      plan TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      current_period_end INTEGER,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      payment_failed_count INTEGER NOT NULL DEFAULT 0,
      last_payment_failed_at TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  // Add role + token columns to users (idempotent — each ALTER wrapped to ignore "duplicate column" errors)
  const alters = [
    `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`,
    `ALTER TABLE users ADD COLUMN tokens_used INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN tokens_quota INTEGER NOT NULL DEFAULT 50000`,
    `ALTER TABLE users ADD COLUMN tokens_reset_at TEXT DEFAULT (datetime('now', 'start of month', '+1 month'))`,
    `ALTER TABLE users ADD COLUMN daily_tokens_used INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE users ADD COLUMN daily_tokens_reset_at TEXT`,
    // Phase 2 onboarding + digest state
    `ALTER TABLE users ADD COLUMN onboarded_at TEXT`,
    `ALTER TABLE users ADD COLUMN last_digest_at TEXT`,
    // Phase 5 — dunning
    `ALTER TABLE subscriptions ADD COLUMN payment_failed_count INTEGER NOT NULL DEFAULT 0`,
    `ALTER TABLE subscriptions ADD COLUMN last_payment_failed_at TEXT`,
  ];
  for (const sql of alters) {
    try {
      await db.queryRun(sql);
    } catch {
      /* column already exists */
    }
  }

  // Enhance events ledger — used by weekly digest to compute "prompts created"
  // and future "hours saved" telemetry.
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS enhance_events (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      prompt_id TEXT REFERENCES prompts(id) ON DELETE SET NULL,
      tokens_in INTEGER NOT NULL DEFAULT 0,
      tokens_out INTEGER NOT NULL DEFAULT 0,
      model TEXT,
      framework TEXT,
      language TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  try {
    await db.queryRun('CREATE INDEX IF NOT EXISTS idx_enhance_events_user_created ON enhance_events(user_id, created_at DESC)');
  } catch {
    /* index may already exist */
  }

  // Webhook deduplication ledger. The same table is reused for PayOS and
  // VND-provider dedup with gateway-prefixed event IDs, so one ledger covers
  // every active payment provider.
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS processed_events (
      event_id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      processed_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);
  // Add a `gateway` column to processed_events for fast filtering / metrics.
  // Idempotent ALTER — wrapped in try/catch since the column may already exist.
  try {
    await db.queryRun(
      `ALTER TABLE processed_events ADD COLUMN gateway TEXT DEFAULT 'stripe'`,
    );
  } catch {
    /* column already exists */
  }
  try {
    await db.queryRun(
      `CREATE INDEX IF NOT EXISTS idx_processed_events_gateway ON processed_events(gateway, processed_at DESC)`,
    );
  } catch {
    /* index may already exist */
  }

  // Daily call counter — Critical #4. Used by every AI route to enforce
  // the per-plan daily call limit (free: 15, pro: 300, team: 2000).
  // `day` is 'YYYY-MM-DD' UTC; the count resets implicitly when the day
  // rolls over. See `tryConsumeDailyCall`.
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS daily_call_counter (
      user_id INTEGER NOT NULL,
      day TEXT NOT NULL,
      calls INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day)
    )
  `);

  // Phase 3 — VAT invoices. Each invoice is uniquely numbered via
  // `invoice_counters` (monotonic per UTC month) and pinned to a payment
  // provider reference for reconciliation.
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      invoice_number TEXT UNIQUE NOT NULL,
      plan TEXT NOT NULL,
      amount_vnd INTEGER NOT NULL,
      vat_vnd INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'VND',
      status TEXT NOT NULL DEFAULT 'issued'
        CHECK (status IN ('draft','issued','paid','refunded','void')),
      issued_at TEXT NOT NULL DEFAULT (datetime('now')),
      paid_at TEXT,
      refunded_at TEXT,
      stripe_invoice_id TEXT,
      payos_order_code TEXT,
      pdf_path TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  await db.queryRun(
    `CREATE INDEX IF NOT EXISTS idx_invoices_user ON invoices(user_id, issued_at DESC)`,
  );
  await db.queryRun(`CREATE INDEX IF NOT EXISTS idx_invoices_paid ON invoices(paid_at)`);
  await db.queryRun(
    `CREATE INDEX IF NOT EXISTS idx_invoices_stripe ON invoices(stripe_invoice_id)`,
  );

  // Phase 4B (Agent Casso) — add `casso_reference` to vietqr_payments so the
  // Casso auto-confirm webhook can stamp the upstream bank transaction ID on
  // the row. Idempotent ALTER (wraps "duplicate column" errors).
  try {
    await db.queryRun(`ALTER TABLE vietqr_payments ADD COLUMN casso_reference TEXT`);
  } catch {
    /* column already exists */
  }

  // Monotonic per-period counter for invoice numbering. Keyed by
  // 'YYYY-MM' (UTC) so the same period bucket never sees a duplicate
  // number even under concurrent `generateInvoiceNumber()` calls — the
  // SELECT + INSERT/UPDATE pair runs inside a write transaction.
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS invoice_counters (
      period TEXT PRIMARY KEY,
      last_seq INTEGER NOT NULL DEFAULT 0
    )
  `);
}

/* ====================================================================== */
/*  Plan / quota tables                                                   */
/* ====================================================================== */

export function dailyLimit(plan: Plan): number {
  if (plan === 'team') return 2000;
  if (plan === 'pro') return 300;
  return 15;
}

export function dailyTokenCap(plan: Plan): number {
  if (plan === 'team') return 2_000_000;
  if (plan === 'pro') return 500_000;
  return 50_000;
}

function positiveIntegerEnv(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

/** Hard provider output ceiling for a single LLM request. */
export function maxOutputTokens(plan: Plan): number {
  if (plan === 'team') {
    return positiveIntegerEnv('LLM_MAX_OUTPUT_TOKENS_TEAM', 8_000);
  }
  if (plan === 'pro') {
    return positiveIntegerEnv('LLM_MAX_OUTPUT_TOKENS_PRO', 4_000);
  }
  return positiveIntegerEnv('LLM_MAX_OUTPUT_TOKENS_FREE', 1_000);
}

/**
 * Configuration for the usage-alert cron. Tuned via env vars:
 *   - LLM_DAILY_TOKEN_ALERT      (default 100_000 tokens / 24h ≈ $3-5 LLM cost)
 *   - LLM_MONTHLY_TOKEN_ALERT_PCT (default 80% of `tokens_quota`)
 */
export interface UsageAlertConfig {
  /** Hard daily token threshold (24h rolling window). Default 100k. */
  dailyThreshold: number;
  /** Monthly quota percentage that triggers a near-cap alert. Default 80. */
  monthlyThresholdPct: number;
}

export const DEFAULT_USAGE_ALERT_CONFIG: UsageAlertConfig = {
  dailyThreshold: 100_000,
  monthlyThresholdPct: 80,
};

/**
 * Pure threshold-check helper for the `/api/cron/usage-alert` job. Lives
 * in subscriptions.ts so the cron + unit tests share one implementation
 * (and so the threshold constants stay alongside the rest of the quota
 * bookkeeping).
 *
 * Returns `flagged: true` plus the list of reasons the user tripped:
 *   - 'daily'   — `dailyTokensLast24h >= config.dailyThreshold`
 *   - 'monthly' — `tokensUsed / tokens_quota >= config.monthlyThresholdPct%`
 *
 * Edge cases:
 *   - `tokensQuota = 0` (corrupted row) is treated as "no monthly
 *     quota" → the monthly branch is skipped, never divides by zero.
 *   - Team/unlimited accounts (`tokens_quota >= 10_000_000`) are exempt
 *     from the monthly near-cap warning — they have no cap to warn about.
 *     They can still trip the daily threshold.
 */
export function isUsageAlert(args: {
  tokensUsed: number;
  tokensQuota: number;
  dailyTokensLast24h: number;
  config?: Partial<UsageAlertConfig>;
}): { flagged: boolean; reasons: Array<'daily' | 'monthly'> } {
  const cfg: UsageAlertConfig = {
    dailyThreshold:
      args.config?.dailyThreshold ?? DEFAULT_USAGE_ALERT_CONFIG.dailyThreshold,
    monthlyThresholdPct:
      args.config?.monthlyThresholdPct ??
      DEFAULT_USAGE_ALERT_CONFIG.monthlyThresholdPct,
  };
  const reasons: Array<'daily' | 'monthly'> = [];

  // 1. Daily token spike — fires regardless of plan, since a runaway
  //    loop on a free account is still worth surfacing.
  if (args.dailyTokensLast24h >= cfg.dailyThreshold) {
    reasons.push('daily');
  }

  // 2. Monthly near-cap — skip when there's no quota to compare against
  //    (quota=0, an uninitialised row) or when the account is on the
  //    unlimited team tier (10M+ tokens).
  if (
    args.tokensQuota > 0 &&
    args.tokensQuota < 10_000_000 &&
    args.tokensUsed >= args.tokensQuota * (cfg.monthlyThresholdPct / 100)
  ) {
    reasons.push('monthly');
  }

  return { flagged: reasons.length > 0, reasons };
}

/**
 * Critical #4: the per-plan daily call limit (free=15, pro=300, team=2000)
 * is now enforced. `tryConsumeDailyCall` is called from every AI route
 * (enhance, test, refine, chain, image-enhance, batch, v1/enhance). It
 * returns `ok: false` when the user has hit the cap for the current UTC
 * day, in which case the route returns a 429 with `Retry-After: 86400`.
 *
 * Day rollover is implicit — each row is keyed by `YYYY-MM-DD` UTC, so a
 * new calendar day starts a fresh count without any explicit reset.
 *
 * Race window: two concurrent calls from the same user can both read
 * `current < limit` before either commits the increment, allowing the
 * limit to be exceeded by 1-2 calls under high concurrency. Acceptable
 * for a soft quota; tighten with a libSQL transaction if needed.
 */
export interface DailyCallResult {
  ok: boolean;
  used: number;
  limit: number;
}

export async function tryConsumeDailyCall(
  userId: number,
  plan: Plan,
): Promise<DailyCallResult> {
  await ensureBillingSchema();
  const limit = dailyLimit(plan);
  const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC
  const row = await queryOne<{ calls: number }>(
    'SELECT calls FROM daily_call_counter WHERE user_id = ? AND day = ?',
    [userId, day],
  );
  const current = row?.calls ?? 0;
  if (current >= limit) {
    return { ok: false, used: current, limit };
  }
  await queryRun(
    `INSERT INTO daily_call_counter (user_id, day, calls) VALUES (?, ?, 1)
     ON CONFLICT(user_id, day) DO UPDATE SET calls = calls + 1`,
    [userId, day],
  );
  return { ok: true, used: current + 1, limit };
}

export function tokenQuota(plan: Plan): number {
  if (plan === 'team') return 10_000_000;
  if (plan === 'pro') return 1_000_000;
  return 50_000;
}

export function isUnlimited(plan: Plan): boolean {
  return plan === 'team';
}

/* ====================================================================== */
/*  Central plan registry — single source of truth for prices + features  */
/* ====================================================================== */

/**
 * Marketing copy per plan, surfaced on /pricing and /settings.
 */
export const PLAN_FEATURES: Record<Plan, string[]> = {
  free: ['dailyLimit', 'monthlyTokens', 'support'],
  pro: ['allModels', 'dailyLimit', 'monthlyTokens', 'apiKey'],
  team: ['allModels', 'unlimited', 'apiKey', 'team', 'priority'],
};

/**
 * The minimum amount (VND) the admin-confirm guard will accept for a plan.
 * Lower than the actual price to give a small grace window (anti-typo, not
 * anti-fraud). Same as the legacy `EXPECTED_PLAN_MIN_VND` in confirm-vietqr
 * but pulled into the central registry.
 */
export const PLAN_MINIMUM_VND: Record<Exclude<Plan, 'free'>, number> = {
  pro: 199_000,
  team: 1_990_000,
};

export interface PlanInfo {
  name: string;
  monthlyVnd: number;
  yearlyVnd: number;
  monthlyUsd: number;
  yearlyUsd: number;
  features: string[];
}

export function getPlanInfo(plan: Plan): PlanInfo {
  return {
    name: PLAN_LABELS[plan],
    monthlyVnd: PLAN_PRICES_VND[plan].monthly,
    yearlyVnd: PLAN_PRICES_VND[plan].yearly,
    monthlyUsd: PLAN_PRICES_USD[plan].monthly,
    yearlyUsd: PLAN_PRICES_USD[plan].yearly,
    features: PLAN_FEATURES[plan],
  };
}

/**
 * True iff the given VND amount is at or above the minimum charged for `plan`.
 * Used by admin confirm + Casso auto-confirm + future VND refund flows.
 */
export function meetsPlanMinimum(plan: Exclude<Plan, 'free'>, amountVnd: number): boolean {
  return amountVnd >= PLAN_MINIMUM_VND[plan];
}

/* ====================================================================== */
/*  Plan-based feature gating (which models each plan can use)             */
/* ====================================================================== */

import type { AIModel } from '@/lib/types';

export const ALL_MODELS: AIModel[] = ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'];

const PLAN_MODEL_ACCESS: Record<Plan, AIModel[]> = {
  free: ['gemini-flash'],
  pro: ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'],
  team: ['claude-haiku', 'gpt-4o-mini', 'gemini-flash'],
};

export function modelsForPlan(plan: Plan): AIModel[] {
  return PLAN_MODEL_ACCESS[plan];
}

export function isModelAllowed(plan: Plan, model: AIModel): boolean {
  return PLAN_MODEL_ACCESS[plan].includes(model);
}

export const MODEL_LABELS: Record<AIModel, string> = {
  'claude-haiku': 'Claude Haiku 4.5',
  'gpt-4o-mini': 'GPT-4o mini',
  'gemini-flash': 'Gemini 2.5 Flash',
};

/* ====================================================================== */
/*  Read helpers                                                          */
/* ====================================================================== */

export async function getSubscription(userId: number): Promise<Subscription | null> {
  await ensureBillingSchema();
  return (await queryOne<Subscription>(
    'SELECT * FROM subscriptions WHERE user_id = ?',
    [userId],
  )) as Subscription | null;
}

/**
 * Payment failure counter for the account. This is used by the
 * provider-agnostic dunning dashboard and reminder route.
 */
export async function incrementPaymentFailed(userId: number): Promise<void> {
  await ensureBillingSchema();
  await queryRun(
    `UPDATE subscriptions
        SET payment_failed_count = payment_failed_count + 1,
            last_payment_failed_at = datetime('now'),
            updated_at = datetime('now')
      WHERE user_id = ?`,
    [userId],
  );
}

/**
 * Phase 5 dunning: reset the failed-payment counter (called when payment
 * succeeds after a failure streak).
 */
export async function resetPaymentFailed(userId: number): Promise<void> {
  await ensureBillingSchema();
  await queryRun(
    `UPDATE subscriptions
        SET payment_failed_count = 0,
            last_payment_failed_at = NULL,
            updated_at = datetime('now')
      WHERE user_id = ?`,
    [userId],
  );
}

/* ====================================================================== */
/*  Webhook dedup helpers (shared across all payment providers)          */
/* ====================================================================== */

/**
 * Check whether a webhook event has already been processed.
 *
 * Each caller passes a `gateway` (`payos`, `momo`, `vnpay`, `sepay`,
 * `casso`) and a stable `eventId` per provider. Returns true if the
 * event_id is already in `processed_events` — the caller should
 * short-circuit (ack the gateway and skip the handler).
 *
 * Use `recordWebhookEvent` after the handler completes to mark it
 * processed for future replays.
 */
export async function isWebhookEventProcessed(
  gateway: 'payos' | 'momo' | 'vnpay' | 'sepay' | 'casso',
  eventId: string,
): Promise<boolean> {
  await ensureBillingSchema();
  const fullId = `${gateway}:${eventId}`;
  const seen = await queryOne<{ 1: number }>(
    'SELECT 1 AS "1" FROM processed_events WHERE event_id = ?',
    [fullId],
  );
  return !!seen;
}

/**
 * Record a webhook event in the dedup table after successful processing.
 * Fail-open: if the INSERT errors (e.g. concurrent retry already inserted),
 * the next retry will hit `isWebhookEventProcessed` and short-circuit.
 */
export async function recordWebhookEvent(
  gateway: 'payos' | 'momo' | 'vnpay' | 'sepay' | 'casso',
  eventId: string,
  type: string,
): Promise<void> {
  await ensureBillingSchema();
  const fullId = `${gateway}:${eventId}`;
  try {
    await queryRun(
      `INSERT OR IGNORE INTO processed_events (event_id, type, gateway, processed_at)
       VALUES (?, ?, ?, datetime('now'))`,
      [fullId, type, gateway],
    );
  } catch (err) {
    console.error('[processed_events] insert failed', { gateway, eventId, type, err });
  }
}

export async function getUserPlan(userId: number): Promise<Plan> {
  const sub = await getSubscription(userId);
  if (!sub) return 'free';
  if (sub.status === 'active' && (sub.plan === 'pro' || sub.plan === 'team')) return sub.plan;
  return 'free';
}

export async function getUserRole(userId: number): Promise<Role> {
  const row = await queryOne<{ role: Role }>(
    'SELECT role FROM users WHERE id = ?',
    [userId],
  );
  return row?.role === 'admin' ? 'admin' : 'user';
}

export interface TokenUsage {
  used: number;
  quota: number;
  remaining: number;
  resetAt: string;
  unlimited: boolean;
  exceeded: boolean;
  dailyTokensUsed: number;
  dailyTokenCap: number;
  dailyTokensRemaining: number;
  dailyTokensResetAt: string;
  dailyExceeded: boolean;
}

interface TokenUsageRow {
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string | null;
  daily_tokens_used: number;
  daily_tokens_reset_at: string | null;
  plan: Plan | null;
  subscription_status: Subscription['status'] | null;
}

function planFromUsageRow(row: TokenUsageRow | null): Plan {
  if (
    row?.subscription_status === 'active' &&
    (row.plan === 'pro' || row.plan === 'team')
  ) {
    return row.plan;
  }
  return 'free';
}

function tokenUsageFromRow(row: TokenUsageRow | null): TokenUsage {
  const used = Number(row?.tokens_used ?? 0);
  const quota = Number(row?.tokens_quota ?? tokenQuota('free'));
  const resetAt = row?.tokens_reset_at ?? nextResetIso();
  const dailyTokensUsed = Number(row?.daily_tokens_used ?? 0);
  const cap = dailyTokenCap(planFromUsageRow(row));
  const dailyTokensResetAt = row?.daily_tokens_reset_at ?? nextDailyResetIso();
  const unlimited = quota >= 10_000_000;

  return {
    used,
    quota,
    remaining: unlimited ? Number.MAX_SAFE_INTEGER : Math.max(0, quota - used),
    resetAt,
    unlimited,
    exceeded: !unlimited && used >= quota,
    dailyTokensUsed,
    dailyTokenCap: cap,
    dailyTokensRemaining: Math.max(0, cap - dailyTokensUsed),
    dailyTokensResetAt,
    dailyExceeded: dailyTokensUsed >= cap,
  };
}

function usageWindowExpired(value: string | null | undefined): boolean {
  if (!value) return true;
  const timestamp = new Date(value).getTime();
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

/**
 * Compute monthly and daily token usage, atomically rolling expired windows
 * forward before returning the counters.
 */
export async function getTokenUsage(userId: number): Promise<TokenUsage> {
  await ensureBillingSchema();
  const selectSql = `SELECT u.tokens_used, u.tokens_quota, u.tokens_reset_at,
                            u.daily_tokens_used, u.daily_tokens_reset_at,
                            s.plan, s.status AS subscription_status
                       FROM users u
                       LEFT JOIN subscriptions s ON s.user_id = u.id
                      WHERE u.id = ?`;
  let row = await queryOne<TokenUsageRow>(selectSql, [userId]);

  const monthlyExpired = usageWindowExpired(row?.tokens_reset_at);
  const dailyExpired = usageWindowExpired(row?.daily_tokens_reset_at);
  if (monthlyExpired || dailyExpired) {
    const nextMonthlyReset = nextResetIso();
    const nextDailyReset = nextDailyResetIso();
    const reset = await withTransaction(async (tx) => {
      await tx.execute({
        sql: `UPDATE users
                 SET tokens_used = CASE
                       WHEN tokens_reset_at IS NULL OR datetime(tokens_reset_at) <= datetime('now')
                       THEN 0 ELSE tokens_used END,
                     tokens_reset_at = CASE
                       WHEN tokens_reset_at IS NULL OR datetime(tokens_reset_at) <= datetime('now')
                       THEN ? ELSE tokens_reset_at END,
                     daily_tokens_used = CASE
                       WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
                       THEN 0 ELSE daily_tokens_used END,
                     daily_tokens_reset_at = CASE
                       WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
                       THEN ? ELSE daily_tokens_reset_at END
               WHERE id = ?`,
        args: [nextMonthlyReset, nextDailyReset, userId],
      });
      return tx.execute({ sql: selectSql, args: [userId] });
    });
    row = (reset.rows[0] as unknown as TokenUsageRow | undefined) ?? null;
  }

  return tokenUsageFromRow(row);
}

export type TokenConsumeResult =
  | { ok: true; usage: TokenUsage }
  | { ok: false; usage: TokenUsage };

/**
 * Atomically increment the current UTC day's token counter when the plan's
 * safety cap has enough room. Expired windows reset as part of the same
 * conditional UPDATE, preventing concurrent requests from both overspending.
 */
export async function tryConsumeDailyTokens(
  userId: number,
  tokens: number,
  plan: Plan,
): Promise<TokenConsumeResult> {
  if (tokens <= 0) {
    return { ok: true, usage: await getTokenUsage(userId) };
  }

  await ensureBillingSchema();
  const cap = dailyTokenCap(plan);
  const nextReset = nextDailyResetIso();
  const r = await queryRun(
    `UPDATE users
        SET daily_tokens_used = CASE
              WHEN daily_tokens_reset_at IS NULL
                OR datetime(daily_tokens_reset_at) <= datetime('now')
              THEN ?
              ELSE daily_tokens_used + ?
            END,
            daily_tokens_reset_at = CASE
              WHEN daily_tokens_reset_at IS NULL
                OR datetime(daily_tokens_reset_at) <= datetime('now')
              THEN ?
              ELSE daily_tokens_reset_at
            END
      WHERE id = ?
        AND CASE
              WHEN daily_tokens_reset_at IS NULL
                OR datetime(daily_tokens_reset_at) <= datetime('now')
              THEN ?
              ELSE daily_tokens_used + ?
            END <= ?`,
    [tokens, tokens, nextReset, userId, tokens, tokens, cap],
  );

  const usage = await getTokenUsage(userId);
  return r.changes === 0 ? { ok: false, usage } : { ok: true, usage };
}

/**
 * Atomically increment tokens_used. Returns the new total. Will not write
 * if the user would exceed quota (returns current usage unchanged and
 * sets `exceeded: true`).
 */
export async function tryConsumeTokens(
  userId: number,
  tokens: number,
): Promise<TokenConsumeResult> {
  if (tokens <= 0) {
    const usage = await getTokenUsage(userId);
    return { ok: true, usage };
  }

  await ensureBillingSchema();
  // Atomic conditional update — only increments if within quota.
  const r = await queryRun(
    `UPDATE users
        SET tokens_used = tokens_used + ?,
            tokens_reset_at = CASE
              WHEN tokens_reset_at IS NULL OR tokens_reset_at <= datetime('now')
              THEN datetime('now', 'start of month', '+1 month')
              ELSE tokens_reset_at
            END
      WHERE id = ?
        AND (tokens_quota >= 10000000 OR tokens_used + ? <= tokens_quota)`,
    [tokens, userId, tokens],
  );

  if (r.changes === 0) {
    // Either user not found, or quota exceeded
    const usage = await getTokenUsage(userId);
    return { ok: false, usage };
  }
  const usage = await getTokenUsage(userId);
  return { ok: true, usage };
}

/**
 * Set the user's plan.
 *
 * - Upgrade (pro/team): raise `tokens_quota` immediately; keep `tokens_used`
 *   and the reset window intact so the user keeps whatever they've already
 *   consumed this month.
 * - Downgrade (free): reset `tokens_used = 0` and re-anchor
 *   `tokens_reset_at` to the first of next month. Without this, a Pro user
 *   who burned 800k tokens and then canceled would land on the free tier
 *   with `tokens_quota = 50_000` but `tokens_used = 800_000` — locked out
 *   for the rest of the month.
 */
export async function setUserPlan(
  userId: number,
  plan: Plan,
  options: { resetUsage?: boolean } = {},
): Promise<void> {
  await ensureBillingSchema();
  const newQuota = tokenQuota(plan);
  // #43: wrap the subscriptions upsert + the users update in a single
  // write transaction so a concurrent reader can't observe a half-applied
  // plan (e.g. subscriptions row says "pro" but users.tokens_quota is
  // still 50k). The auto-reset branch was already the most important to
  // make atomic; the upgrade branch is the same pattern.
  await withTransaction(async (tx) => {
    await tx.execute({
      sql: `INSERT INTO subscriptions (user_id, plan, status, updated_at)
            VALUES (?, ?, 'active', datetime('now'))
            ON CONFLICT(user_id) DO UPDATE SET
              plan = excluded.plan,
              status = 'active',
              updated_at = datetime('now')`,
      args: [userId, plan],
    });
    if (plan === 'free' || options.resetUsage) {
      const nextReset = nextResetIso();
      await tx.execute({
        sql: `UPDATE users
                SET tokens_used = 0,
                    tokens_reset_at = ?,
                    tokens_quota = ?
              WHERE id = ?`,
        args: [nextReset, newQuota, userId],
      });
    } else {
      await tx.execute({
        sql: 'UPDATE users SET tokens_quota = ? WHERE id = ?',
        args: [newQuota, userId],
      });
    }
  });
}

export async function setUserRole(userId: number, role: Role): Promise<void> {
  await ensureBillingSchema();
  await queryRun('UPDATE users SET role = ? WHERE id = ?', [role, userId]);
}

/* ====================================================================== */
/*  Helpers                                                               */
/* ====================================================================== */

function nextResetIso(): string {
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0);
  return next.toISOString();
}

function nextDailyResetIso(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString();
}

/**
 * Load full account state (user row joined with subscription) for /api/auth/me.
 *
 * Also auto-syncs the `role` column from the ADMIN_EMAILS env var so that
 * adding an email to that list immediately grants admin on next login
 * without requiring a DB migration.
 */
export async function getUserAccount(userId: number): Promise<UserAccount | null> {
  await ensureBillingSchema();

  // M8: Honor the reset window on the read path too. Without this, the
  // /api/auth/me response surfaces a stale tokens_used value when the
  // calendar month rolls over with no LLM traffic to trigger
  // getTokenUsage's auto-reset. The auto-reset branch below writes
  // 0 back to the row, so this is a no-op when not needed.
  const probe = await queryOne<{ tokens_reset_at: string | null }>(
    'SELECT tokens_reset_at FROM users WHERE id = ?',
    [userId],
  );
  if (probe?.tokens_reset_at && new Date(probe.tokens_reset_at).getTime() <= Date.now()) {
    const nextReset = nextResetIso();
    await queryRun(
      'UPDATE users SET tokens_used = 0, tokens_reset_at = ? WHERE id = ?',
      [nextReset, userId],
    );
  }

  const row = await queryOne<{
    id: number;
    email: string;
    name: string | null;
    role: Role;
    tokens_used: number;
    tokens_quota: number;
    tokens_reset_at: string;
    plan: Plan | null;
    status: Subscription['status'] | null;
    current_period_end: number | null;
    payment_failed_count: number;
  }>(
    `SELECT u.id, u.email, u.name, u.role, u.tokens_used, u.tokens_quota, u.tokens_reset_at,
            s.plan, s.status, s.current_period_end, s.payment_failed_count
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
      WHERE u.id = ?`,
    [userId],
  );
  if (!row) return null;

  // Auto-sync admin role from ADMIN_EMAILS env var
  const adminEmails = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const isAdminFromEnv = adminEmails.includes(row.email.toLowerCase());
  let effectiveRole: Role = row.role === 'admin' ? 'admin' : 'user';
  if (isAdminFromEnv && effectiveRole !== 'admin') {
    await queryRun('UPDATE users SET role = ? WHERE id = ?', ['admin', userId]);
    effectiveRole = 'admin';
  }

  const effectivePlan: Plan =
    row.plan && row.status === 'active' && (row.plan === 'pro' || row.plan === 'team')
      ? row.plan
      : 'free';

  // Phase 3 (Agent 4): parallel query for the most-recent VietQR row
  // that did NOT land in `confirmed`. Used by the VietQR dunning banner
  // on /billing. We mirror the read shape of the existing
  // payment_failed_count pattern — single left join, ordered DESC, no
  // destructive writes. Missing table / no rows → nulls.
  const vietqrRow = await queryOne<{ created_at: string; order_code: string }>(
    `SELECT created_at, order_code
       FROM vietqr_payments
      WHERE user_id = ?
        AND status != 'confirmed'
      ORDER BY datetime(created_at) DESC
      LIMIT 1`,
    [userId],
  ).catch(() => null);

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: effectiveRole,
    plan: effectivePlan,
    tokens_used: row.tokens_used,
    tokens_quota: row.tokens_quota,
    tokens_reset_at: row.tokens_reset_at,
    subscription_status: row.status,
    current_period_end: row.current_period_end,
    payment_failed_count: row.payment_failed_count ?? 0,
    vietqr_last_failed_at: vietqrRow?.created_at ?? null,
    vietqr_last_failed_order_code: vietqrRow?.order_code ?? null,
  };
}