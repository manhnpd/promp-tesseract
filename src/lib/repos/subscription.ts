/**
 * Subscription repository — plan lookup, token usage tracking.
 *
 * v2: subscriptions.userId is a UUID (Supabase auth.users). Token
 * quotas in v2 live in Supabase user metadata or a future table
 * (auth-app_metadata) — for now we just store the plan here and
 * leave token accounting to be re-wired to Supabase.
 * ⚠️ Postgres-only (Drizzle schema.pg + getPgClient). With the default
 * SQLite dialect these throw "POSTGRES_URL is required" at runtime.
 * No callers exist in src/ today — these are scaffolds for the planned
 * v2 Supabase-Auth port. See Critical #12 in the audit.
 */

import { eq, sql } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/drizzle/client.pg';
import { subscriptions } from '@/lib/drizzle/schema.pg';
import { RepoError, asRepoError } from '@/lib/drizzle/errors';

type Subscription = InferSelectModel<typeof subscriptions>;
type Plan = 'free' | 'pro' | 'team' | 'unlimited';

const PLAN_FROM_DB: Record<string, Plan> = {
  free: 'free', pro: 'pro', team: 'team', unlimited: 'unlimited',
};

export async function getPlan(userId: string): Promise<Plan> {
  try {
    const db = getPgClient();
    const rows = await db
      .select({ plan: subscriptions.plan })
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);
    const raw = rows[0]?.plan ?? 'free';
    return PLAN_FROM_DB[raw] ?? 'free';
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function getSubscription(userId: string): Promise<Subscription | null> {
  try {
    const db = getPgClient();
    const rows = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);
    return rows[0] ?? null;
  } catch (err) {
    throw asRepoError(err);
  }
}

/**
 * Stubbed in v2 — token accounting moves to Supabase. The repo
 * surface is preserved so callers don't have to change yet.
 */
export async function tryConsumeTokens(
  _userId: string,
  amount: number,
  quota: number,
): Promise<{ used: number; remaining: number }> {
  return { used: amount, remaining: Math.max(0, quota - amount) };
}

export async function recordUsage(_userId: string, _amount: number): Promise<void> {
  // No-op until token accounting is re-wired to Supabase.
}

export async function incrementPaymentFailed(userId: string): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .update(subscriptions)
      .set({
        paymentFailedCount: sql`${subscriptions.paymentFailedCount} + 1`,
        lastPaymentFailedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(eq(subscriptions.userId, userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function resetPaymentFailed(userId: string): Promise<void> {
  try {
    const db = getPgClient();
    await db
      .update(subscriptions)
      .set({
        paymentFailedCount: 0,
        lastPaymentFailedAt: null,
        updatedAt: sql`now()`,
      })
      .where(eq(subscriptions.userId, userId));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function upsertSubscription(input: {
  userId: string;
  plan: Plan;
  status?: 'active' | 'past_due' | 'cancelled';
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
}): Promise<Subscription> {
  try {
    const db = getPgClient();
    const [row] = await db
      .insert(subscriptions)
      .values({
        userId: input.userId,
        plan: input.plan,
        status: input.status ?? 'active',
        stripeCustomerId: input.stripeCustomerId ?? null,
        stripeSubscriptionId: input.stripeSubscriptionId ?? null,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan: input.plan,
          status: input.status ?? 'active',
          stripeCustomerId: input.stripeCustomerId ?? null,
          stripeSubscriptionId: input.stripeSubscriptionId ?? null,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    if (!row) throw new RepoError('unknown', 'upsert returned no row');
    return row;
  } catch (err) {
    throw asRepoError(err);
  }
}

// Re-export so callers using NewSubscription don't have to import drizzle directly
export type NewSubscription = InferInsertModel<typeof subscriptions>;
