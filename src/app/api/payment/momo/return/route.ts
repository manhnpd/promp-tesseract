import { NextResponse, type NextRequest } from 'next/server';
import { dataGetSaleByMomoOrderId } from '@/lib/marketplace/queries';
import {
  parseMomoQuery,
  verifyMomoSignature,
  momoResultStatus,
  getMomoSecretKey,
  isMomoConfigured,
} from '@/lib/payment/momo';
import { ensureVnpaySchema } from '@/lib/db';

export const runtime = 'nodejs';

/**
 * GET /api/payment/momo/return — MoMo browser redirect after payment.
 *
 * UX only — IPN is source of truth. We always redirect to the listing page
 * with a query param indicating success/cancel/pending so the page can show
 * the right message. We still verify the signature for defense-in-depth.
 */
export async function GET(req: NextRequest) {
  await ensureVnpaySchema();
  const url = new URL(req.url);
  const params = parseMomoQuery(url.search);

  const orderId = params.orderId;
  if (!orderId) {
    return NextResponse.redirect(new URL('/marketplace?error=momo_no_order', url.origin));
  }

  const secretKey = getMomoSecretKey();
  const signatureOk = isMomoConfigured() ? verifyMomoSignature(params, secretKey) : true;

  const sale = await dataGetSaleByMomoOrderId(orderId);
  if (!sale) {
    return NextResponse.redirect(new URL(`/marketplace?error=momo_unknown_order&ref=${encodeURIComponent(orderId)}`, url.origin));
  }

  const status = momoResultStatus(Number(params.resultCode));
  const listingId = sale.listing_id;
  const isSuccess = sale.status === 'succeeded' || status.status === 'succeeded';
  const isCancelled = Number(params.resultCode) === 7001 || status.status === 'failed' && !signatureOk;

  if (isSuccess) {
    return NextResponse.redirect(new URL(`/marketplace/${listingId}?momo=success`, url.origin));
  }
  if (isCancelled) {
    return NextResponse.redirect(new URL(`/marketplace/${listingId}?momo=cancelled`, url.origin));
  }
  return NextResponse.redirect(new URL(`/marketplace/${listingId}?momo=failed`, url.origin));
}