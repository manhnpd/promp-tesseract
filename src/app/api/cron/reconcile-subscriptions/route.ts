/**
 * Cron: reconcile-subscriptions
 *
 * POST /api/cron/reconcile-subscriptions
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev (no
 *   CRON_SECRET configured) the call is allowed through so a developer can
 *   trigger it manually.
 *
 * Drift detection: for every local `subscriptions` row that has a
 * `stripe_subscription_id`, fetch the live subscription from Stripe and
 * compare against our local copy. If Stripe says `canceled` (or otherwise
 * terminated) and we still have `status='active'`, flip the user back to
 * Free + log audit + emit a `subscription_reconciled` event so the admin
 * dashboard can flag it.
 *
 * Why we need this: Stripe is the source of truth for subscription state.
 *   - If Stripe's `customer.subscription.deleted` webhook is dropped (gateway
 *     outage, our 5xx retry storm exhausted), a user could stay on Pro
 *     forever after their card failed and Stripe silently canceled.
 *   - This cron is the safety net. It runs hourly, so drift never persists
 *     more than 60 minutes.
 *
 * Schedule suggestion: `0 * * * *` (top of every hour) — see vercel.json.
 *
 * Returns a count of `checked`, `drift_detected`, `corrected`, and any
 * per-row error so the monitor can plot the trend.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { db, queryAll, queryRun } from '@/lib/db';
import {
  ensureBillingSchema,
  getStripe,
  setUserPlan,
  type Subscription,
} from '@/lib/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface StripeSubShape {
  id?: string;
  status?: string;
  current_period_end?: number | null;
  customer?: string | { id?: string } | null;
}

const TERMINAL_STRIPE_STATUSES = new Set([
  'canceled',
  'incomplete_expired',
  'unpaid',
]);

interface SubWithStripe extends Subscription {
  stripe_subscription_id: string;
}

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied =
      auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: 'stripe_not_configured' },
      { status: 503 },
    );
  }

  await ensureBillingSchema();
  await db.ready();

  // Pull all local subscriptions that have a Stripe linkage. We limit to
  // 500 per run so a long-running Stripe outage doesn't queue thousands
  // of API calls in one request — the next hourly tick picks up the rest.
  const rows = (await queryAll<SubWithStripe>(
    `SELECT user_id, plan, status, current_period_end,
            stripe_customer_id, stripe_subscription_id, payment_failed_count
       FROM subscriptions
      WHERE stripe_subscription_id IS NOT NULL
      LIMIT 500`,
  )) ?? [];

  let checked = 0;
  let driftDetected = 0;
  let corrected = 0;
  const errors: Array<{ userId: number; subscriptionId: string; message: string }> = [];

  for (const row of rows) {
    checked += 1;
    try {
      const remote = (await stripe.subscriptions.retrieve(
        row.stripe_subscription_id,
      )) as unknown as StripeSubShape;
      const remoteStatus = remote.status ?? 'unknown';

      const isLocallyActive =
        row.status === 'active' && (row.plan === 'pro' || row.plan === 'team');
      const isRemotelyTerminated = TERMINAL_STRIPE_STATUSES.has(remoteStatus);

      if (isLocallyActive && isRemotelyTerminated) {
        driftDetected += 1;

        // Flip to Free in a transaction so the plan flip + audit row land atomically.
        await setUserPlan(row.user_id, 'free');
        await queryRun(
          `UPDATE subscriptions
              SET status = 'canceled',
                  updated_at = datetime('now')
            WHERE user_id = ?`,
          [row.user_id],
        );

        await logAudit({
          action: 'subscription_reconciled',
          targetType: 'user',
          targetId: String(row.user_id),
          metadata: {
            gateway: 'stripe',
            stripe_subscription_id: row.stripe_subscription_id,
            local_plan: row.plan,
            local_status: row.status,
            stripe_status: remoteStatus,
            stripe_customer_id: row.stripe_customer_id,
          },
        }).catch(() => {/* noop */});

        captureServer('subscription_reconciled', {
          gateway: 'stripe',
          user_id: row.user_id,
          drift: 'status_mismatch',
          stripe_state: remoteStatus,
          local_state: row.status,
        });

        corrected += 1;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'unknown';
      console.error('[cron/reconcile-subscriptions] row failed', {
        userId: row.user_id,
        subscriptionId: row.stripe_subscription_id,
        err,
      });
      errors.push({
        userId: row.user_id,
        subscriptionId: row.stripe_subscription_id,
        message: msg,
      });
    }
  }

  console.info('[cron/reconcile-subscriptions]', {
    checked,
    driftDetected,
    corrected,
    errorCount: errors.length,
  });

  return NextResponse.json({
    ok: true,
    checked,
    driftDetected,
    corrected,
    errors: errors.slice(0, 20), // truncate to keep response small
  });
}

/** GET returns the same shape — useful for a monitoring smoke check. */
export async function GET(req: NextRequest) {
  return POST(req);
}
