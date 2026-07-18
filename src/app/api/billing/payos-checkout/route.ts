/**
 * POST /api/billing/payos-checkout
 *
 * Create a PayOS checkout link for the requested plan. The user is
 * redirected to `checkoutUrl` where PayOS hosts a QR / bank-list /
 * card form. On payment, PayOS POSTs to /api/payment/payos/webhook
 * which upgrades the user to Pro/Team.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { db } from '@/lib/db';
import {
  createPayOSCheckout,
  getPayOSConfig,
  isPayOSConfigured,
  type PayOSCreateCheckoutResponse,
} from '@/lib/payment/payos';
import type { Plan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

const PRICES_VND: Record<Plan, number> = {
  free: 0,
  pro: 9 * 25_000, // ~225,000 VND
  team: 29 * 25_000, // ~725,000 VND
};

const PLAN_LABELS: Record<Plan, string> = {
  free: 'Free',
  pro: 'Pro',
  team: 'Team',
};

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  if (!isPayOSConfigured()) {
    return NextResponse.json(
      {
        error: 'payos_disabled',
        message: 'PayOS chưa được cấu hình. Set PAYOS_CLIENT_ID / PAYOS_API_KEY / PAYOS_CHECKSUM_KEY trong env.',
      },
      { status: 503 },
    );
  }

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }
  const { plan } = parsed.data;
  const amountVnd = PRICES_VND[plan];
  if (amountVnd <= 0) {
    return NextResponse.json(
      { error: 'invalid_plan', message: 'Gói Free không cần thanh toán.' },
      { status: 400 },
    );
  }

  // PayOS requires orderCode to be a positive integer ≤ 9,999,999,999.
  // We use a 6-digit base-36 suffix of the user ID + a 4-digit random
  // suffix to keep collisions unlikely for low-volume beta traffic.
  const suffix = Math.floor(Math.random() * 36 ** 4)
    .toString(36)
    .padStart(4, '0');
  const orderCode = Number(
    `${Date.now().toString(36).slice(-4)}${user.id}${suffix}`.slice(0, 11),
  );
  if (!Number.isFinite(orderCode) || orderCode <= 0) {
    return NextResponse.json(
      { error: 'ordercode_unavailable', message: 'Không tạo được orderCode, thử lại.' },
      { status: 500 },
    );
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
  const orderCodeStr = String(orderCode);
  const description = `PrompTesseract ${PLAN_LABELS[plan]} ${orderCodeStr}`.slice(0, 25);
  const addInfo = description;
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const cfg = getPayOSConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: 'payos_disabled', message: 'PayOS chưa cấu hình.' },
      { status: 503 },
    );
  }

  let checkout: PayOSCreateCheckoutResponse;
  try {
    checkout = await createPayOSCheckout(
      {
        orderCode,
        amountVnd,
        description,
        returnUrl: `${appUrl}/billing/payos-checkout?status=succeeded&orderCode=${orderCodeStr}`,
        cancelUrl: `${appUrl}/pricing`,
        buyerName: user.name ?? undefined,
        buyerEmail: user.email ?? undefined,
        expiredAt: Date.now() + 24 * 60 * 60 * 1000,
      },
      cfg,
    );
  } catch (err) {
    console.error('[payos-checkout] create failed', err);
    return NextResponse.json(
      {
        error: 'payos_create_failed',
        message: err instanceof Error ? err.message : 'PayOS create-payment failed.',
      },
      { status: 502 },
    );
  }

  if (checkout.code !== '00' || !checkout.data?.checkoutUrl) {
    return NextResponse.json(
      {
        error: 'payos_rejected',
        message: checkout.desc || 'PayOS từ chối tạo thanh toán.',
      },
      { status: 400 },
    );
  }

  // Persist a pending row so admin can audit / retry if webhook fails.
  // We reuse the existing vietqr_payments table — orderCode column holds
  // the PayOS orderCode. The webhook reads it back by order_code.
  try {
    await db.ready();
    await db.queryRun(
      `INSERT INTO vietqr_payments
         (user_id, plan, amount_vnd, add_info, order_code, expires_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        Number(user.id),
        plan,
        amountVnd,
        addInfo,
        orderCodeStr,
        expiresAt,
      ],
    );
  } catch (err) {
    // Non-fatal — the checkout URL is still valid; admin can reconcile
    // via PayOS dashboard if the row insert fails.
    console.error('[payos-checkout] failed to record payment:', err);
  }

  return NextResponse.json({
    sessionId: orderCodeStr,
    orderCode: orderCodeStr,
    plan,
    amountVnd,
    checkoutUrl: checkout.data.checkoutUrl,
    qrCode: checkout.data.qrCode,
    expiresAt,
  });
}
