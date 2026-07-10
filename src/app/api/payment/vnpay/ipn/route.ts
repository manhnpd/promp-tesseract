import { NextResponse, type NextRequest } from 'next/server';
import { dataMarkVnpaySaleSucceeded, dataMarkVnpaySaleFailed, dataGetSaleByVnpayTxnRef } from '@/lib/marketplace/queries';
import {
  parseVnpayQuery,
  verifyVnpaySignature,
  vnpayResponseStatus,
  getVnpayHashSecret,
} from '@/lib/payment/vnpay';
import { logAudit } from '@/lib/audit';
import { ensureVnpaySchema } from '@/lib/db';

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

  // Find existing pending sale
  const sale = await dataGetSaleByVnpayTxnRef(txnRef);
  if (!sale) {
    console.warn('[vnpay/ipn] sale not found for txnRef', txnRef);
    // Return 01 to tell VNPay "we don't have this txnRef" — they'll stop retrying
    return NextResponse.json({ RspCode: '01', Message: 'Order not found' }, { status: 200 });
  }

  // Idempotency: if already succeeded (e.g. duplicate IPN), ack and stop
  if (sale.status === 'succeeded') {
    return NextResponse.json({ RspCode: '00', Message: 'Already processed' }, { status: 200 });
  }

  const status = vnpayResponseStatus(responseCode);

  if (status.status === 'succeeded') {
    const updated = await dataMarkVnpaySaleSucceeded(txnRef);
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
  return NextResponse.json({ RspCode: '00', Message: `Marked failed: ${status.message}` }, { status: 200 });
}

/** GET also handled — VNPay sometimes does GET during testing. */
export async function GET(req: NextRequest) {
  return POST(req);
}