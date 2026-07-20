import { NextResponse } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { getUserAccount, modelsForPlan } from '@/lib/subscriptions';
import { queryOne } from '@/lib/db';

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
  type Extras = { created_at: string | null; onboarded_at: string | null };
  const extras = await queryOne<Extras>(
    `SELECT created_at, onboarded_at FROM users WHERE id = ?`,
    [Number(user.id)],
  ).catch(() => null);

  let enhancementsCount = 0;
  if (extras?.created_at) {
    const since = new Date(extras.created_at).toISOString();
    const row = await queryOne<{ c: number }>(
      `SELECT COUNT(*) AS c FROM enhance_events WHERE user_id = ? AND created_at >= ?`,
      [Number(user.id), since],
    ).catch(() => null);
    enhancementsCount = Number(row?.c ?? 0);
  }

  return NextResponse.json({
    user: {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      isAdmin: account.role === 'admin',
      plan: account.plan,
      createdAt: extras?.created_at ?? null,
      onboardedAt: extras?.onboarded_at ?? null,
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