/**
 * POST /api/payment/payos/webhook
 *
 * Receives payment events from PayOS. Verifies HMAC-SHA256 signature,
 * then upgrades the user to Pro/Team when the event indicates success.
 *
 * Event flow:
 *   1. PayOS POSTs `{ code, desc, data, signature }` here.
 *   2. We verify signature against PAYOS_CHECKSUM_KEY.
 *   3. Look up the pending row in vietqr_payments by order_code.
 *   4. Mark the row succeeded + call setUserPlan (which the webhook
 *      side of /api/billing/vietqr-checkout also uses).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { db, queryOne } from '@/lib/db';
import {
  getPayOSConfig,
  payOSStatusFromCode,
  verifyPayOSWebhook,
  type PayOSWebhookPayload,
} from '@/lib/payment/payos';
import { setUserPlan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

/**
 * GET handler — PayOS performs a "URL validation" check before saving
 * a webhook URL. It sends a GET request and expects a 2xx response.
 * Without this, the dashboard shows "Webhook url không hoạt động"
 * even when the POST handler is correct.
 */
export function GET() {
  return NextResponse.json({ ok: true, message: 'PayOS webhook ready' });
}

export async function POST(req: NextRequest) {
  const cfg = getPayOSConfig();
  if (!cfg) {
    // PayOS will retry on 5xx. We just return 200 to stop the loop
    // if env vars haven't been set yet.
    return new NextResponse(null, { status: 200 });
  }

  let payload: PayOSWebhookPayload;
  try {
    payload = (await req.json()) as PayOSWebhookPayload;
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  if (!verifyPayOSWebhook(payload, cfg.checksumKey)) {
    console.warn('[payos/webhook] signature verification failed', payload);
    return new NextResponse(null, { status: 401 });
  }

  const { data } = payload;
  const orderCode = String(data.orderCode);
  const status = payOSStatusFromCode(payload.code);

  // Find the pending row. PayOS is async; we may receive duplicate
  // deliveries, so the UPDATE is idempotent.
  const row = await queryOne<{ user_id: number; plan: string }>(
    'SELECT user_id, plan FROM vietqr_payments WHERE order_code = ?',
    [orderCode],
  );
  if (!row) {
    // Unknown orderCode — log and 200 (don't make PayOS retry forever).
    console.warn('[payos/webhook] no matching payment row for', orderCode);
    return new NextResponse(null, { status: 200 });
  }

  // Mark the row with the new status. We use a 'status' column that
  // was added in the original schema with the default 'pending' and
  // constrained to ('pending','succeeded','refunded','failed').
  if (status === 'succeeded') {
    try {
      await db.ready();
      await db.queryRun(
        `UPDATE vietqr_payments
           SET status = 'succeeded',
               confirmed_at = datetime('now')
         WHERE order_code = ?`,
        [orderCode],
      );
    } catch (err) {
      console.error('[payos/webhook] failed to mark succeeded', err);
      return new NextResponse(null, { status: 500 });
    }
    // Upgrade the user to the plan.
    try {
      await setUserPlan(row.user_id, row.plan as 'pro' | 'team');
    } catch (err) {
      console.error('[payos/webhook] setUserPlan failed', err);
      // The row is marked succeeded; admin can re-trigger from
      // /admin/vietqr (which queries vietqr_payments by order_code).
      return new NextResponse(null, { status: 500 });
    }
  } else if (status === 'cancelled') {
    try {
      await db.queryRun(
        `UPDATE vietqr_payments SET status = 'failed' WHERE order_code = ?`,
        [orderCode],
      );
    } catch (err) {
      console.error('[payos/webhook] failed to mark failed', err);
    }
  } else {
    try {
      await db.queryRun(
        `UPDATE vietqr_payments SET status = 'failed' WHERE order_code = ?`,
        [orderCode],
      );
    } catch (err) {
      console.error('[payos/webhook] failed to mark failed', err);
    }
  }

  // PayOS expects a 200 JSON ack.
  return NextResponse.json({ received: true });
}
