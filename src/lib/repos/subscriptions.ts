/**
 * Subscriptions + token quota repository — Phase A (sub-task #1e.7).
 *
 * Drizzle port of the legacy `src/lib/subscriptions.ts`. Public API
 * preserved 1:1 so every existing caller (every AI/billing/payment
 * route) keeps working without a rewrite.
 *
 * Risk note: this is the auth + billing critical path. The port
 * must be a drop-in replacement for the legacy implementation —
 * every function signature, return shape, and side effect must match.
 * Verify by:
 *   1. Running `npm test` — the existing subscriptions.test.ts hits
 *      24 cases against the public API.
 *   2. Manual smoke test on a Vercel preview before merging
 *      (`/api/enhance` end-to-end with a real LLM call).
 */
import { and, eq, sql, desc, inArray } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users, subscriptions, dailyCallCounter, processedEvents, vietqrPayments,
} from '@/lib/drizzle/schema.sqlite';
import { asRepoError } from '@/lib/drizzle/errors';
import {
  PLAN_LABELS, PLAN_PRICES_USD, PLAN_PRICES_VND, type Plan,
} from '@/lib/subscription-plans';

// ───────────────────────────────────────────────────────────────────────
//  Re-exports — keep the public surface area identical.
// ───────────────────────────────────────────────────────────────────────
export {
  PLAN_LABELS, PLAN_PRICES_USD, PLAN_PRICES_VND, type Plan,
} from '@/lib/subscription-plans';

export type Role = 'user' | 'admin';

export interface Subscription {
  user_id: number;
  plan: Plan;
  status: 'active' | 'canceled' | 'past_due' | 'incomplete';
  current_period_end: number | null;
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
  payment_failed_count: number;
  vietqr_last_failed_at: string | null;
  vietqr_last_failed_order_code: string | null;
}

/* ====================================================================== */
/*  ensureBillingSchema — no-op (Drizzle migrations own the schema)        */
/* ====================================================================== */

/**
 * @deprecated Drizzle migrations own the schema. This is a no-op kept
 * for 1e.7 backward compat — every call site in the legacy
 * subscriptions.ts + downstream routes does `await ensureBillingSchema()`
 * before touching a table. Will be removed in 1f.
 */
export async function ensureBillingSchema(): Promise<void> {
  // drizzle/migrations.sqlite/0000_*.sql creates every table the legacy
  // function created: subscriptions, users (with all billing columns),
  // enhance_events, processed_events, daily_call_counter, invoices,
  // invoice_counters. The vietqr_payments casso_reference ALTER is
  // baked into the schema. No-op here.
}

/* ====================================================================== */
/*  Pure helpers — unchanged, no DB                                      */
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

export interface UsageAlertConfig {
  dailyThreshold: number;
  monthlyThresholdPct: number;
}

export const DEFAULT_USAGE_ALERT_CONFIG: UsageAlertConfig = {
  dailyThreshold: 100_000,
  monthlyThresholdPct: 80,
};

export function isUsageAlert(args: {
  tokensUsed: number;
  tokensQuota: number;
  dailyTokensLast24h: number;
  config?: Partial<UsageAlertConfig>;
}): { flagged: boolean; reasons: Array<'daily' | 'monthly'> } {
  const cfg: UsageAlertConfig = {
    dailyThreshold: args.config?.dailyThreshold ?? DEFAULT_USAGE_ALERT_CONFIG.dailyThreshold,
    monthlyThresholdPct:
      args.config?.monthlyThresholdPct ?? DEFAULT_USAGE_ALERT_CONFIG.monthlyThresholdPct,
  };
  const reasons: Array<'daily' | 'monthly'> = [];
  if (args.dailyTokensLast24h >= cfg.dailyThreshold) reasons.push('daily');
  if (
    args.tokensQuota > 0 &&
    args.tokensQuota < 10_000_000 &&
    args.tokensUsed >= args.tokensQuota * (cfg.monthlyThresholdPct / 100)
  ) {
    reasons.push('monthly');
  }
  return { flagged: reasons.length > 0, reasons };
}

export interface DailyCallResult {
  ok: boolean;
  used: number;
  limit: number;
}

export function tokenQuota(plan: Plan): number {
  if (plan === 'team') return 10_000_000;
  if (plan === 'pro') return 1_000_000;
  return 50_000;
}

export function isUnlimited(plan: Plan): boolean {
  return plan === 'team';
}

export const PLAN_FEATURES: Record<Plan, string[]> = {
  free: ['dailyLimit', 'monthlyTokens', 'support'],
  pro: ['allModels', 'dailyLimit', 'monthlyTokens', 'apiKey'],
  team: ['allModels', 'unlimited', 'apiKey', 'team', 'priority'],
};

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

export function meetsPlanMinimum(plan: Exclude<Plan, 'free'>, amountVnd: number): boolean {
  return amountVnd >= PLAN_MINIMUM_VND[plan];
}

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
/*  Internal helpers (unchanged logic)                                   */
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

function usageWindowExpired(value: string | null | undefined): boolean {
  if (!value) return true;
  const timestamp = new Date(value).getTime();
  return !Number.isFinite(timestamp) || timestamp <= Date.now();
}

/* ====================================================================== */
/*  Daily call counter — Critical #4                                     */
/* ====================================================================== */

export async function tryConsumeDailyCall(
  userId: number,
  plan: Plan,
): Promise<DailyCallResult> {
  const db = getSqliteClient();
  const limit = dailyLimit(plan);
  const day = new Date().toISOString().slice(0, 10); // YYYY-MM-DD UTC
  try {
    const row = await db
      .select({ calls: dailyCallCounter.calls })
      .from(dailyCallCounter)
      .where(and(eq(dailyCallCounter.userId, userId), eq(dailyCallCounter.day, day)))
      .limit(1);
    const current = row[0]?.calls ?? 0;
    if (current >= limit) return { ok: false, used: current, limit };

    // INSERT...ON CONFLICT DO UPDATE = the legacy `INSERT INTO ... ON
    // CONFLICT(user_id, day) DO UPDATE SET calls = calls + 1` clause.
    await db
      .insert(dailyCallCounter)
      .values({ userId, day, calls: 1 })
      .onConflictDoUpdate({
        target: [dailyCallCounter.userId, dailyCallCounter.day],
        set: { calls: sql`${dailyCallCounter.calls} + 1` },
      });
    return { ok: true, used: current + 1, limit };
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  Subscription reads + writes                                          */
/* ====================================================================== */

export async function getSubscription(userId: number): Promise<Subscription | null> {
  const db = getSqliteClient();
  try {
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      user_id: r.userId,
      plan: r.plan,
      status: r.status,
      current_period_end: r.currentPeriodEnd,
      payment_failed_count: r.paymentFailedCount,
    };
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function incrementPaymentFailed(userId: number): Promise<void> {
  const db = getSqliteClient();
  try {
    await db
      .update(subscriptions)
      .set({
        paymentFailedCount: sql`${subscriptions.paymentFailedCount} + 1`,
        lastPaymentFailedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
        updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      })
      .where(eq(subscriptions.userId, userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function resetPaymentFailed(userId: number): Promise<void> {
  const db = getSqliteClient();
  try {
    await db
      .update(subscriptions)
      .set({
        paymentFailedCount: 0,
        lastPaymentFailedAt: null,
        updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      })
      .where(eq(subscriptions.userId, userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  Webhook dedup                                                          */
/* ====================================================================== */

export async function isWebhookEventProcessed(
  gateway: 'payos' | 'momo' | 'vnpay' | 'sepay' | 'casso' | 'stripe',
  eventId: string,
): Promise<boolean> {
  const db = getSqliteClient();
  try {
    const fullId = `${gateway}:${eventId}`;
    const rows = await db
      .select({ eid: processedEvents.eventId })
      .from(processedEvents)
      .where(eq(processedEvents.eventId, fullId))
      .limit(1);
    return rows.length > 0;
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function recordWebhookEvent(
  gateway: 'payos' | 'momo' | 'vnpay' | 'sepay' | 'casso' | 'stripe',
  eventId: string,
  type: string,
): Promise<void> {
  const db = getSqliteClient();
  try {
    const fullId = `${gateway}:${eventId}`;
    // INSERT OR IGNORE on the PK. Fail-open: any error is logged but
    // not thrown — the next retry will hit isWebhookEventProcessed
    // and short-circuit.
    await db
      .insert(processedEvents)
      .values({ eventId: fullId, type, gateway })
      .onConflictDoNothing();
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
  const db = getSqliteClient();
  try {
    const rows = await db
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    return rows[0]?.role === 'admin' ? 'admin' : 'user';
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  Token usage — getTokenUsage, tryConsumeDailyTokens, tryConsumeTokens */
/* ====================================================================== */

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
  tokens_used: number | null;
  tokens_quota: number | null;
  tokens_reset_at: string | null;
  daily_tokens_used: number | null;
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

/**
 * Compute monthly and daily token usage, atomically rolling expired
 * windows forward before returning the counters. Wrapped in a
 * transaction so concurrent calls don't see a half-applied reset.
 */
export async function getTokenUsage(userId: number): Promise<TokenUsage> {
  const db = getSqliteClient();
  try {
    // The legacy raw query is a SELECT joining users + subscriptions.
    // We replicate it with Drizzle's join builder, mapping back to the
    // snake_case shape used by tokenUsageFromRow().
    const initial = await db
      .select({
        tokensUsed: users.tokensUsed,
        tokensQuota: users.tokensQuota,
        tokensResetAt: users.tokensResetAt,
        dailyTokensUsed: users.dailyTokensUsed,
        dailyTokensResetAt: users.dailyTokensResetAt,
        plan: subscriptions.plan,
        subscriptionStatus: subscriptions.status,
      })
      .from(users)
      .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    let row: TokenUsageRow | null = initial[0]
      ? {
          tokens_used: initial[0].tokensUsed,
          tokens_quota: initial[0].tokensQuota,
          tokens_reset_at: initial[0].tokensResetAt,
          daily_tokens_used: initial[0].dailyTokensUsed,
          daily_tokens_reset_at: initial[0].dailyTokensResetAt,
          plan: initial[0].plan,
          subscription_status: initial[0].subscriptionStatus,
        }
      : null;

    const monthlyExpired = usageWindowExpired(row?.tokens_reset_at);
    const dailyExpired = usageWindowExpired(row?.daily_tokens_reset_at);
    if (monthlyExpired || dailyExpired) {
      const nextMonthlyReset = nextResetIso();
      const nextDailyReset = nextDailyResetIso();
      // Atomic reset + re-read inside a transaction.
      row = await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({
            // The legacy CASE expression resets only the columns whose
            // window has expired. The other columns stay as-is.
            tokensUsed: sql`CASE
              WHEN tokens_reset_at IS NULL OR datetime(tokens_reset_at) <= datetime('now')
              THEN 0 ELSE tokens_used END`,
            tokensResetAt: sql`CASE
              WHEN tokens_reset_at IS NULL OR datetime(tokens_reset_at) <= datetime('now')
              THEN ${nextMonthlyReset} ELSE tokens_reset_at END`,
            dailyTokensUsed: sql`CASE
              WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
              THEN 0 ELSE daily_tokens_used END`,
            dailyTokensResetAt: sql`CASE
              WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
              THEN ${nextDailyReset} ELSE daily_tokens_reset_at END`,
          })
          .where(eq(users.id, userId));

        // Re-read inside the same transaction.
        const after = await tx
          .select({
            tokensUsed: users.tokensUsed,
            tokensQuota: users.tokensQuota,
            tokensResetAt: users.tokensResetAt,
            dailyTokensUsed: users.dailyTokensUsed,
            dailyTokensResetAt: users.dailyTokensResetAt,
            plan: subscriptions.plan,
            subscriptionStatus: subscriptions.status,
          })
          .from(users)
          .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
          .where(eq(users.id, userId))
          .limit(1);
        return after[0]
          ? {
              tokens_used: after[0].tokensUsed,
              tokens_quota: after[0].tokensQuota,
              tokens_reset_at: after[0].tokensResetAt,
              daily_tokens_used: after[0].dailyTokensUsed,
              daily_tokens_reset_at: after[0].dailyTokensResetAt,
              plan: after[0].plan,
              subscription_status: after[0].subscriptionStatus,
            }
          : null;
      });
    }

    return tokenUsageFromRow(row);
  } catch (err) {
    throw asRepoError(err);
  }
}

export type TokenConsumeResult =
  | { ok: true; usage: TokenUsage }
  | { ok: false; usage: TokenUsage };

/**
 * Atomically increment the daily token counter when the cap has room.
 * Expired windows reset as part of the same conditional UPDATE.
 */
export async function tryConsumeDailyTokens(
  userId: number,
  tokens: number,
  plan: Plan,
): Promise<TokenConsumeResult> {
  if (tokens <= 0) {
    return { ok: true, usage: await getTokenUsage(userId) };
  }
  const db = getSqliteClient();
  const cap = dailyTokenCap(plan);
  const nextReset = nextDailyResetIso();
  try {
    const r = await db
      .update(users)
      .set({
        dailyTokensUsed: sql`CASE
          WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
          THEN ${tokens}
          ELSE daily_tokens_used + ${tokens}
        END`,
        dailyTokensResetAt: sql`CASE
          WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
          THEN ${nextReset}
          ELSE daily_tokens_reset_at
        END`,
      })
      .where(
        and(
          eq(users.id, userId),
          // The cap-check mirror — atomic guard so a concurrent caller
          // can't push the counter past the cap.
          sql`CASE
            WHEN daily_tokens_reset_at IS NULL OR datetime(daily_tokens_reset_at) <= datetime('now')
            THEN ${tokens}
            ELSE daily_tokens_used + ${tokens}
          END <= ${cap}`,
        ),
      )
      .returning({ id: users.id });

    const usage = await getTokenUsage(userId);
    return r.length === 0 ? { ok: false, usage } : { ok: true, usage };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Atomically increment tokens_used. Returns the new total. Will not
 * write if the user would exceed quota (returns current usage
 * unchanged and sets `exceeded: true`).
 *
 * The legacy SQL was:
 *   UPDATE users SET tokens_used = tokens_used + ?,
 *                    tokens_reset_at = CASE
 *                      WHEN tokens_reset_at IS NULL OR tokens_reset_at <= datetime('now')
 *                      THEN datetime('now', 'start of month', '+1 month')
 *                      ELSE tokens_reset_at
 *                    END
 *   WHERE id = ?
 *     AND (tokens_quota >= 10000000 OR tokens_used + ? <= tokens_quota)
 *
 * The 10000000 sentinel = the team plan's quota = "unlimited".
 */
export async function tryConsumeTokens(
  userId: number,
  tokens: number,
): Promise<TokenConsumeResult> {
  if (tokens <= 0) {
    const usage = await getTokenUsage(userId);
    return { ok: true, usage };
  }
  const db = getSqliteClient();
  try {
    const r = await db
      .update(users)
      .set({
        tokensUsed: sql`${users.tokensUsed} + ${tokens}`,
        tokensResetAt: sql`CASE
          WHEN tokens_reset_at IS NULL OR tokens_reset_at <= datetime('now')
          THEN datetime('now', 'start of month', '+1 month')
          ELSE tokens_reset_at
        END`,
      })
      .where(
        and(
          eq(users.id, userId),
          sql`(${users.tokensQuota} >= 10000000 OR ${users.tokensUsed} + ${tokens} <= ${users.tokensQuota})`,
        ),
      )
      .returning({ id: users.id });

    const usage = await getTokenUsage(userId);
    return r.length === 0 ? { ok: false, usage } : { ok: true, usage };
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Set the user's plan. Upgrade: raise `tokens_quota` immediately.
 * Downgrade: reset `tokens_used = 0` and re-anchor `tokens_reset_at`.
 * Wrapped in a single write transaction so a concurrent reader
 * can't observe a half-applied plan.
 */
export async function setUserPlan(
  userId: number,
  plan: Plan,
  options: { resetUsage?: boolean } = {},
): Promise<void> {
  const db = getSqliteClient();
  const newQuota = tokenQuota(plan);
  try {
    await db.transaction(async (tx) => {
      // Upsert subscription row.
      await tx
        .insert(subscriptions)
        .values({ userId, plan, status: 'active' })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: { plan, status: 'active', updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))` },
        });

      if (plan === 'free' || options.resetUsage) {
        const nextReset = nextResetIso();
        await tx
          .update(users)
          .set({ tokensUsed: 0, tokensResetAt: nextReset, tokensQuota: newQuota })
          .where(eq(users.id, userId));
      } else {
        await tx
          .update(users)
          .set({ tokensQuota: newQuota })
          .where(eq(users.id, userId));
      }
    });
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function setUserRole(userId: number, role: Role): Promise<void> {
  const db = getSqliteClient();
  try {
    await db.update(users).set({ role }).where(eq(users.id, userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Phase E2 (Stripe): upsert the subscription row + clear payment-failure
 * counters when a Stripe `checkout.session.completed` webhook arrives.
 * Lives here so the Stripe webhook handler in `src/lib/payment/stripe.ts`
 * can stay out of the repo-boundary lint rule (only `repos/*` and
 * `drizzle/*` may import the Drizzle schema directly).
 *
 * Returns the previous plan so callers can log a meaningful transition.
 */
export async function markStripeSubscriptionActive(args: {
  userId: number;
  plan: Plan;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: number | null;
}): Promise<Plan> {
  const db = getSqliteClient();
  const previous = await getUserPlan(args.userId);
  try {
    await db
      .insert(subscriptions)
      .values({
        userId: args.userId,
        plan: args.plan,
        status: 'active',
        stripeCustomerId: args.stripeCustomerId,
        stripeSubscriptionId: args.stripeSubscriptionId,
        currentPeriodEnd: args.currentPeriodEnd,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan: args.plan,
          status: 'active',
          stripeCustomerId:
            args.stripeCustomerId ?? sql`${subscriptions.stripeCustomerId}`,
          stripeSubscriptionId:
            args.stripeSubscriptionId ?? sql`${subscriptions.stripeSubscriptionId}`,
          currentPeriodEnd:
            args.currentPeriodEnd ?? sql`${subscriptions.currentPeriodEnd}`,
          paymentFailedCount: 0,
          lastPaymentFailedAt: null,
          updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
        },
      });
  } catch (err) {
    throw asRepoError(err);
  }
  return previous;
}

/**
 * Phase E2 (Stripe): mark a subscription canceled on
 * `customer.subscription.deleted`. Keeps the row but flips status so the
 * UI can show a "Canceled, expires <date>" banner until currentPeriodEnd.
 */
export async function markStripeSubscriptionCanceled(args: {
  userId: number;
}): Promise<void> {
  const db = getSqliteClient();
  try {
    await db
      .update(subscriptions)
      .set({
        status: 'canceled',
        updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      })
      .where(eq(subscriptions.userId, args.userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

/* ====================================================================== */
/*  getUserAccount — multi-query read with side effects                   */
/* ====================================================================== */

/**
 * Load full account state (user row joined with subscription) for
 * /api/auth/me. Also auto-syncs the `role` column from the
 * ADMIN_EMAILS env var so adding an email to that list immediately
 * grants admin on next login.
 */
export async function getUserAccount(userId: number): Promise<UserAccount | null> {
  const db = getSqliteClient();
  try {
    // M8: Honor the reset window on the read path too.
    const probe = await db
      .select({ tokensResetAt: users.tokensResetAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (probe[0]?.tokensResetAt && new Date(probe[0].tokensResetAt).getTime() <= Date.now()) {
      const nextReset = nextResetIso();
      await db
        .update(users)
        .set({ tokensUsed: 0, tokensResetAt: nextReset })
        .where(eq(users.id, userId));
    }

    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        tokensUsed: users.tokensUsed,
        tokensQuota: users.tokensQuota,
        tokensResetAt: users.tokensResetAt,
        plan: subscriptions.plan,
        status: subscriptions.status,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        paymentFailedCount: subscriptions.paymentFailedCount,
      })
      .from(users)
      .leftJoin(subscriptions, eq(subscriptions.userId, users.id))
      .where(eq(users.id, userId))
      .limit(1);

    if (rows.length === 0) return null;
    const row = rows[0];

    // Auto-sync admin role from ADMIN_EMAILS env var.
    const adminEmails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const isAdminFromEnv = adminEmails.includes(row.email.toLowerCase());
    let effectiveRole: Role = row.role === 'admin' ? 'admin' : 'user';
    if (isAdminFromEnv && effectiveRole !== 'admin') {
      await db.update(users).set({ role: 'admin' }).where(eq(users.id, userId));
      effectiveRole = 'admin';
    }

    const effectivePlan: Plan =
      row.plan && row.status === 'active' && (row.plan === 'pro' || row.plan === 'team')
        ? row.plan
        : 'free';

    // Phase 3 (Agent 4): parallel query for the most-recent VietQR row
    // that did NOT land in `confirmed`. The legacy code wrapped this
    // in `.catch(() => null)` — a missing table or no rows is silently
    // treated as "no failed row".
    let vietqrRow: { createdAt: string; orderCode: string } | null = null;
    try {
      const vrows = await db
        .select({
          createdAt: vietqrPayments.createdAt,
          orderCode: vietqrPayments.orderCode,
        })
        .from(vietqrPayments)
        .where(
          and(
            eq(vietqrPayments.userId, userId),
            // status != 'confirmed' is "not yet confirmed".
            sql`${vietqrPayments.status} != 'confirmed'`,
          ),
        )
        .orderBy(desc(sql`datetime(${vietqrPayments.createdAt})`))
        .limit(1);
      const vr = vrows[0];
      vietqrRow = vr?.createdAt && vr.orderCode
        ? { createdAt: vr.createdAt, orderCode: vr.orderCode }
        : null;
    } catch {
      vietqrRow = null;
    }

    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: effectiveRole,
      plan: effectivePlan,
      tokens_used: row.tokensUsed,
      tokens_quota: row.tokensQuota,
      tokens_reset_at: row.tokensResetAt ?? '',
      subscription_status: row.status,
      current_period_end: row.currentPeriodEnd,
      payment_failed_count: row.paymentFailedCount ?? 0,
      vietqr_last_failed_at: vietqrRow?.createdAt ?? null,
      vietqr_last_failed_order_code: vietqrRow?.orderCode ?? null,
    };
  } catch (err) {
    throw asRepoError(err);
  }
}
