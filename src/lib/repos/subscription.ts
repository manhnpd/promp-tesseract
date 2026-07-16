/**
 * Subscription repository — plan lookup, token usage tracking.
 *
 * Spec §7.1 / §7.2:
 *  - Returns typed Promise<T> values.
 *  - Permission check for token consumption lives here.
 *  - Plan lookup and quota operations are deterministic.
 *
 * The plan-based model gating is in src/lib/ai-gate.ts; this repo
 * just provides the data layer (subscription row + token counters).
 */
import { eq, sql } from 'drizzle-orm';
import type { InferSelectModel, InferInsertModel } from 'drizzle-orm';
import { getPgClient } from '@/lib/db/client.pg';
import { subscriptions, users } from '@/lib/db/schema.pg';
import { RepoError, asRepoError } from '@/lib/db/errors';

type Subscription = InferSelectModel<typeof subscriptions>;
type Plan = 'free' | 'pro' | 'team' | 'unlimited';

const PLAN_FROM_DB: Record<string, Plan> = {
  free: 'free',
  pro: 'pro',
  team: 'team',
  unlimited: 'unlimited',
};

export async function getPlan(userId: number): Promise<Plan> {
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

export async function getSubscription(userId: number): Promise<Subscription | null> {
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
 * Atomic token consumption. Increments users.tokens_used and returns
 * the new used count. Throws quota_exceeded if the user is over the
 * plan's quota. Caller is responsible for plan-limit semantics
 * (tokenQuota, isUnlimited in subscriptions.ts).
 */
export async function tryConsumeTokens(
  userId: number,
  amount: number,
  quota: number,
): Promise<{ used: number; remaining: number }> {
  if (amount < 0) throw new RepoError('validation_failed', 'amount must be >= 0');
  try {
    const db = getPgClient();
    return await db.transaction(async (tx) => {
      // Lock the user row. users.id is bigserial bigint; subscriptions.userId
      // is bigint-with-mode-number. We coerce at the boundary.
      const idAsBigint = BigInt(userId);
      const userRows = await tx
        .select({ tokensUsed: users.tokensUsed, tokensQuota: users.tokensQuota })
        .from(users)
        .where(eq(users.id, idAsBigint))
        .for('update')
        .limit(1);
      const u = userRows[0];
      if (!u) throw new RepoError('user_not_found');
      const used = Number(u.tokensUsed) + amount;
      if (used > quota) throw new RepoError('quota_exceeded', `${used} > ${quota}`);
      await tx
        .update(users)
        .set({ tokensUsed: used, updatedAt: sql`now()` })
        .where(eq(users.id, idAsBigint));
      return { used, remaining: quota - used };
    });
  } catch (err) {
    throw asRepoError(err, 'quota_exceeded');
  }
}

/**
 * Record token usage without quota check. Used by retry paths or
 * when quota is bypassed (e.g., admin users).
 */
export async function recordUsage(userId: number, amount: number): Promise<void> {
  if (amount < 0) throw new RepoError('validation_failed', 'amount must be >= 0');
  try {
    const db = getPgClient();
    await db
      .update(users)
      .set({
        tokensUsed: sql`${users.tokensUsed} + ${amount}`,
        updatedAt: sql`now()`,
      })
      .where(eq(users.id, BigInt(userId)));
  } catch (err) {
    throw asRepoError(err);
  }
}

export async function incrementPaymentFailed(userId: number): Promise<void> {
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

export async function resetPaymentFailed(userId: number): Promise<void> {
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
  userId: number;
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
