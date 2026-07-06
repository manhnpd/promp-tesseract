import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { setUserPlan, type Plan } from '@/lib/subscriptions';
import { z } from 'zod';

export const runtime = 'nodejs';

const UpgradeSchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
  userId: z.number().int().positive().optional(),
});

/**
 * Admin-only manual plan override.
 *
 * Regular users must go through /api/stripe/checkout (real payment flow).
 * This endpoint exists ONLY for admins to grant comped plans or fix
 * stuck states where a webhook didn't fire. There is no mock/payment-bypass
 * for non-admin users.
 */
export async function POST(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }
  const isAdmin = await isAdminUser(actor);
  if (!isAdmin) {
    return NextResponse.json(
      {
        error: 'forbidden',
        message:
          'Nâng cấp gói yêu cầu thanh toán qua Stripe. Endpoint này chỉ dành cho admin để cấp quyền thủ công.',
      },
      { status: 403 },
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

  // Admin can override their own plan, or specify another userId
  const targetUserId = parsed.data.userId ?? Number(actor.id);
  const plan: Plan = parsed.data.plan;
  await setUserPlan(targetUserId, plan);

  return NextResponse.json({
    success: true,
    plan,
    targetUserId,
    message: `Admin override: user ${targetUserId} → ${plan}`,
  });
}