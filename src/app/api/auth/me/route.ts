import { NextResponse } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { getUserAccount, modelsForPlan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

export async function GET() {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ user: null });

  const account = await getUserAccount(Number(user.id));
  if (!account) return NextResponse.json({ user: null });

  const remaining = Math.max(0, account.tokens_quota - account.tokens_used);
  const unlimited = account.tokens_quota >= 10_000_000;

  return NextResponse.json({
    user: {
      id: account.id,
      email: account.email,
      name: account.name,
      role: account.role,
      isAdmin: account.role === 'admin',
      plan: account.plan,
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
      },
    },
  });
}