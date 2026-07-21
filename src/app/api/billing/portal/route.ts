import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { getStripe, getSubscription } from '@/lib/subscriptions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Create a Stripe Billing Portal session for the authenticated user and
 * return its URL. If Stripe is not configured, return 501 with a message
 * pointing the user at the supported billing paths (VietQR / PayOS).
 *
 * The legacy "mock /api/billing/upgrade" reference was removed in
 * Phase 1 — that endpoint is admin-only and rejects non-admins with 403.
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
          'Stripe chưa được cấu hình. Dùng VietQR (chuyển khoản ngân hàng VN) hoặc PayOS để nâng cấp.',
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
          'Bạn chưa có Stripe customer. Hoàn tất checkout qua /pricing trước.',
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