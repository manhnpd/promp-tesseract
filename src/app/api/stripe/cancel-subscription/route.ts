import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { getStripe } from '@/lib/subscriptions';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';

const BodySchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
});

/**
 * POST /api/stripe/cancel-subscription — cancel the user's subscription
 * at the end of the current period. The user keeps paid features until
 * that date, then auto-reverts to free.
 */
export async function POST(req: NextRequest) {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: 'stripe_not_configured' },
      { status: 503 },
    );
  }

  const body = (await req.json().catch(() => ({}))) as { plan?: string };
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'validation' }, { status: 400 });
  }

  // Look up the customer and cancel the active subscription
  const customers = await stripe.customers.list({ email: user.email, limit: 1 });
  const customer = customers.data[0];
  if (!customer) {
    return NextResponse.json({ error: 'no_stripe_customer' }, { status: 404 });
  }

  const subs = await stripe.subscriptions.list({
    customer: customer.id,
    status: 'active',
    limit: 1,
  });
  const sub = subs.data[0];
  if (!sub) {
    return NextResponse.json({ error: 'no_active_subscription' }, { status: 404 });
  }

  try {
    const cancelled = await stripe.subscriptions.update(sub.id, {
      cancel_at_period_end: true,
    });
    await logAudit({
      actorId: Number(user.id),
      actorEmail: user.email,
      action: 'subscription_cancel_requested',
      targetType: 'user',
      targetId: String(user.id),
      metadata: {
        plan: parsed.data.plan,
        subscription_id: sub.id,
        cancel_at: cancelled.cancel_at,
        cancel_at_period_end: cancelled.cancel_at_period_end,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'stripe error';
    console.error('[stripe/cancel-subscription] error:', err);
    return NextResponse.json({ error: 'cancel_failed', message: msg }, { status: 502 });
  }
}
