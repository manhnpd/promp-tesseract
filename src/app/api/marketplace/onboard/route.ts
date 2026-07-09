import { NextResponse, type NextRequest } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount, dataUpsertConnectAccount } from '@/lib/marketplace/queries';
import { getStripe } from '@/lib/subscriptions';
import { logAudit } from '@/lib/audit';
import { ensureBillingSchema } from '@/lib/subscriptions';

export const runtime = 'nodejs';
export const maxDuration = 30;

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

/**
 * POST /api/marketplace/onboard
 *
 * Body: optional { country?: string } (defaults to US).
 *
 * Creates or reuses a Stripe Connect Express account for the current user
 * and returns a one-time onboarding link. The user completes KYC on Stripe,
 * is redirected back to /seller/onboarding/return, where this route's
 * counterpart updates charges_enabled from the account status.
 */
export async function POST(req: NextRequest) {
  await ensureBillingSchema();
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      {
        error: 'stripe_not_configured',
        message: 'Stripe chưa cấu hình. Liên hệ admin để bật marketplace.',
      },
      { status: 503 },
    );
  }

  let body: { country?: string } = {};
  try {
    body = (await req.json()) as { country?: string };
  } catch {
    /* empty body ok */
  }
  const country = body.country ?? 'US';

  // Reuse existing account if it exists
  let account = await dataGetConnectAccount(Number(user.id));

  if (!account) {
    try {
      const created = await stripe.accounts.create({
        type: 'express',
        country,
        email: user.email,
        capabilities: {
          transfers: { requested: true },
        },
        business_type: 'individual',
        metadata: { user_id: String(user.id), prompt_optimizer_user: '1' },
      });
      await dataUpsertConnectAccount({
        userId: Number(user.id),
        stripeAccountId: created.id,
        country: created.country ?? country,
        defaultCurrency: created.default_currency ?? 'usd',
        chargesEnabled: created.charges_enabled ?? false,
        payoutsEnabled: created.payouts_enabled ?? false,
        detailsSubmitted: created.details_submitted ?? false,
      });
      account = (await dataGetConnectAccount(Number(user.id)))!;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Stripe Connect create failed';
      console.error('[marketplace/onboard] create error:', err);
      return NextResponse.json({ error: 'create_failed', message: msg }, { status: 502 });
    }
  }

  // Create onboarding link
  try {
    const link = await stripe.accountLinks.create({
      account: account!.stripe_account_id,
      refresh_url: `${APP_URL}/seller/onboarding`,
      return_url: `${APP_URL}/seller/onboarding/return`,
      type: 'account_onboarding',
    });

    await logAudit({
      actorId: Number(user.id),
      actorEmail: user.email,
      action: 'marketplace_onboard_started',
      targetType: 'user',
      targetId: String(user.id),
      metadata: { stripe_account_id: account!.stripe_account_id },
    }).catch(() => {/* noop */});

    return NextResponse.json({ url: link.url, accountId: account!.stripe_account_id });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe accountLink create failed';
    console.error('[marketplace/onboard] link error:', err);
    return NextResponse.json({ error: 'link_failed', message: msg }, { status: 502 });
  }
}

/**
 * GET /api/marketplace/onboard — refresh account status from Stripe.
 * Called when the user returns from onboarding to sync charges_enabled.
 */
export async function GET() {
  await ensureBillingSchema();
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });

  const account = await dataGetConnectAccount(Number(user.id));
  if (!account) return NextResponse.json({ account: null });

  try {
    const remote = await stripe.accounts.retrieve(account.stripe_account_id);
    await dataUpsertConnectAccount({
      userId: Number(user.id),
      stripeAccountId: remote.id,
      chargesEnabled: remote.charges_enabled ?? false,
      payoutsEnabled: remote.payouts_enabled ?? false,
      detailsSubmitted: remote.details_submitted ?? false,
      country: remote.country ?? null,
      defaultCurrency: remote.default_currency ?? null,
    });
    const fresh = (await dataGetConnectAccount(Number(user.id)))!;
    return NextResponse.json({ account: fresh });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe retrieve failed';
    console.error('[marketplace/onboard] refresh error:', err);
    return NextResponse.json({ error: 'refresh_failed', message: msg }, { status: 502 });
  }
}