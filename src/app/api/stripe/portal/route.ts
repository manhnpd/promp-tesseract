import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { getStripe } from '@/lib/subscriptions';

export const runtime = 'nodejs';

const BodySchema = z.object({
  customerId: z.string().min(1),
});

/**
 * POST /api/stripe/portal — create a Stripe billing portal session and
 * return the URL for the client to redirect to. The portal lets the user
 * update their card, view invoices, and cancel the subscription.
 */
export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: 'stripe_not_configured', message: 'Stripe chưa được cấu hình.' },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as { customerId?: string };
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: 'customerId required' },
      { status: 400 },
    );
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: parsed.data.customerId,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/billing`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'stripe error';
    console.error('[stripe/portal] error:', err);
    return NextResponse.json({ error: 'stripe_failed', message: msg }, { status: 502 });
  }
}
