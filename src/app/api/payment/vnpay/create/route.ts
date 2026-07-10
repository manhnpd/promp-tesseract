import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { dataGetListing, dataCreateSale } from '@/lib/marketplace/queries';
import { splitAmount } from '@/lib/marketplace/fee';
import { buildVnpayPaymentUrl, isVnpayConfigured } from '@/lib/payment/vnpay';
import { ensureVnpaySchema } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 30;

const CreateSchema = z.object({
  listingId: z.number().int().positive(),
  /** Optional bank code to pre-select (e.g. 'VCB', 'TCB') */
  bankCode: z.string().optional(),
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/**
 * POST /api/payment/vnpay/create
 *
 * Creates a VNPay payment URL for a marketplace listing. Buyer clicks
 * "VNPay" → POST this → backend creates pending sale row + signed
 * payment URL → returns URL → frontend redirects.
 *
 * The sale row uses our unique `vnp_TxnRef` (= `vnpay-${listingId}-${buyerId}-${ts}`)
 * so the IPN webhook can match incoming notifications to the right sale.
 */
export async function POST(req: NextRequest) {
  // Migrate existing DBs to add payment_method + vnpay_txn_ref columns
  await ensureVnpaySchema();

  if (!isVnpayConfigured()) {
    return NextResponse.json(
      {
        error: 'vnpay_not_configured',
        message: 'VNPay chưa cấu hình. Liên hệ admin để bật.',
      },
      { status: 503 },
    );
  }

  const buyer = await dataGetUser();
  if (!buyer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = CreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  const listing = await dataGetListing(parsed.data.listingId, Number(buyer.id));
  if (!listing) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (listing.status !== 'published') {
    return NextResponse.json({ error: 'not_purchasable' }, { status: 409 });
  }
  if (listing.seller_id === Number(buyer.id)) {
    return NextResponse.json({ error: 'cannot_buy_own' }, { status: 400 });
  }

  // VNPay only supports VND. If listing is in USD, buyer must use Stripe.
  if (listing.currency !== 'vnd') {
    return NextResponse.json(
      {
        error: 'currency_not_supported',
        message: 'VNPay chỉ hỗ trợ VND. Vui lòng dùng Stripe cho thanh toán quốc tế.',
      },
      { status: 400 },
    );
  }

  // VNPay amount is in VND (whole number) — listing.price_cents is 1/100 of VND
  // so divide by 100 to get whole VND.
  const amountVnd = Math.round(listing.price_cents / 100);
  if (amountVnd < 1000) {
    return NextResponse.json(
      {
        error: 'amount_too_small',
        message: 'VNPay yêu cầu tối thiểu 1.000 VND. Vui lòng dùng Stripe cho listing nhỏ hơn.',
      },
      { status: 400 },
    );
  }

  const { platformFeeCents } = splitAmount(listing.price_cents);

  // Generate idempotent txn ref — same buyer + listing + minute-bucket
  // (VNPay requires unique vnp_TxnRef per attempt; we let buyer retry).
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const txnRef = `vnpay-${listing.id}-${Number(buyer.id)}-${minuteBucket}`;

  // Persist pending sale row first so we can match IPN
  await dataCreateSale({
    listingId: listing.id,
    buyerId: Number(buyer.id),
    sellerId: listing.seller_id,
    amountCents: listing.price_cents,
    platformFeeCents,
    currency: 'vnd',
    paymentMethod: 'vnpay',
    vnpayTxnRef: txnRef,
  });

  try {
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
      req.headers.get('x-real-ip') ??
      '127.0.0.1';

    const paymentUrl = buildVnpayPaymentUrl({
      amountVnd,
      orderInfo: `Prompt Optimizer ${listing.title}`,
      txnRef,
      returnUrl: `${APP_URL}/api/payment/vnpay/return`,
      ipnUrl: `${APP_URL}/api/payment/vnpay/ipn`,
      clientIp,
      bankCode: parsed.data.bankCode,
    });

    return NextResponse.json({
      paymentUrl,
      txnRef,
      amountVnd,
      returnUrl: `${APP_URL}/marketplace/${listing.id}`,
      cancelUrl: `${APP_URL}/marketplace/${listing.id}?vnpay=cancelled`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể tạo URL VNPay';
    console.error('[vnpay/create] error:', err);
    return NextResponse.json({ error: 'create_failed', message: msg }, { status: 502 });
  }
}