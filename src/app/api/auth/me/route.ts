import { NextResponse } from 'next/server';
import { and, eq, gte, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { getUserAccount, modelsForPlan } from '@/lib/repos/subscriptions';
import { getSqliteClient } from '@/lib/drizzle';
import { users, enhanceEvents } from '@/lib/drizzle/schema.sqlite';

export const runtime = 'nodejs';

export async function GET() {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ user: null });

  const account = await getUserAccount(Number(user.id));
  if (!account) return NextResponse.json({ user: null });

  const remaining = Math.max(0, account.tokens_quota - account.tokens_used);
  const unlimited = account.tokens_quota >= 10_000_000;

  // Pull extra fields not in getUserAccount (created_at, onboarded_at,
  // enhancementsCount) so the client can drive onboarding logic.
  const db = getSqliteClient();
  const extrasRows = await db
    .select({ createdAt: users.createdAt, onboardedAt: users.onboardedAt })
    .from(users)
    .where(eq(users.id, Number(user.id)))
    .limit(1);
  const extras = extrasRows[0] ?? null;

  let enhancementsCount = 0;
  if (extras?.createdAt) {
    const since = new Date(extras.createdAt).toISOString();
    const userIdStr = String(user.id);
    const countRows = await db
      .select({ c: sql<number>`COUNT(*)`.as('c') })
      .from(enhanceEvents)
      .where(
        and(eq(enhanceEvents.userId, userIdStr), gte(enhanceEvents.createdAt, since)),
      );
    enhancementsCount = Number(countRows[0]?.c ?? 0);
  }

  return NextResponse.json({
    user: {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      isAdmin: account.role === 'admin',
      plan: account.plan,
      createdAt: extras?.createdAt ?? null,
      onboardedAt: extras?.onboardedAt ?? null,
      enhancementsCount,
      tokens: {
        used: account.tokens_used,
        quota: account.tokens_quota,
        remaining,
        unlimited,
        exceeded: !unlimited && account.tokens_used >= account.tokens_quota,
        resetAt: account.tokens_reset_at,
      },
      features: {
        modelAccess: modelsForPlan(account.plan),
      },
      subscription: {
        status: account.subscription_status,
        currentPeriodEnd: account.current_period_end,
        paymentFailedCount: account.payment_failed_count,
        vietqrLastFailedAt: account.vietqr_last_failed_at,
        vietqrLastFailedOrderCode: account.vietqr_last_failed_order_code,
      },
    },
  });
}