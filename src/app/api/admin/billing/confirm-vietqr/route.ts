import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { setUserPlan } from '@/lib/subscriptions';

/**
 * Admin-only endpoint: manually confirm a VietQR payment.
 *
 * Flow:
 *   1. User pays via bank transfer (QR code on /billing/vietqr-pay)
 *   2. Admin sees the money in bank app, notes the addInfo code (e.g. "PRO PO123456")
 *   3. Admin opens /admin → billing → "Confirm payment"
 *   4. Admin enters user email + addInfo code → plan is upgraded
 *
 * Without this endpoint, payments would only auto-confirm via Casso webhook.
 */
export async function POST(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }
  if (!(await isAdminUser(actor))) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Chỉ admin mới có quyền xác nhận thanh toán.' },
      { status: 403 },
    );
  }

  const Schema = z.object({
    userEmail: z.string().email(),
    plan: z.enum(['pro', 'team']),
    addInfo: z.string().min(3).max(50),
    amountVnd: z.number().int().positive().optional(),
  });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }

  // Look up user by email
  const { queryOne } = await import('@/lib/db');
  const user = await queryOne<{ id: number; email: string }>(
    'SELECT id, email FROM users WHERE email = ?',
    [parsed.data.userEmail.trim().toLowerCase()],
  );
  if (!user) {
    return NextResponse.json(
      { error: 'user_not_found', message: `Email ${parsed.data.userEmail} chưa đăng ký.` },
      { status: 404 },
    );
  }

  // Upgrade plan
  await setUserPlan(Number(user.id), parsed.data.plan);

  // Audit log (visible in Vercel logs)
  console.log(
    `[ADMIN-CONFIRM-VIETQR] admin=${actor.email} confirmed user=${user.email} plan=${parsed.data.plan} addInfo=${parsed.data.addInfo}${parsed.data.amountVnd ? ` amount=${parsed.data.amountVnd}VND` : ''}`,
  );

  return NextResponse.json({
    success: true,
    userId: user.id,
    email: user.email,
    plan: parsed.data.plan,
    addInfo: parsed.data.addInfo,
    message: `Đã xác nhận thanh toán VietQR cho ${user.email} → ${parsed.data.plan.toUpperCase()}. User nhận được ${parsed.data.plan === 'pro' ? '1.000.000' : '10.000.000'} token/tháng.`,
  });
}