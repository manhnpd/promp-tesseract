import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { dataGetListing, dataCreateSale } from '@/lib/marketplace/queries';
import { splitAmount } from '@/lib/marketplace/fee';
import { createSepayCheckout, isSepayConfigured } from '@/lib/payment/sepay';
import { ensureVnpaySchema } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 30;

const CreateSchema = z.object({
  listingId: z.number().int().positive(),
});

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/**
 * POST /api/payment/sepay/create
 *
 * Creates a SePay checkout session. Returns the checkout URL + QR code URL
 * (when available). Buyer is redirected to checkout_url (or shown QR inline).
 *
 * Unlike VNPay/MoMo, SePay is a banking aggregator — there's no return URL
 * (buyer stays in their bank app). The "success" event comes via webhook
 * only. The client polls /api/payment/sepay/status/[orderId] to learn when
 * the sale succeeds.
 */
export async function POST(req: NextRequest) {
  await ensureVnpaySchema();
  if (!isSepayConfigured()) {
    return NextResponse.json(
      {
        error: 'sepay_not_configured',
        message: 'SePay chưa cấu hình. Liên hệ admin để bật.',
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
  if (listing.currency !== 'vnd') {
    return NextResponse.json(
      {
        error: 'currency_not_supported',
        message: 'SePay chỉ hỗ trợ VND. Vui lòng dùng Stripe cho thanh toán quốc tế.',
      },
      { status: 400 },
    );
  }

  const amountVnd = Math.round(listing.price_cents / 100);
  if (amountVnd < 1000) {
    return NextResponse.json(
      { error: 'amount_too_small', message: 'SePay yêu cầu tối thiểu 1.000 VND.' },
      { status: 400 },
    );
  }

  const { platformFeeCents } = splitAmount(listing.price_cents);

  // Idempotent orderId
  const minuteBucket = Math.floor(Date.now() / 60_000);
  const orderId = `sepay-${listing.id}-${Number(buyer.id)}-${minuteBucket}`;

  await dataCreateSale({
    listingId: listing.id,
    buyerId: Number(buyer.id),
    sellerId: listing.seller_id,
    amountCents: listing.price_cents,
    platformFeeCents,
    currency: 'vnd',
    paymentMethod: 'sepay',
    sepayOrderId: orderId,
  });

  try {
    const checkout = await createSepayCheckout({
      orderId,
      amountVnd,
      description: `Prompt Optimizer ${listing.title}`,
      buyerName: buyer.name ?? undefined,
      buyerEmail: buyer.email,
      successUrl: `${APP_URL}/marketplace/${listing.id}?sepay=success`,
      errorUrl: `${APP_URL}/marketplace/${listing.id}?sepay=error`,
      cancelUrl: `${APP_URL}/marketplace/${listing.id}?sepay=cancelled`,
      webhookUrl: `${APP_URL}/api/payment/sepay/webhook`,
    });

    return NextResponse.json({
      checkoutUrl: checkout.checkoutUrl,
      qrCodeUrl: checkout.qrCodeUrl,
      orderId,
      amountVnd,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể tạo thanh toán SePay';
    console.error('[sepay/create] error:', err);
    return NextResponse.json({ error: 'create_failed', message: msg }, { status: 502 });
  }
}