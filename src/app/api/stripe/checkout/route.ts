import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { getStripe } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'validation' }, { status: 400 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      {
        error: 'stripe_not_configured',
        message: 'Stripe chưa được cấu hình. Set STRIPE_SECRET_KEY để bật thanh toán.',
      },
      { status: 503 },
    );
  }

  const priceEnvVar = parsed.data.plan === 'pro' ? 'STRIPE_PRICE_PRO' : 'STRIPE_PRICE_TEAM';
  const priceId = process.env[priceEnvVar];
  if (!priceId) {
    return NextResponse.json(
      {
        error: 'price_not_configured',
        message: `Chưa set ${priceEnvVar} env var`,
      },
      { status: 503 },
    );
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      customer_email: user.email,
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/pricing`,
      metadata: { userId: String(user.id), plan: parsed.data.plan },
      // Phase 5: Stripe Tax — auto-calculates VAT/GST for international customers.
      // Requires Stripe Tax to be enabled in dashboard with origin address set.
      // Safe to enable in test mode even before full tax setup (rate = 0).
      automatic_tax: { enabled: true },
      billing_address_collection: 'required',
      // Tax ID collection for B2B customers (optional in checkout UI)
      tax_id_collection: { enabled: true },
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return NextResponse.json(
      { error: 'stripe_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
