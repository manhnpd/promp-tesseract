import { NextResponse, type NextRequest } from 'next/server';
import {
  dataMarkSepaySaleSucceeded,
  dataMarkSepaySaleFailed,
  dataGetSaleBySepayOrderId,
} from '@/lib/marketplace/queries';
import {
  parseSepayWebhook,
  verifySepayWebhookSignature,
  getSepayApiKey,
  isSepayConfigured,
} from '@/lib/payment/sepay';
import { verifySepayAmount } from '@/lib/payment/guards';
import { logAudit } from '@/lib/repos/audit';
import { ensureVnpaySchema } from '@/lib/db';
import { isWebhookEventProcessed, recordWebhookEvent } from '@/lib/subscriptions';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * POST /api/payment/sepay/webhook — SePay bank transfer notification.
 *
 * SePay polls our connected bank accounts; when a matching transfer arrives
 * (matched by `order_id` which is included in the transfer description by
 * the buyer), it POSTs the event here.
 *
 * Auth: SePay signs raw body with HMAC-SHA256(api_key) → header
 * `X-Sepay-Signature`. We verify (constant-time) before doing anything.
 *
 * Status semantics:
 *   - "success" → mark sale succeeded + grant license
 *   - "failed"  → mark sale failed (e.g. wrong amount, bank rejected)
 *   - "pending" → leave as pending; SePay will retry
 */
export async function POST(req: NextRequest) {
  await ensureVnpaySchema();
  if (!isSepayConfigured()) {
    // 200 (not 503) so SePay doesn't retry indefinitely.
    console.error('[sepay/webhook] gateway not configured — dropping webhook');
    return new NextResponse(null, { status: 200 });
  }

  const rawBody = await req.text();
  const apiKey = getSepayApiKey();

  // Header varies between SePay deployments — try common ones.
// High #16: SePay uses `Authorization: Apikey <sig>` not `Bearer` — the
// previous regex only matched Bearer, so any deployment sending the
// Apikey header failed signature verification and dropped every webhook.
  const signature =
    req.headers.get('x-sepay-signature') ??
    req.headers.get('sepay-signature') ??
    req.headers.get('authorization')?.replace(/^(?:Apikey|Bearer)\s+/i, '') ??
    '';

  if (!signature || !verifySepayWebhookSignature(rawBody, signature, apiKey)) {
    console.error('[sepay/webhook] signature verification failed');
    return new NextResponse(null, { status: 200 });
  }

  const payload = parseSepayWebhook(rawBody);
  if (!payload.order_id) {
    return new NextResponse(null, { status: 200 });
  }

  // Replay protection: reject webhooks older than 5 minutes. SePay's
  // signature still verifies on a replay, so without this check a
  // captured-and-replayed webhook could re-trigger the flow against
  // a sale that has since been refunded or disputed. Idempotency at
  // the sale-row level blocks the double-succeed; this blocks the
  // re-trigger of any side effects beyond that.
  if (payload.transaction_time) {
    const ageMs = Date.now() - new Date(payload.transaction_time).getTime();
    if (Number.isFinite(ageMs) && ageMs > 5 * 60_000) {
      console.warn('[sepay/webhook] stale event, ignoring', { ageMs, orderId: payload.order_id });
      return new NextResponse(null, { status: 200 });
    }
  }

  const sale = await dataGetSaleBySepayOrderId(payload.order_id);
  if (!sale) {
    console.warn('[sepay/webhook] sale not found for orderId', payload.order_id);
    return new NextResponse(null, { status: 200 });
  }

  // Dedup: <order_id>:<reference>. SePay may retry on non-2xx, and a
  // captured-and-replayed webhook could re-trigger side effects. The
  // sale-row idempotency below still acts as a second line of defense.
  const dedupKey = `${payload.order_id}:${payload.reference ?? ''}`;
  if (await isWebhookEventProcessed('sepay', dedupKey)) {
    return new NextResponse(null, { status: 200 });
  }

  // Idempotency
  if (sale.status === 'succeeded') {
    return new NextResponse(null, { status: 200 });
  }

  // CRITICAL: verify amount matches before granting the license.
  // SePay's webhook body has `amount` in whole VND (e.g. "10000" for a
  // 10,000 VND listing). Our DB stores cents × 100, so the same listing
  // is stored as `amount_cents = 1_000_000`. The helper divides by 100
  // to compare in the same unit. If a tampered webhook claims a higher
  // amount we reject without marking succeeded.
  if (!verifySepayAmount(sale.amount_cents, payload.amount)) {
    const receivedVnd = Number(payload.amount);
    const expectedVnd = Math.round(sale.amount_cents / 100);
    console.error(
      '[sepay/webhook] amount mismatch',
      { orderId: payload.order_id, expectedVnd, receivedVnd },
    );
    await logAudit({
      action: 'sepay_payment_amount_mismatch',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: { order_id: payload.order_id, expected_vnd: expectedVnd, received_vnd: receivedVnd },
    }).catch(() => {/* noop */});
    // SePay doesn't use response codes like VNPay. Just return 200 so it
    // doesn't retry a bad request.
    return new NextResponse(null, { status: 200 });
  }

  if (payload.status === 'success') {
    await dataMarkSepaySaleSucceeded(payload.order_id, payload.reference);
    // Phase 5: invalidate the admin billing dashboard memo so the new
    // marketplace revenue shows up on the next render without waiting
    // for the 60s memo TTL. Best-effort.
    try {
      invalidateAdminMetricsCache();
    } catch (err) {
      console.error('[sepay/webhook] metrics cache invalidation failed', err);
    }
    await logAudit({
      action: 'sepay_payment_succeeded',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: {
        order_id: payload.order_id,
        amount_vnd: payload.amount,
        bank: payload.bank,
        reference: payload.reference,
        buyer_id: sale.buyer_id,
        listing_id: sale.listing_id,
      },
    }).catch(() => {/* noop */});
    await recordWebhookEvent('sepay', dedupKey, 'sepay.succeeded');
    return new NextResponse(null, { status: 200 });
  }

  if (payload.status === 'failed') {
    await dataMarkSepaySaleFailed(payload.order_id);
    await logAudit({
      action: 'sepay_payment_failed',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: {
        order_id: payload.order_id,
        reference: payload.reference,
      },
    }).catch(() => {/* noop */});
  }

  // Either 'failed' or 'pending' — just ack so SePay stops retrying current cycle
  return new NextResponse(null, { status: 200 });
}