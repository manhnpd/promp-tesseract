import { NextResponse, type NextRequest } from 'next/server';
import { dataMarkVnpaySaleSucceeded, dataMarkVnpaySaleFailed, dataGetSaleByVnpayTxnRef } from '@/lib/marketplace/queries';
import {
  parseVnpayQuery,
  verifyVnpaySignature,
  vnpayResponseStatus,
  getVnpayHashSecret,
} from '@/lib/payment/vnpay';
import { verifyVnpayAmount } from '@/lib/payment/guards';
import { logAudit } from '@/lib/repos/audit';
import { ensureVnpaySchema } from '@/lib/db';
import { isWebhookEventProcessed, recordWebhookEvent } from '@/lib/subscriptions';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * POST /api/payment/vnpay/ipn — VNPay Instant Payment Notification (webhook).
 *
 * Per VNPay docs: this is the AUTHORITATIVE source of payment confirmation.
 * The return URL (browser redirect) is just UX — always trust the IPN.
 *
 * VNPay retries up to 3 times over 24h if our response isn't `00` (success)
 * or `01` (already processed). Idempotency is critical — we dedupe on
 * vnp_TxnRef + check existing sale status before updating.
 */
export async function POST(req: NextRequest) {
  await ensureVnpaySchema();
  const secret = getVnpayHashSecret();
  if (!secret) {
    return NextResponse.json({ error: 'vnpay_not_configured' }, { status: 503 });
  }

  // VNPay sends params either as form-urlencoded body or query string
  let rawBody = '';
  try {
    rawBody = await req.text();
  } catch {
    return NextResponse.json({ error: 'cannot_read_body' }, { status: 400 });
  }

  const params = parseVnpayQuery(rawBody || Object.fromEntries(new URLSearchParams(req.url.split('?')[1] ?? '')));

  // Verify signature FIRST — reject anything that doesn't have a valid HMAC.
  if (!verifyVnpaySignature(params, secret)) {
    console.error('[vnpay/ipn] signature verification failed for', params.vnp_TxnRef);
    return NextResponse.json(
      { RspCode: '97', Message: 'Invalid signature' },
      { status: 200 }, // VNPay expects 200 + RspCode in body
    );
  }

  const txnRef = params.vnp_TxnRef;
  const responseCode = params.vnp_ResponseCode;
  if (!txnRef) {
    return NextResponse.json({ RspCode: '01', Message: 'Missing txnRef' }, { status: 200 });
  }

  // Dedup: <txnRef>:<payDate>. VNPay retries up to 3 times over 24h on
  // non-`00`/`01` RspCode, so we short-circuit replays at the event-id
  // level. The sale-row idempotency below still acts as a second line
  // of defense for any cross-channel replays.
  const dedupKey = `${txnRef}:${params.vnp_PayDate ?? ''}`;
  if (await isWebhookEventProcessed('vnpay', dedupKey)) {
    return NextResponse.json({ RspCode: '00', Message: 'Already processed' }, { status: 200 });
  }

  // Replay protection (#45): vnp_PayDate is yyyyMMddHHmmss in GMT+7.
  // Reject events older than 5 minutes — without this, a captured-and-
  // replayed IPN can re-trigger the flow against a sale that has since
  // been refunded or disputed. Sale-row idempotency blocks double-succeed;
  // this blocks re-trigger of any other side effects.
  if (params.vnp_PayDate) {
    const match = params.vnp_PayDate.match(
      /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/,
    );
    if (match) {
      const payDateUtc = Date.UTC(
        Number(match[1]),
        Number(match[2]) - 1,
        Number(match[3]),
        Number(match[4]) - 7, // GMT+7 → UTC
        Number(match[5]),
        Number(match[6]),
      );
      const ageMs = Date.now() - payDateUtc;
      if (Number.isFinite(ageMs) && ageMs > 5 * 60_000) {
        console.warn(
          '[vnpay/ipn] stale event, ignoring',
          { ageMs, txnRef },
        );
        return NextResponse.json(
          { RspCode: '00', Message: 'OK (stale)' },
          { status: 200 },
        );
      }
    }
  }

  // Find existing pending sale
  const sale = await dataGetSaleByVnpayTxnRef(txnRef);
  if (!sale) {
    console.warn('[vnpay/ipn] sale not found for txnRef', txnRef);
    // Return 01 to tell VNPay "we don't have this txnRef" — they'll stop retrying
    return NextResponse.json({ RspCode: '01', Message: 'Order not found' }, { status: 200 });
  }

  // CRITICAL: verify amount matches what we created. Prevents a tampered
  // IPN from marking a $10 sale as paid for $100. VNPay sends vnp_Amount
  // as a string × 100 (e.g. "1000000" = 10,000 VND). Our DB stores
  // amount_cents in the same unit (cents × 100), so 10,000 VND =
  // 1,000,000 amount_cents. The helper compares in that single unit.
  if (!verifyVnpayAmount(sale.amount_cents, params.vnp_Amount)) {
    const receivedAmount = Number(params.vnp_Amount);
    const expectedAmount = sale.amount_cents;
    console.error(
      '[vnpay/ipn] amount mismatch',
      { txnRef, expectedAmount, receivedAmount },
    );
    await logAudit({
      action: 'vnpay_payment_amount_mismatch',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: { txn_ref: txnRef, expected_amount: expectedAmount, received_amount: receivedAmount },
    }).catch(() => {/* noop */});
    return NextResponse.json(
      // High #15: RspCode '04' isn't in the VNPay spec (00/01/02/97/99).
      // Unrecognized codes trigger a 24h retry storm on the gateway. Use
      // '02' which VNPay treats as a clean rejection.
      { RspCode: '02', Message: 'Amount mismatch' },
      { status: 200 },
    );
  }

  // Idempotency: if already succeeded (e.g. duplicate IPN), ack and stop
  if (sale.status === 'succeeded') {
    return NextResponse.json({ RspCode: '00', Message: 'Already processed' }, { status: 200 });
  }

  const status = vnpayResponseStatus(responseCode);

  if (status.status === 'succeeded') {
    const updated = await dataMarkVnpaySaleSucceeded(txnRef);
    // Phase 5: invalidate the admin billing dashboard memo so the new
    // marketplace revenue shows up on the next render without waiting
    // for the 60s memo TTL. Best-effort.
    try {
      invalidateAdminMetricsCache();
    } catch (err) {
      console.error('[vnpay/ipn] metrics cache invalidation failed', err);
    }
    await logAudit({
      action: 'vnpay_payment_succeeded',
      targetType: 'system',
      targetId: String(updated?.id ?? sale.id),
      metadata: {
        txn_ref: txnRef,
        amount_vnd: sale.amount_cents / 100,
        buyer_id: sale.buyer_id,
        listing_id: sale.listing_id,
      },
    }).catch(() => {/* noop */});
    await recordWebhookEvent('vnpay', dedupKey, 'vnpay.succeeded');
    return NextResponse.json({ RspCode: '00', Message: 'Success' }, { status: 200 });
  }

  // Pending — could be `07` (deducted but not confirmed). Don't mark failed yet.
  if (status.status === 'pending') {
    return NextResponse.json({ RspCode: '00', Message: 'Pending — will retry' }, { status: 200 });
  }

  // Definitively failed
  await dataMarkVnpaySaleFailed(txnRef, responseCode);
  await logAudit({
    action: 'vnpay_payment_failed',
    targetType: 'system',
    targetId: String(sale.id),
    metadata: {
      txn_ref: txnRef,
      response_code: responseCode,
      message: status.message,
    },
  }).catch(() => {/* noop */});
  await recordWebhookEvent('vnpay', dedupKey, 'vnpay.failed');
  return NextResponse.json({ RspCode: '00', Message: `Marked failed: ${status.message}` }, { status: 200 });
}

/** GET also handled — VNPay sometimes does GET during testing. */
export async function GET(req: NextRequest) {
  return POST(req);
}