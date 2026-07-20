import { NextResponse, type NextRequest } from 'next/server';
import {
  ensureBillingSchema,
  getStripe,
  setUserPlan,
  incrementPaymentFailed,
  resetPaymentFailed,
  getSubscription,
  isWebhookEventProcessed,
  PLAN_PRICES_VND,
  recordWebhookEvent,
  type Plan,
} from '@/lib/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { db, queryOne, queryRun } from '@/lib/db';
import {
  sendEmail,
  paymentReceiptEmail,
  paymentFailedEmail,
} from '@/lib/email';
import { generateInvoiceNumber } from '@/lib/invoice';
import { getVndFromUsdCents } from '@/lib/fx';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Map Stripe price IDs (or lookup_keys) → our internal plan tier.
 * Configure real price IDs via env or directly in this table.
 */
const PRICE_TO_PLAN: Record<string, Plan> = {
  price_pro_monthly: 'pro',
  price_team_monthly: 'team',
};

/* ------------------------------------------------------------------ */
/*  Stripe object shapes (the parts we read)                          */
/* ------------------------------------------------------------------ */

interface StripePrice {
  id?: string | null;
  lookup_key?: string | null;
}

interface StripeSubscriptionItem {
  price?: StripePrice;
}

interface StripeSubscription {
  id?: string | null;
  customer?: string | { id?: string } | null;
  status?: string;
  current_period_end?: number | null;
  metadata?: { userId?: string | string[]; plan?: string };
  items?: { data?: StripeSubscriptionItem[] };
}

interface StripeCheckoutSession {
  id?: string | null;
  customer?: string | null;
  subscription?: string | null;
  metadata?: { userId?: string | string[]; plan?: string };
}

interface StripeInvoice {
  id?: string | null;
  subscription?: string | { id?: string } | null;
  customer?: string | { id?: string } | null;
  lines?: { data?: Array<{ price?: StripePrice }> };
  // The fields below are read for payment-receipt emails (M2).
  // hosted_invoice_url: only on finalized invoices with a hosted page.
  // amount_paid / currency: gross amount in smallest unit, e.g. 1999 USD.
  amount_paid?: number | null;
  amount_due?: number | null;
  currency?: string | null;
  hosted_invoice_url?: string | null;
  number?: string | null;
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function extractUserId(metadata: { userId?: string | string[] } | null | undefined): number {
  const raw = metadata?.userId;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return Number(value);
}

/**
 * Resolve the internal plan tier from a Stripe price (preferring lookup_key,
 * falling back to the price id and the configured STRIPE_PRICE_* env vars).
 */
function resolvePlanFromPrice(price: StripePrice | null | undefined): Plan | null {
  const priceId = price?.id ?? null;
  const lookupKey = price?.lookup_key ?? null;

  if (lookupKey && PRICE_TO_PLAN[lookupKey]) return PRICE_TO_PLAN[lookupKey];
  if (priceId && PRICE_TO_PLAN[priceId]) return PRICE_TO_PLAN[priceId];

  if (priceId && priceId === process.env.STRIPE_PRICE_PRO) return 'pro';
  if (priceId && priceId === process.env.STRIPE_PRICE_TEAM) return 'team';

  return null;
}

function resolvePlanFromSubscription(sub: StripeSubscription): Plan | null {
  const item = sub.items?.data?.[0];
  return resolvePlanFromPrice(item?.price);
}

function resolvePlanFromInvoice(invoice: StripeInvoice): Plan | null {
  const line = invoice.lines?.data?.[0];
  return resolvePlanFromPrice(line?.price);
}

function statusFromStripe(status: string | undefined): 'active' | 'canceled' | 'past_due' | 'incomplete' {
  if (status === 'active' || status === 'trialing') return 'active';
  if (status === 'past_due' || status === 'unpaid') return 'past_due';
  if (status === 'canceled' || status === 'incomplete_expired') return 'canceled';
  if (status === 'incomplete') return 'incomplete';
  return 'active';
}

async function ensureSubsTable(): Promise<void> {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id INTEGER PRIMARY KEY,
      plan TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      current_period_end INTEGER,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
}

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ?? 'http://localhost:3000';

/**
 * M2: send the payment receipt email after a successful Stripe invoice.
 * Resolves the user + plan + amount, then fires a single transactional
 * email. Failures are logged but do not propagate — Stripe has already
 * charged the customer, and a missing receipt email shouldn't trigger
 * a webhook retry storm.
 */
async function trySendPaymentReceiptEmail(
  userId: number,
  invoice: StripeInvoice,
): Promise<void> {
  try {
    const user = await queryOne<{ email: string; name: string | null }>(
      'SELECT email, name FROM users WHERE id = ?',
      [userId],
    );
    if (!user?.email) return;

    const sub = await getSubscription(userId);
    const plan = sub?.plan;
    if (plan !== 'pro' && plan !== 'team') return;

    // Stripe sends amounts as the smallest currency unit (cents for USD,
    // xu for VND). The invoice.lines[].price → unit_amount is the same
    // shape, but the invoice.amount_paid is the total after tax/discount.
    const amountMinor = Number(invoice.amount_paid ?? 0);
    const currency = (invoice.currency ?? 'usd').toUpperCase();

    const invoiceUrl =
      typeof invoice.hosted_invoice_url === 'string' && invoice.hosted_invoice_url
        ? invoice.hosted_invoice_url
        : null;

    const tpl = paymentReceiptEmail({
      name: user.name,
      plan,
      amountMinor,
      currency,
      invoiceUrl,
      appUrl: APP_URL,
    });
    await sendEmail({ to: user.email, ...tpl });
  } catch (err) {
    // Receipt email is best-effort — never reject the webhook for this.
    console.error('[stripe/webhook] payment receipt email failed:', err);
  }
}

/**
 * M2: send the dunning email after `incrementPaymentFailed` has updated
 * the user's failure counter. Re-reads the subscription to get the
 * fresh failure_count that the incremented counter reflects.
 */
async function trySendPaymentFailedEmail(userId: number): Promise<void> {
  try {
    const user = await queryOne<{ email: string; name: string | null }>(
      'SELECT email, name FROM users WHERE id = ?',
      [userId],
    );
    if (!user?.email) return;

    const sub = await getSubscription(userId);
    const plan = sub?.plan;
    if (plan !== 'pro' && plan !== 'team') return;

    const failureCount = sub?.payment_failed_count ?? 1;

    const tpl = paymentFailedEmail({
      name: user.name,
      plan,
      failureCount,
      appUrl: APP_URL,
    });
    await sendEmail({ to: user.email, ...tpl });
  } catch (err) {
    console.error('[stripe/webhook] payment-failed email failed:', err);
  }
}

/**
 * Apply a Stripe Subscription to our local DB:
 *  - setUserPlan() to flip the plan (and bump the token quota)
 *  - record current_period_end, status, and Stripe IDs
 *
 * Critical #15: Stripe does NOT copy Checkout Session metadata onto the
 * resulting Subscription. Subscriptions created out-of-band (Customer
 * Portal, dashboard, manual API) arrive here without userId metadata.
 * Fall back to looking up by stripe_customer_id so those events don't
 * get silently dropped.
 */
async function applySubscription(subscription: StripeSubscription): Promise<void> {
  let userId = extractUserId(subscription.metadata);
  if (!Number.isFinite(userId) || userId <= 0) {
    const customerId =
      typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer?.id ?? null;
    if (customerId) {
      const row = await queryOne<{ user_id: number }>(
        'SELECT user_id FROM subscriptions WHERE stripe_customer_id = ?',
        [customerId],
      );
      if (row) {
        userId = row.user_id;
        console.warn(
          '[stripe/webhook] resolved userId by stripe_customer_id for subscription',
          subscription.id,
        );
      } else {
        console.warn(
          '[stripe/webhook] no userId for subscription',
          subscription.id,
          '— no metadata, no matching customer. Event dropped.',
        );
        return;
      }
    } else {
      console.warn(
        '[stripe/webhook] no userId and no customer for subscription',
        subscription.id,
        '— event dropped.',
      );
      return;
    }
  }

  await ensureSubsTable();

  const plan = resolvePlanFromSubscription(subscription);
  if (plan) {
    await setUserPlan(userId, plan);
    // Phase 5: invalidate the admin billing dashboard memo so the new
    // active subscriber shows up on the next render without waiting
    // for the 60s memo TTL. Best-effort — failure here is irrelevant
    // (the memo will expire on its own). Skipped for `customer.sub-
    // scription.deleted` because downgrades don't add revenue.
    try {
      invalidateAdminMetricsCache();
    } catch (err) {
      console.error('[stripe/webhook] metrics cache invalidation failed', err);
    }
  }

  const status = statusFromStripe(subscription.status);
  const periodEnd = subscription.current_period_end ?? null;
  const customerId =
    typeof subscription.customer === 'string'
      ? subscription.customer
      : subscription.customer?.id ?? null;
  const subscriptionId = subscription.id ?? null;

  await db.queryRun(
    `INSERT INTO subscriptions (user_id, plan, status, current_period_end, stripe_customer_id, stripe_subscription_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(user_id) DO UPDATE SET
       plan = COALESCE(excluded.plan, subscriptions.plan),
       status = excluded.status,
       current_period_end = excluded.current_period_end,
       stripe_customer_id = COALESCE(excluded.stripe_customer_id, subscriptions.stripe_customer_id),
       stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, subscriptions.stripe_subscription_id),
       updated_at = datetime('now')`,
    [userId, plan ?? 'free', status, periodEnd, customerId, subscriptionId],
  );
}

/* ------------------------------------------------------------------ */
/*  Phase 3 Agent 2 — VAT invoice helpers                              */
/* ------------------------------------------------------------------ */

/**
 * Best-effort insert of a VAT invoice row for a successful Stripe
 * invoice. Called from BOTH the subscription path and the
 * customer-lookup path on `invoice.payment_succeeded`. Failures are
 * logged but never propagate — the user is already upgraded by the
 * caller, and the monthly-invoice cron can backfill missing rows.
 */
async function tryRecordStripeInvoice(
  userId: number,
  plan: Plan | null | undefined,
  invoice: StripeInvoice,
): Promise<void> {
  if (!invoice.id) return;
  if (plan !== 'pro' && plan !== 'team') return;

  try {
    await ensureBillingSchema();
    // Idempotency: skip if we've already inserted a row for this
    // stripe_invoice_id. Replays of the same webhook would otherwise
    // create duplicate invoice numbers.
    const existing = await queryOne<{ 1: number }>(
      'SELECT 1 AS "1" FROM invoices WHERE stripe_invoice_id = ?',
      [invoice.id],
    );
    if (existing) return;

    const currency = (invoice.currency ?? 'usd').toLowerCase();
    // VND-denominated charges are stored 1:1; USD charges are converted
    // via the live FX rate from @/lib/fx (cached 24h, with a static
    // fallback if the FX provider is unreachable so webhooks never block).
    const amountMinor = Number(invoice.amount_paid ?? 0);
    const amountVnd =
      currency === 'vnd' ? amountMinor : await getVndFromUsdCents(amountMinor);

    // Mirror the cron convention: amount_vnd = price, vat_vnd = 10%
    // of that, total = price + vat. If we have a usable amount we use
    // it; otherwise fall back to the plan's monthly list price.
    const baseVnd =
      amountVnd > 0 ? amountVnd : PLAN_PRICES_VND[plan].monthly;
    const vatVnd = Math.round(baseVnd * 0.1);
    const invoiceNumber = await generateInvoiceNumber();
    await queryRun(
      `INSERT INTO invoices (
          user_id, invoice_number, plan, amount_vnd, vat_vnd, currency,
          status, issued_at, paid_at, stripe_invoice_id
       ) VALUES (?, ?, ?, ?, ?, ?, 'paid', datetime('now'), datetime('now'), ?)`,
      [
        userId,
        invoiceNumber,
        plan,
        baseVnd,
        vatVnd,
        'VND',
        invoice.id,
      ],
    );
  } catch (err) {
    console.error('[stripe/webhook] invoice insert failed', err);
  }
}

/**
 * Apply a `charge.refunded` event to the local invoices row, if any.
 * Stripe sends this when a refund settles, so we mirror the admin
 * refund endpoint's behaviour: flip status, stamp refunded_at, emit
 * the funnel event + audit row.
 *
 * Looks up the local invoice by `stripe_invoice_id` (indexed in
 * `subscriptions.ensureBillingSchema`). If no matching row exists,
 * silently no-ops — there might not be a local invoice for every
 * Stripe charge (e.g. legacy payments predating the table).
 */
async function applyStripeRefundLocally(
  stripeInvoiceId: string,
  charge: {
    id?: string | null;
    amount_refunded?: number | null;
    currency?: string | null;
    refunds?: {
      data?: Array<{ id?: string | null; amount?: number | null }>;
    };
  },
): Promise<void> {
  try {
    await ensureBillingSchema();
    const invoice = await queryOne<{
      id: number;
      invoice_number: string;
      user_id: number;
      status: string;
    }>(
      'SELECT id, invoice_number, user_id, status FROM invoices WHERE stripe_invoice_id = ?',
      [stripeInvoiceId],
    );
    if (!invoice) return;
    if (invoice.status !== 'paid') return; // already refunded or voided

    const refundRow = charge.refunds?.data?.[0];
    const refundId = refundRow?.id ?? charge.id ?? stripeInvoiceId;
    const amountMinor = Number(
      refundRow?.amount ?? charge.amount_refunded ?? 0,
    );
    const currency = (charge.currency ?? 'usd').toUpperCase();

    await queryRun(
      `UPDATE invoices
          SET status = 'refunded',
              refunded_at = datetime('now')
        WHERE id = ?`,
      [invoice.id],
    );

    captureServer('payment_refunded', {
      gateway: 'stripe',
      amount_minor: amountMinor,
      currency,
      user_id: invoice.user_id,
      refund_id: refundId,
    });

    await logAudit({
      actorEmail: 'system@stripe-webhook',
      action: 'stripe_refund_webhook',
      targetType: 'invoice',
      targetId: invoice.invoice_number,
      metadata: {
        refund_id: refundId,
        amount_minor: amountMinor,
        currency,
        stripe_invoice_id: stripeInvoiceId,
        user_id: invoice.user_id,
        source: 'charge.refunded',
      },
    }).catch(() => undefined);
  } catch (err) {
    console.error('[stripe/webhook] applyStripeRefundLocally failed', err);
  }
}

/* ------------------------------------------------------------------ */
/*  Webhook entry point                                                */
/* ------------------------------------------------------------------ */

export async function POST(req: NextRequest) {
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 });
  }

  const sig = req.headers.get('stripe-signature') ?? '';
  const rawBody = await req.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    // Stripe SDK throws a StripeSignatureVerificationError with a
    // descriptive message; log so production signature issues are
    // visible in Vercel logs without tailing the Stripe dashboard.
    console.error(
      '[stripe/webhook] signature verification failed',
      err instanceof Error ? err.message : 'unknown',
    );
    return NextResponse.json(
      { error: 'invalid_signature', message: err instanceof Error ? err.message : 'unknown' },
      { status: 400 },
    );
  }

  // #42: dedup at the event-id level. Stripe sends webhooks at-least-once
  // and the existing handlers are only mostly idempotent (setUserPlan is
  // upsert-by-user_id, the subscriptions row is upserted). A replay storm
  // can still fire the same event multiple times — without a dedup table
  // we can't tell. Check first, insert after, fail-open if the insert
  // races so a concurrent retry doesn't 500.
  if (await isWebhookEventProcessed('stripe', event.id)) {
    return NextResponse.json({ received: true, dedup: true });
  }

  // Each event is wrapped in its own try/catch so we always return 200 — Stripe
  // retries on 5xx, and a downstream DB hiccup should not cause duplicate
  // processing of the same event.
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as unknown as StripeCheckoutSession;
        const userId = extractUserId(session.metadata);
        const plan = Array.isArray(session.metadata?.plan)
          ? session.metadata?.plan[0]
          : session.metadata?.plan;
        if (Number.isFinite(userId) && userId > 0 && (plan === 'pro' || plan === 'team')) {
          await ensureSubsTable();
          await db.queryRun(
            `INSERT INTO subscriptions (user_id, plan, status, stripe_customer_id, stripe_subscription_id, updated_at)
             VALUES (?, ?, 'active', ?, ?, datetime('now'))
             ON CONFLICT(user_id) DO UPDATE SET
               plan = excluded.plan,
               status = 'active',
               stripe_customer_id = excluded.stripe_customer_id,
               stripe_subscription_id = excluded.stripe_subscription_id,
               updated_at = datetime('now')`,
            [userId, plan, session.customer ?? null, session.subscription ?? null],
          );
          await setUserPlan(userId, plan);
          // Phase 5: invalidate the admin billing dashboard memo so the
          // new active subscriber shows up on the next render without
          // waiting for the 60s memo TTL. Best-effort.
          try {
            invalidateAdminMetricsCache();
          } catch (err) {
            console.error('[stripe/webhook] metrics cache invalidation failed', err);
          }
        }
        break;
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as unknown as StripeSubscription;
        await applySubscription(subscription);
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as unknown as StripeSubscription;
        const userId = extractUserId(subscription.metadata);
        if (Number.isFinite(userId) && userId > 0) {
          await setUserPlan(userId, 'free');
          await ensureSubsTable();
          await db.queryRun(
            `UPDATE subscriptions
                SET status = 'canceled',
                    current_period_end = ?,
                    updated_at = datetime('now')
              WHERE user_id = ?`,
            [subscription.current_period_end ?? null, userId],
          );
        }
        break;
      }

      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed': {
        const invoice = event.data.object as unknown as StripeInvoice;
        const subscriptionId =
          typeof invoice.subscription === 'string'
            ? invoice.subscription
            : invoice.subscription?.id ?? null;

        if (subscriptionId) {
          // Refresh from Stripe to get the canonical current_period_end and metadata
          const sub = (await stripe.subscriptions.retrieve(subscriptionId)) as unknown as StripeSubscription;
          await applySubscription(sub);

          // Phase 5 dunning: track payment failures per user
          const userId = extractUserId(sub.metadata);
          if (Number.isFinite(userId) && userId > 0) {
            if (event.type === 'invoice.payment_failed') {
              await incrementPaymentFailed(userId);
              // M2: dunning notice email — send AFTER the counter increment
              // so the failure-count rendered in the copy reflects the
              // freshly-updated streak. fire-and-forget; never block the
              // webhook on SMTP. Payment failure emails escalate the user
              // toward updating their card via the Settings page.
              await trySendPaymentFailedEmail(userId);
              // Phase 2: emit payment_failed server-side. Previously this
              // was a no-op because the client PostHog SDK can't run in
              // Node — the lazy `void import('@/lib/observability').then`
              // pattern is replaced by a direct call to the server module.
              const sub = await getSubscription(userId);
              captureServer('payment_failed', {
                gateway: 'stripe',
                plan: sub?.plan,
                failure_count: sub?.payment_failed_count ?? 1,
                user_id: userId,
              });
            } else {
              await resetPaymentFailed(userId);
              // M2: payment receipt — fired on every successful invoice
              // (renewal + first payment). The locale here is fixed to
              // 'vi' because the production UI is vi-primary.
              await trySendPaymentReceiptEmail(userId, invoice);
              // Phase 3 Agent 2 — record a VAT invoice row for the
              // charge keyed by stripe_invoice_id. amount_vnd is the
              // VND equivalent of the USD amount_paid via a static
              // 25,000 VND/USD rate (Stripe prices are configured in
              // USD today; future i18n can plug in a live FX lookup).
              // Skip when we can't determine the plan / user cleanly.
              const subPlan = resolvePlanFromSubscription(sub);
              await tryRecordStripeInvoice(userId, subPlan, invoice);
            }
          }
        } else if (event.type === 'invoice.payment_succeeded') {
          // Critical #16: the previous code called extractUserId({ userId: undefined })
          // which always returned NaN, so the if-branch was dead. Resolve
          // the user via the invoice's customer (matches our local
          // subscriptions.stripe_customer_id).
          const plan = resolvePlanFromInvoice(invoice);
          const customerId =
            typeof invoice.customer === 'string'
              ? invoice.customer
              : invoice.customer?.id ?? null;
          const local = customerId
            ? await queryOne<{ user_id: number }>(
                'SELECT user_id FROM subscriptions WHERE stripe_customer_id = ?',
                [customerId],
              )
            : null;
          const userId = local?.user_id;
          if (plan && userId && Number.isFinite(userId) && userId > 0) {
            await setUserPlan(userId, plan);
            await resetPaymentFailed(userId);
            await trySendPaymentReceiptEmail(userId, invoice);
            // Phase 2: payment_completed funnel event for the conversion
            // dashboard. Amount is in the smallest currency unit
            // (cents/xu); the dashboard can normalize.
            captureServer('payment_completed', {
              gateway: 'stripe',
              plan,
              amount_minor: Number(invoice.amount_paid ?? 0),
              currency: (invoice.currency ?? 'usd').toUpperCase(),
              user_id: userId,
            });
            // Phase 3 Agent 2 — same as the subscription path above.
            await tryRecordStripeInvoice(userId, plan, invoice);
            // Phase 5: invalidate the admin billing dashboard memo so the
            // new invoice + active subscriber shows up on the next
            // render without waiting for the 60s memo TTL. Best-effort.
            try {
              invalidateAdminMetricsCache();
            } catch (err) {
              console.error('[stripe/webhook] metrics cache invalidation failed', err);
            }
          } else if (plan && customerId) {
            console.warn(
              '[stripe/webhook] invoice.payment_succeeded: no local user for customer',
              customerId,
            );
          }
        }
        break;
      }

      case 'charge.refunded': {
        // Stripe sends this when a refund settles. We don't have a
        // typed shape for charge events in the route's local types,
        // so a narrow inline cast keeps the surface tight.
        const charge = event.data.object as unknown as {
          id?: string | null;
          invoice?: string | null;
          amount_refunded?: number | null;
          currency?: string | null;
          metadata?: Record<string, unknown>;
          refunds?: {
            data?: Array<{ id?: string | null; amount?: number | null }>;
          };
        };
        const stripeInvoiceId =
          typeof charge.invoice === 'string'
            ? charge.invoice
            : (charge.invoice as { id?: string } | null)?.id ?? null;
        if (!stripeInvoiceId) {
          // No upstream invoice — nothing to flip locally. Don't crash.
          break;
        }
        await applyStripeRefundLocally(stripeInvoiceId, charge);
        break;
      }

      default:
        // Unhandled event types are acknowledged with 200 so Stripe does not retry.
        break;
    }
  } catch (err) {
    // Log and still respond 200 — we don't want Stripe to retry on transient DB errors.

    console.error('stripe webhook handler failed', event?.type, err);
  }

  await recordWebhookEvent('stripe', event.id, event.type);

  return NextResponse.json({ received: true });
}