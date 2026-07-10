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
import { logAudit } from '@/lib/audit';
import { ensureVnpaySchema } from '@/lib/db';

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
    return new NextResponse(null, { status: 503 });
  }

  const rawBody = await req.text();
  const apiKey = getSepayApiKey();

  // Header varies between SePay deployments — try common ones
  const signature =
    req.headers.get('x-sepay-signature') ??
    req.headers.get('sepay-signature') ??
    req.headers.get('authorization')?.replace(/^Bearer\s+/, '') ??
    '';

  if (!signature || !verifySepayWebhookSignature(rawBody, signature, apiKey)) {
    console.error('[sepay/webhook] signature verification failed');
    return new NextResponse(null, { status: 200 });
  }

  const payload = parseSepayWebhook(rawBody);
  if (!payload.order_id) {
    return new NextResponse(null, { status: 200 });
  }

  const sale = await dataGetSaleBySepayOrderId(payload.order_id);
  if (!sale) {
    console.warn('[sepay/webhook] sale not found for orderId', payload.order_id);
    return new NextResponse(null, { status: 200 });
  }

  // Idempotency
  if (sale.status === 'succeeded') {
    return new NextResponse(null, { status: 200 });
  }

  if (payload.status === 'success') {
    await dataMarkSepaySaleSucceeded(payload.order_id, payload.reference);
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