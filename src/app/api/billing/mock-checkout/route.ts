import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { setUserPlan, type Plan } from '@/lib/subscriptions';
import { tokenQuota } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
  /** Simulated card number, never stored. */
  cardNumber: z.string().optional(),
  /** User clicked "Pay" — finalize the charge. */
  confirm: z.boolean().optional(),
});

const MOCK_PRICES: Record<Plan, { amount: number; currency: string; label: string }> = {
  free: { amount: 0, currency: 'USD', label: 'Free' },
  pro: { amount: 9, currency: 'USD', label: 'Pro — $9/month' },
  team: { amount: 29, currency: 'USD', label: 'Team — $29/user/month' },
};

/**
 * Mock checkout API.
 *
 * Disabled by default in production (set ENABLE_MOCK_PAYMENT=true to allow).
 * Two-step flow to mirror Stripe:
 *   Step 1: POST without `confirm` → returns a checkout session (price quote)
 *   Step 2: POST with `confirm: true` → simulates payment success, calls
 *           setUserPlan() (same path Stripe webhook would take), returns ok
 *
 * No real money is charged. Useful for demos, local dev, and CI tests.
 */
export async function POST(req: NextRequest) {
  if (process.env.ENABLE_MOCK_PAYMENT !== 'true') {
    return NextResponse.json(
      {
        error: 'mock_payment_disabled',
        message:
          'Thanh toán ảo chưa được bật. Set ENABLE_MOCK_PAYMENT=true trong env để dùng trong dev.',
      },
      { status: 403 },
    );
  }

  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  const { plan, confirm } = parsed.data;
  const price = MOCK_PRICES[plan];

  // Step 1: quote
  if (!confirm) {
    const sessionId = `mock_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    return NextResponse.json({
      sessionId,
      plan,
      amount: price.amount,
      currency: price.currency,
      label: price.label,
      payUrl: `${process.env.NEXT_PUBLIC_APP_URL}/billing/mock-pay?session_id=${sessionId}&plan=${plan}`,
    });
  }

  // Step 2: confirm — simulate webhook by calling setUserPlan
  await setUserPlan(Number(user.id), plan);
  // setUserPlan already raises tokens_quota to tokenQuota(plan).

  return NextResponse.json({
    success: true,
    plan,
    newQuota: tokenQuota(plan),
    message: `[MOCK] Đã nâng cấp lên ${plan.toUpperCase()}. Không tính phí thật.`,
  });
}