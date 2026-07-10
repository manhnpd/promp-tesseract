import { NextResponse, type NextRequest } from 'next/server';
import {
  dataMarkMomoSaleSucceeded,
  dataMarkMomoSaleFailed,
  dataGetSaleByMomoOrderId,
} from '@/lib/marketplace/queries';
import {
  parseMomoQuery,
  verifyMomoSignature,
  momoResultStatus,
  getMomoSecretKey,
  isMomoConfigured,
} from '@/lib/payment/momo';
import { logAudit } from '@/lib/audit';
import { ensureVnpaySchema } from '@/lib/db';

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
    return new NextResponse(null, { status: 503 });
  }

  let rawBody = '';
  try {
    rawBody = await req.text();
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const params = parseMomoQuery(rawBody || Object.fromEntries(new URLSearchParams(req.url.split('?')[1] ?? '')));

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

  const sale = await dataGetSaleByMomoOrderId(orderId);
  if (!sale) {
    console.warn('[momo/ipn] sale not found for orderId', orderId);
    return new NextResponse(null, { status: 200 });
  }

  // Idempotency
  if (sale.status === 'succeeded') {
    return new NextResponse(null, { status: 204 });
  }

  const status = momoResultStatus(resultCode);

  if (status.status === 'succeeded') {
    await dataMarkMomoSaleSucceeded(orderId, transId);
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
  return new NextResponse(null, { status: 200 });
}