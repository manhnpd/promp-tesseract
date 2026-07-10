import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { dataGetListing, dataGetConnectAccount, dataCreateSale } from '@/lib/marketplace/queries';
import { getStripe } from '@/lib/subscriptions';
import { splitAmount } from '@/lib/marketplace/fee';

export const runtime = 'nodejs';
export const maxDuration = 30;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

interface Params {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/marketplace/listings/[id]/purchase
 *
 * Creates a Stripe Payment Intent with destination charge + application fee
 * (30% platform fee). The buyer's card is charged; net amount is routed
 * to the seller's connected account via Stripe Connect.
 *
 * Webhook at /api/marketplace/webhook handles `payment_intent.succeeded`
 * to mark the sale `succeeded` and grant the license.
 */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const listingId = Number((await params).id);
  if (!Number.isFinite(listingId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const buyer = await dataGetUser();
  if (!buyer) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const listing = await dataGetListing(listingId, Number(buyer.id));
  if (!listing) return NextResponse.json({ error: 'not_found' }, { status: 404 });
  if (listing.status !== 'published') {
    return NextResponse.json({ error: 'not_purchasable' }, { status: 409 });
  }
  if (listing.seller_id === Number(buyer.id)) {
    return NextResponse.json({ error: 'cannot_buy_own' }, { status: 400 });
  }

  const sellerAccount = await dataGetConnectAccount(listing.seller_id);
  if (!sellerAccount?.charges_enabled) {
    return NextResponse.json({ error: 'seller_not_ready' }, { status: 409 });
  }

  const { platformFeeCents, sellerNetCents } = splitAmount(listing.price_cents);

  try {
    const paymentIntent = await stripe.paymentIntents.create(
      {
        amount: listing.price_cents,
        currency: listing.currency,
        application_fee_amount: platformFeeCents,
        transfer_data: { destination: sellerAccount.stripe_account_id },
        description: `Prompt Optimizer · ${listing.title}`,
        metadata: {
          listing_id: String(listing.id),
          seller_id: String(listing.seller_id),
          buyer_id: String(buyer.id),
          platform_fee_cents: String(platformFeeCents),
          seller_net_cents: String(sellerNetCents),
        },
        receipt_email: buyer.email,
        // Phase 5: Stripe Tax — auto-calculates VAT/GST based on customer address.
        // The buyer enters their billing address in the Payment Element form,
        // and Stripe Tax computes + adds tax to the charge.
        automatic_tax: { enabled: true },
      },
      // Idempotency key prevents double-charge on retry
      { idempotencyKey: `purchase:${listing.id}:${buyer.id}` },
    );

    if (!paymentIntent.client_secret) {
      throw new Error('No client_secret returned from Stripe');
    }

    // Persist a pending sale row so the webhook can update it on success
    await dataCreateSale({
      listingId: listing.id,
      buyerId: Number(buyer.id),
      sellerId: listing.seller_id,
      amountCents: listing.price_cents,
      platformFeeCents,
      currency: listing.currency,
      paymentMethod: 'stripe',
      stripePaymentIntentId: paymentIntent.id,
    });

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amountCents: listing.price_cents,
      platformFeeCents,
      sellerNetCents,
      currency: listing.currency,
      successUrl: `${APP_URL}/marketplace/${listing.id}?purchased=1`,
      cancelUrl: `${APP_URL}/marketplace/${listing.id}?cancelled=1`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe paymentIntent failed';
    console.error('[marketplace/purchase] error:', err);
    return NextResponse.json({ error: 'purchase_failed', message: msg }, { status: 502 });
  }
}