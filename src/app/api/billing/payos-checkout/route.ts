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
import { PLAN_LABELS, PLAN_PRICES_VND, type Plan } from '@/lib/repos/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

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
  const amountVnd = PLAN_PRICES_VND[plan].monthly;
  if (amountVnd <= 0) {
    return NextResponse.json(
      { error: 'invalid_plan', message: 'Gói Free không cần thanh toán.' },
      { status: 400 },
    );
  }

  // PayOS requires orderCode to be a positive integer ≤ 9,999,999,999 (10 digits).
  // We use the last 4 digits of the unix timestamp (UTC) + user.id (numeric) +
  // a 4-digit random suffix, sliced to ≤10 chars. Avoids base-36 (which would
  // include letters and break Number()).
  const suffix = Math.floor(Math.random() * 10_000)
    .toString()
    .padStart(4, '0');
  const orderCode = Number(
    `${Date.now().toString().slice(-4)}${user.id}${suffix}`.slice(0, 10),
  );
  if (!Number.isFinite(orderCode) || orderCode <= 0) {
    return NextResponse.json(
      { error: 'ordercode_unavailable', message: 'Không tạo được orderCode, thử lại.' },
      { status: 500 },
    );
  }

  // Safe default to the canonical production URL if NEXT_PUBLIC_APP_URL
  // is missing or empty. PayOS rejects relative URLs (which `?? ''` would
  // produce) as malformed returnUrl/cancelUrl — fail fast with a working
  // absolute URL instead of relying on env being correctly set.
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() || 'https://promp-tesseract-manhnpds-projects.vercel.app';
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
    console.error('[payos-checkout] create failed:', err);
    if (err instanceof Error) {
      console.error('[payos-checkout] error stack:', err.stack);
    }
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
