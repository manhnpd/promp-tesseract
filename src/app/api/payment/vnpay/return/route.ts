import { redirect } from 'next/navigation';
import { NextResponse, type NextRequest } from 'next/server';
import { dataGetSaleByVnpayTxnRef } from '@/lib/marketplace/queries';
import {
  parseVnpayQuery,
  verifyVnpaySignature,
  vnpayResponseStatus,
  getVnpayHashSecret,
} from '@/lib/payment/vnpay';
import { ensureVnpaySchema } from '@/lib/db';

export const runtime = 'nodejs';

/**
 * GET /api/payment/vnpay/return — VNPay browser redirect after payment.
 *
 * This is UX only — the IPN is the source of truth. We verify the signature
 * for defense-in-depth but redirect regardless so the user always sees
 * a confirmation page (not a blank screen).
 *
 * Sale status is determined by querying the DB — the IPN may have already
 * processed, or may still be in flight (rare but possible).
 */
export async function GET(req: NextRequest) {
  await ensureVnpaySchema();
  const url = new URL(req.url);
  const params = parseVnpayQuery(url.search);
  const txnRef = params.vnp_TxnRef;

  if (!txnRef) {
    return NextResponse.redirect(new URL('/marketplace?error=vnpay_no_txn', url.origin));
  }

  const secret = getVnpayHashSecret();
  // We always trust the IPN as the source of truth — but if signature check
  // fails here AND IPN hasn't fired yet, we flag for user to check.
  const signatureOk = secret ? verifyVnpaySignature(params, secret) : true;

  const sale = await dataGetSaleByVnpayTxnRef(txnRef);
  if (!sale) {
    return NextResponse.redirect(new URL(`/marketplace?error=vnpay_unknown_txn&ref=${encodeURIComponent(txnRef)}`, url.origin));
  }

  const status = vnpayResponseStatus(params.vnp_ResponseCode);
  const listingId = sale.listing_id;
  const isSuccess = sale.status === 'succeeded' || status.status === 'succeeded';
  const isCancelled = status.status === 'failed' && params.vnp_ResponseCode === '24';

  if (isSuccess) {
    return NextResponse.redirect(new URL(`/marketplace/${listingId}?vnpay=success`, url.origin));
  }
  if (isCancelled) {
    return NextResponse.redirect(new URL(`/marketplace/${listingId}?vnpay=cancelled`, url.origin));
  }
  if (!signatureOk && sale.status === 'pending') {
    return NextResponse.redirect(
      new URL(`/marketplace/${listingId}?vnpay=pending&signature=fail`, url.origin),
    );
  }
  return NextResponse.redirect(new URL(`/marketplace/${listingId}?vnpay=failed`, url.origin));
}