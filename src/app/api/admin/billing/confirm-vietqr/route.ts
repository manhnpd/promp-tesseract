import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { db, queryOne, queryRun } from '@/lib/db';
import { setUserPlan } from '@/lib/subscriptions';

/**
 * Admin-only endpoint: manually confirm a VietQR payment.
 *
 * Flow:
 *   1. User pays via bank transfer (QR code on /billing/vietqr-pay)
 *   2. Admin sees the money in bank app, notes the addInfo code
 *      (e.g. "PrompTesseract PRO PT123456789")
 *   3. Admin opens /admin/vietqr → finds pending row → clicks "Xác nhận"
 *      OR admin calls this API directly with the addInfo code
 *   4. Plan is upgraded, payment marked confirmed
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

  // Try to find the matching pending payment by addInfo code (most precise match)
  await db.ready();
  const pending = await queryOne<{
    id: number;
    order_code: string;
    amount_vnd: number;
  }>(
    `SELECT id, order_code, amount_vnd
       FROM vietqr_payments
      WHERE user_id = ? AND status = 'pending' AND add_info = ?
      ORDER BY created_at DESC LIMIT 1`,
    [Number(user.id), parsed.data.addInfo],
  );

  // High #17: cross-check the pending payment amount against an expected
// price table for the plan. Without this, a compromised admin session
// (or honest mistake) could mark a 10k VND pending row as confirmed
// for the team plan (~10M VND) and the user gets a free upgrade.
const EXPECTED_PLAN_MIN_VND: Record<string, number> = {
  pro: 199_000,
  team: 1_990_000,
};
const minVnd = EXPECTED_PLAN_MIN_VND[parsed.data.plan];
if (pending && minVnd && pending.amount_vnd < minVnd) {
  return NextResponse.json(
    {
      error: 'amount_below_plan',
      expected_min_vnd: minVnd,
      received_vnd: pending.amount_vnd,
      message: `Payment ${pending.amount_vnd} VND below the minimum ${minVnd} VND for the ${parsed.data.plan} plan.`,
    },
    { status: 400 },
  );
}

// Upgrade plan
  await setUserPlan(Number(user.id), parsed.data.plan);

  // Mark payment(s) confirmed
  if (pending) {
    await queryRun(
      `UPDATE vietqr_payments
          SET status = 'confirmed',
              confirmed_by = ?,
              confirmed_at = datetime('now')
        WHERE id = ?`,
      [Number(actor.id), pending.id],
    );
  } else {
    // No matching pending — still mark any pending payments for this user as confirmed
    await queryRun(
      `UPDATE vietqr_payments
          SET status = 'confirmed',
              confirmed_by = ?,
              confirmed_at = datetime('now')
        WHERE user_id = ? AND status = 'pending'`,
      [Number(actor.id), Number(user.id)],
    );
  }

  // Audit log
  console.log(
    `[ADMIN-CONFIRM-VIETQR] admin=${actor.email} user=${user.email} plan=${parsed.data.plan} addInfo=${parsed.data.addInfo} pending=${pending?.id ?? 'none'}`,
  );

  return NextResponse.json({
    success: true,
    userId: user.id,
    email: user.email,
    plan: parsed.data.plan,
    addInfo: parsed.data.addInfo,
    pendingId: pending?.id ?? null,
    message: `Đã xác nhận thanh toán VietQR cho ${user.email} → ${parsed.data.plan.toUpperCase()}. User nhận được ${parsed.data.plan === 'pro' ? '1.000.000' : '10.000.000'} token/tháng.`,
  });
}

/** GET — list pending + recent confirmed VietQR payments (admin only) */
export async function GET(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!(await isAdminUser(actor))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  await db.ready();
  const status = req.nextUrl.searchParams.get('status') ?? 'pending';
  const { queryAll } = await import('@/lib/db');

  const rows = await queryAll<{
    id: number;
    user_email: string;
    plan: string;
    amount_vnd: number;
    add_info: string;
    order_code: string;
    status: string;
    expires_at: string;
    created_at: string;
    confirmed_at: string | null;
  }>(
    `SELECT vp.id, u.email as user_email, vp.plan, vp.amount_vnd,
            vp.add_info, vp.order_code, vp.status, vp.expires_at,
            vp.created_at, vp.confirmed_at
       FROM vietqr_payments vp
       JOIN users u ON u.id = vp.user_id
      WHERE vp.status = ?
      ORDER BY vp.created_at DESC
      LIMIT 50`,
    [status],
  );

  return NextResponse.json({ payments: rows });
}