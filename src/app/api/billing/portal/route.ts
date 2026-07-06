import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { getStripe, getSubscription } from '@/lib/subscriptions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Create a Stripe Billing Portal session for the authenticated user and
 * return its URL. If Stripe is not configured, return 501 with a message
 * pointing the user at the mock /api/billing/upgrade endpoint.
 */
export async function POST(_req: NextRequest) {
  const user = await dataGetUser();
  if (!user) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập để mở billing portal.' },
      { status: 401 },
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      {
        error: 'stripe_not_configured',
        message:
          'Stripe chưa được cấu hình. Tạm thời dùng mock upgrade: POST /api/billing/upgrade với body { "plan": "pro" | "team" }.',
        mockEndpoint: '/api/billing/upgrade',
      },
      { status: 501 },
    );
  }

  let sub;
  try {
    sub = await getSubscription(Number(user.id));
  } catch (err) {
    return NextResponse.json(
      { error: 'lookup_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }

  if (!sub?.stripe_customer_id) {
    return NextResponse.json(
      {
        error: 'no_customer',
        message:
          'Bạn chưa có Stripe customer. Hoàn tất checkout trước hoặc dùng POST /api/billing/upgrade (mock).',
        mockEndpoint: '/api/billing/upgrade',
      },
      { status: 404 },
    );
  }

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${process.env.NEXT_PUBLIC_APP_URL ?? ''}/settings`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return NextResponse.json(
      { error: 'portal_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}