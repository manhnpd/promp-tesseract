import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { dataGetListing, dataCreateSale } from '@/lib/marketplace/queries';
import { splitAmount } from '@/lib/marketplace/fee';
import { createMomoPayment, isMomoConfigured } from '@/lib/payment/momo';
import { ensureVnpaySchema } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 30;

const CreateSchema = z.object({
  listingId: z.number().int().positive(),
  /** captureWallet | payWithATM | payWithCC | payWithQr — default captureWallet */
  requestType: z.enum(['captureWallet', 'payWithATM', 'payWithCC', 'payWithQr']).optional(),
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/**
 * POST /api/payment/momo/create
 *
 * Creates a MoMo payment for a marketplace listing. Buyer clicks "MoMo"
 * → POST this → backend calls MoMo gateway → returns payUrl → frontend
 * redirects.
 */
export async function POST(req: NextRequest) {
  await ensureVnpaySchema();
  if (!isMomoConfigured()) {
    return NextResponse.json(
      {
        error: 'momo_not_configured',
        message: 'MoMo chưa cấu hình. Liên hệ admin để bật.',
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

  // MoMo only supports VND
  if (listing.currency !== 'vnd') {
    return NextResponse.json(
      {
        error: 'currency_not_supported',
        message: 'MoMo chỉ hỗ trợ VND. Vui lòng dùng Stripe cho thanh toán quốc tế.',
      },
      { status: 400 },
    );
  }

  // MoMo amount is whole VND; listing.price_cents / 100
  const amountVnd = Math.round(listing.price_cents / 100);
  if (amountVnd < 1000) {
    return NextResponse.json(
      {
        error: 'amount_too_small',
        message: 'MoMo yêu cầu tối thiểu 1.000 VND.',
      },
      { status: 400 },
    );
  }

  const { platformFeeCents } = splitAmount(listing.price_cents);

  // Idempotent orderId — same buyer + listing + minute-bucket
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const orderId = `momo-${listing.id}-${Number(buyer.id)}-${minuteBucket}`;
  const requestId = orderId; // MoMo expects these to be related but distinct; we use same for tracing

  // Persist pending sale row first so we can match IPN
  await dataCreateSale({
    listingId: listing.id,
    buyerId: Number(buyer.id),
    sellerId: listing.seller_id,
    amountCents: listing.price_cents,
    platformFeeCents,
    currency: 'vnd',
    paymentMethod: 'momo',
    momoOrderId: orderId,
  });

  try {
    const response = await createMomoPayment({
      amountVnd,
      orderId,
      requestId,
      orderInfo: `Prompt Optimizer ${listing.title}`,
      returnUrl: `${APP_URL}/api/payment/momo/return`,
      ipnUrl: `${APP_URL}/api/payment/momo/ipn`,
      requestType: parsed.data.requestType,
    });

    if (response.errorCode !== 0 || !response.payUrl) {
      console.error('[momo/create] gateway error:', response);
      return NextResponse.json(
        {
          error: 'momo_gateway_error',
          errorCode: response.errorCode,
          message: response.localMessage || response.message || 'MoMo từ chối yêu cầu',
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      payUrl: response.payUrl,
      orderId,
      deeplink: response.deeplink,
      applink: response.applink,
      qrCodeUrl: response.qrCodeUrl,
      amountVnd,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể tạo thanh toán MoMo';
    console.error('[momo/create] error:', err);
    return NextResponse.json({ error: 'create_failed', message: msg }, { status: 502 });
  }
}