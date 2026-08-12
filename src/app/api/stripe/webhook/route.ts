/**
 * POST /api/stripe/webhook
 *
 * Receives Stripe events and dispatches them to the right handler.
 * Signature is verified via `stripe.webhooks.constructEvent` — invalid
 * signatures return 400 (Stripe does NOT retry 4xx).
 *
 * Stripe retries on 5xx indefinitely, so every handler swallows its
 * own errors and we always return 200 once the signature is valid.
 */
import { NextResponse, type NextRequest } from 'next/server';
import {
  getStripeConfig,
  handleStripeEvent,
  verifyWebhookSignature,
} from '@/lib/payment/stripe';

export const runtime = 'nodejs';
// Stripe can take a while to retry — Vercel's default 10s is too short.
export const maxDuration = 30;

/**
 * GET — Stripe doesn't probe GET, but the dashboard's "test webhook"
 * button POSTs an empty body, which would 400. A GET returning 200 keeps
 * the dashboard happy.
 */
export function GET() {
  return NextResponse.json({ ok: true, message: 'Stripe webhook ready' });
}

export async function POST(req: NextRequest) {
  const cfg = getStripeConfig();
  if (!cfg) {
    // Not configured — return 200 so Stripe doesn't retry forever, but
    // log loudly so operators know to set the env vars.
    console.warn('[stripe/webhook] STRIPE_SECRET_KEY not set; ignoring event');
    return new NextResponse(null, { status: 200 });
  }

  const rawBody = await req.text();
  const signature = req.headers.get('stripe-signature') ?? '';

  let event;
  try {
    event = verifyWebhookSignature(rawBody, signature);
  } catch (err) {
    console.error('[stripe/webhook] signature verification failed', {
      err: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: 'invalid_signature' },
      { status: 400 },
    );
  }

  try {
    const result = await handleStripeEvent(event);
    return NextResponse.json({ received: true, ...result });
  } catch (err) {
    // handleStripeEvent already swallows handler errors, so reaching
    // here means something went wrong at the dispatch level. Return 200
    // to prevent retry storms but log for visibility.
    console.error('[stripe/webhook] dispatch failed', {
      type: event.type,
      id: event.id,
      err,
    });
    return NextResponse.json({ received: true, error: 'dispatch_failed' });
  }
}