import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { setUserPlan, type Plan } from '@/lib/subscriptions';
import { z } from 'zod';

export const runtime = 'nodejs';

const UpgradeSchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

/**
 * Mock upgrade endpoint — flips the user's plan in the database.
 *
 * In production this would redirect to Stripe Checkout (see
 * /api/stripe/checkout) and the plan would be set by the webhook
 * (/api/stripe/webhook) after payment succeeds. This mock lets the user
 * test the upgrade UX end-to-end without a Stripe key configured.
 */
export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập để nâng cấp gói.' },
      { status: 401 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = UpgradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: 'plan phải là free | pro | team' },
      { status: 400 },
    );
  }

  const plan: Plan = parsed.data.plan;

  // Mock mode: directly flip the plan. If STRIPE_SECRET_KEY is set, the real
  // /api/stripe/checkout endpoint should be used instead.
  await setUserPlan(Number(user.id), plan);

  return NextResponse.json({
    success: true,
    plan,
    mock: !process.env.STRIPE_SECRET_KEY,
    message:
      plan === 'free'
        ? 'Đã hạ cấp về gói Free. Quota đã cập nhật.'
        : `Đã nâng cấp lên gói ${plan.toUpperCase()} (mock — chưa tích hợp Stripe).`,
  });
}