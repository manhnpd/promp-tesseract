import { NextResponse, type NextRequest } from 'next/server';
import {
  dataMarkMomoSaleSucceeded,
  dataMarkMomoSaleFailed,
  dataGetSaleByMomoOrderId,
} from '@/lib/marketplace/queries';
import {
  verifyMomoSignature,
  momoResultStatus,
  getMomoSecretKey,
  isMomoConfigured,
} from '@/lib/payment/momo';
import { verifyMomoAmount } from '@/lib/payment/guards';
import { logAudit } from '@/lib/repos/audit';
import { ensureVnpaySchema } from '@/lib/db';
import { isWebhookEventProcessed, recordWebhookEvent } from '@/lib/subscriptions';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * POST /api/payment/momo/ipn — MoMo Instant Payment Notification.
 *
 * Same pattern as VNPay: this is the AUTHORITATIVE confirmation source.
 * MoMo may retry if our response isn't 204. We always:
 *   1. Verify HMAC-SHA256 signature (constant-time)
 *   2. Look up sale by orderId
 *   3. Idempotently mark succeeded/failed
 *   4. Return 204 to ack (or non-204 if transient error → MoMo retries)
 */
export async function POST(req: NextRequest) {
  await ensureVnpaySchema();
  if (!isMomoConfigured()) {
    // Return 200 (not 503) when the gateway isn't configured so MoMo
    // doesn't retry indefinitely. The provider's IPN retry policy
    // keeps firing on non-2xx — 503 would create an unbounded retry
    // loop once MoMo credentials are added back without a server
    // restart. Log loudly so the missing env var is visible.
    console.error('[momo/ipn] gateway not configured — dropping IPN');
    return new NextResponse(null, { status: 200 });
  }

  let rawBody = '';
  try {
    rawBody = await req.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  // MoMo IPN posts the body as `application/json`. The previous code passed
  // the raw JSON string to `parseMomoQuery`, which routed it through
  // `URLSearchParams` — JSON has no `&` or `=` so the entire payload became
  // one giant key with an empty value, breaking signature verification and
  // silently dropping every IPN. Parse the JSON here and pass an object.
  let params: Record<string, string>;
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    params = {};
    for (const [k, v] of Object.entries(parsed)) {
      params[k] = v == null ? '' : String(v);
    }
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const secretKey = getMomoSecretKey();
  if (!verifyMomoSignature(params, secretKey)) {
    console.error('[momo/ipn] signature verification failed for', params.orderId);
    return new NextResponse(null, { status: 200 });
  }

  const orderId = params.orderId;
  const resultCode = Number(params.resultCode);
  const transId = params.transId;
  if (!orderId) {
    return new NextResponse(null, { status: 200 });
  }

  // Dedup: <orderId>:<transId>. MoMo may retry the same IPN if our
  // response isn't 204, so we short-circuit replays at the event-id
  // level. The sale-row idempotency below still acts as a second line
  // of defense for cross-channel replays.
  const dedupKey = `${orderId}:${transId ?? ''}`;
  if (await isWebhookEventProcessed('momo', dedupKey)) {
    return new NextResponse(null, { status: 204 });
  }

  // Replay protection (#45): MoMo's responseTime is epoch ms. Reject
  // events older than 5 minutes — same rationale as the VNPay replay
  // check. Idempotency at the sale-row level handles double-succeed;
  // this blocks re-trigger of any other side effects.
  if (params.responseTime) {
    const eventTime = Number(params.responseTime);
    const ageMs = Date.now() - eventTime;
    if (Number.isFinite(ageMs) && ageMs > 5 * 60_000) {
      console.warn(
        '[momo/ipn] stale event, ignoring',
        { ageMs, orderId },
      );
      return new NextResponse(null, { status: 200 });
    }
  }

  const sale = await dataGetSaleByMomoOrderId(orderId);
  if (!sale) {
    console.warn('[momo/ipn] sale not found for orderId', orderId);
    return new NextResponse(null, { status: 200 });
  }

  // CRITICAL: verify amount matches before granting license.
  // MoMo's IPN body has `amount` in whole VND (e.g. "10000" for a 10,000 VND
  // listing). Our DB stores cents × 100, so the same listing is stored as
  // `amount_cents = 1_000_000`. The helper divides by 100 to compare in the
  // same unit. Without this, a tampered IPN could mark a $1 sale as paid
  // for $100.
  if (!verifyMomoAmount(sale.amount_cents, params.amount)) {
    const receivedVnd = Number(params.amount);
    const expectedVnd = Math.round(sale.amount_cents / 100);
    console.error(
      '[momo/ipn] amount mismatch',
      { orderId, expectedVnd, receivedVnd },
    );
    await logAudit({
      action: 'momo_payment_amount_mismatch',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: { order_id: orderId, expected_vnd: expectedVnd, received_vnd: receivedVnd },
    }).catch(() => {/* noop */});
    // Ack to stop MoMo from retrying a bad request.
    return new NextResponse(null, { status: 200 });
  }

  // Idempotency
  if (sale.status === 'succeeded') {
    return new NextResponse(null, { status: 204 });
  }

  const status = momoResultStatus(resultCode);

  if (status.status === 'succeeded') {
    await dataMarkMomoSaleSucceeded(orderId, transId);
    // Phase 5: invalidate the admin billing dashboard memo so the new
    // marketplace revenue shows up on the next render without waiting
    // for the 60s memo TTL. Best-effort.
    try {
      invalidateAdminMetricsCache();
    } catch (err) {
      console.error('[momo/ipn] metrics cache invalidation failed', err);
    }
    await logAudit({
      action: 'momo_payment_succeeded',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: {
        order_id: orderId,
        trans_id: transId,
        amount_vnd: sale.amount_cents / 100,
        buyer_id: sale.buyer_id,
        listing_id: sale.listing_id,
      },
    }).catch(() => {/* noop */});
    await recordWebhookEvent('momo', dedupKey, 'momo.succeeded');
    return new NextResponse(null, { status: 204 });
  }

  if (status.status === 'pending') {
    // MoMo may retry later. Acknowledge to stop current retry cycle.
    return new NextResponse(null, { status: 200 });
  }

  await dataMarkMomoSaleFailed(orderId, resultCode);
  await logAudit({
    action: 'momo_payment_failed',
    targetType: 'system',
    targetId: String(sale.id),
    metadata: {
      order_id: orderId,
      trans_id: transId,
      result_code: resultCode,
      message: status.message,
    },
  }).catch(() => {/* noop */});
  await recordWebhookEvent('momo', dedupKey, `momo.${status.status}`);
  return new NextResponse(null, { status: 200 });
}