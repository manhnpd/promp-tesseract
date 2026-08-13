/**
 * POST /api/stripe/checkout
 *
 * Create a Stripe Checkout Session for the requested plan and return
 * the URL the user should be redirected to. The webhook at
 * /api/stripe/webhook handles the actual upgrade.
 *
 * Auth required: the caller must be a logged-in user. We stamp the
 * user id in `client_reference_id` + `metadata.user_id` so the webhook
 * can locate the row without a sessions table.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import {
  createCheckoutSession,
  isStripeConfigured,
} from '@/lib/payment/stripe';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';

const Schema = z.object({
  plan: z.enum(['pro', 'team']),
});

export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  if (!isStripeConfigured()) {
    return NextResponse.json(
      {
        error: 'stripe_disabled',
        message: 'Stripe chưa được cấu hình. Set STRIPE_SECRET_KEY trong env.',
      },
      { status: 503 },
    );
  }

  const parsed = Schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }
  const { plan } = parsed.data;

  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'https://promp-tesseract-manhnpds-projects.vercel.app';

  let session: { sessionId: string; url: string; customerId: string | null };
  try {
    session = await createCheckoutSession({
      userId: Number(user.id),
      userEmail: user.email,
      plan,
      successUrl: `${appUrl}/billing/stripe-checkout?status=succeeded&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${appUrl}/pricing`,
    });
  } catch (err) {
    console.error('[stripe/checkout] create failed:', err);
    return NextResponse.json(
      {
        error: 'stripe_create_failed',
        message: err instanceof Error ? err.message : 'Stripe create-checkout failed.',
      },
      { status: 502 },
    );
  }

  // Best-effort audit — never fail the request on this.
  try {
    await logAudit({
      actorId: Number(user.id),
      actorEmail: user.email,
      action: 'stripe_checkout_initiated',
      targetType: 'user',
      targetId: Number(user.id),
      metadata: { session_id: session.sessionId, plan },
    });
  } catch (err) {
    console.error('[stripe/checkout] audit failed', err);
  }

  return NextResponse.json({
    sessionId: session.sessionId,
    plan,
    url: session.url,
    customerId: session.customerId,
  });
}