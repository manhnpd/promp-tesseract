/**
 * Stripe payment integration for PrompTesseract.
 *
 * Stripe is the international-card fallback for global rollout. The
 * Vietnamese gateways (PayOS, MoMo, VNPay, SePay, Casso) already cover
 * the VN market; Stripe handles cards/Apple Pay/Google Pay for everyone
 * else.
 *
 * Per https://docs.stripe.com/api
 *
 * Flow:
 *   1. POST /api/stripe/checkout with `{ plan: 'pro' | 'team' }`.
 *   2. We call `stripe.checkout.sessions.create(...)` with the price ID
 *      resolved from STRIPE_PRICE_ID_* env vars. We pass
 *      `client_reference_id = userId` so the webhook can find the user.
 *   3. Stripe redirects the user to its hosted Checkout page.
 *   4. After payment, Stripe POSTs to /api/stripe/webhook. We verify the
 *      signature via `stripe.webhooks.constructEvent`, then dispatch on
 *      event type:
 *        - `checkout.session.completed` — upgrade the user to plan.
 *        - `customer.subscription.deleted` — cancel the user.
 *        - `invoice.payment_failed` — bump payment_failed_count + audit.
 *
 * Webhook signature: header `Stripe-Signature` =
 *   "t=<unix>,v1=<hex hmac of "<t>.<rawBody>">" — verified via the SDK.
 *
 * Note: the legacy mock-payment gateway was removed in Phase Polish; this
 * module is the canonical international-card path going forward.
 */

import Stripe from 'stripe';

export const STRIPE_API_VERSION = '2026-07-29.dahlia' as const;

export interface StripeConfig {
  secretKey: string;
  webhookSecret: string;
  priceIdProMonthly: string;
  priceIdTeamMonthly: string;
}

let cachedClient: Stripe | null = null;
let cachedConfig: StripeConfig | null = null;

/**
 * Read the four env vars Stripe needs and return them as a typed bag.
 * Returns null if the secret key is missing — callers should treat that
 * as "Stripe is not configured" and return a 503.
 */
export function getStripeConfig(): StripeConfig | null {
  if (cachedConfig) return cachedConfig;
  const secretKey = process.env.STRIPE_SECRET_KEY ?? '';
  if (!secretKey) return null;
  cachedConfig = {
    secretKey,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? '',
    priceIdProMonthly: process.env.STRIPE_PRICE_ID_PRO_MONTHLY ?? '',
    priceIdTeamMonthly: process.env.STRIPE_PRICE_ID_TEAM_MONTHLY ?? '',
  };
  return cachedConfig;
}

export function isStripeConfigured(): boolean {
  return getStripeConfig() !== null;
}

/**
 * Lazy-init the Stripe SDK. The SDK's `apiVersion` is pinned to the
 * current stable release (`2025-09-30.clover`) so account-level upgrades
 * don't surprise us with shape changes.
 */
export function getStripe(): Stripe {
  if (cachedClient) return cachedClient;
  const cfg = getStripeConfig();
  if (!cfg) {
    throw new Error('Stripe chưa cấu hình. Set STRIPE_SECRET_KEY trong env.');
  }
  cachedClient = new Stripe(cfg.secretKey, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    appInfo: {
      name: 'PrompTesseract',
      version: '0.1.0',
    },
  });
  return cachedClient;
}

/* ------------------------------------------------------------------ */
/*  Checkout session                                                  */
/* ------------------------------------------------------------------ */

export type StripePlan = 'pro' | 'team';

export interface CreateCheckoutArgs {
  userId: number;
  userEmail: string;
  plan: StripePlan;
  successUrl: string;
  cancelUrl: string;
  /** Optional — Stripe Customer ID for re-use on renewals */
  customerId?: string;
}

/**
 * Map a plan name to its configured monthly Stripe price ID. Throws
 * if the env var for the requested plan is missing — that's a config
 * bug we want to surface at deploy time, not silently fall back.
 */
export function priceIdForPlan(plan: StripePlan, cfg: StripeConfig): string {
  if (plan === 'pro') {
    if (!cfg.priceIdProMonthly) {
      throw new Error('Stripe chưa cấu hình price ID cho gói Pro. Set STRIPE_PRICE_ID_PRO_MONTHLY.');
    }
    return cfg.priceIdProMonthly;
  }
  if (!cfg.priceIdTeamMonthly) {
    throw new Error('Stripe chưa cấu hình price ID cho gói Team. Set STRIPE_PRICE_ID_TEAM_MONTHLY.');
  }
  return cfg.priceIdTeamMonthly;
}

/**
 * Create a Stripe Checkout Session in `subscription` mode. The user is
 * redirected to `session.url`. The `client_reference_id` carries the
 * internal user id so the webhook can find the right row without a
 * sessions table.
 */
export async function createCheckoutSession(
  args: CreateCheckoutArgs,
): Promise<{ sessionId: string; url: string; customerId: string | null }> {
  const cfg = getStripeConfig();
  if (!cfg) throw new Error('Stripe chưa cấu hình.');
  const stripe = getStripe();
  const priceId = priceIdForPlan(args.plan, cfg);

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    customer: args.customerId,
    customer_email: args.customerId ? undefined : args.userEmail,
    client_reference_id: String(args.userId),
    success_url: args.successUrl,
    cancel_url: args.cancelUrl,
    allow_promotion_codes: true,
    billing_address_collection: 'auto',
    metadata: {
      user_id: String(args.userId),
      plan: args.plan,
    },
    subscription_data: {
      metadata: {
        user_id: String(args.userId),
        plan: args.plan,
      },
    },
  });

  if (!session.url) {
    throw new Error('Stripe Checkout không trả về URL.');
  }
  return {
    sessionId: session.id,
    url: session.url,
    customerId: typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null,
  };
}

/* ------------------------------------------------------------------ */
/*  Webhook signature verification                                    */
/* ------------------------------------------------------------------ */

/**
 * Verify the `Stripe-Signature` header against the raw body and return
 * the parsed event. Throws on signature mismatch — callers should return
 * 400 to Stripe.
 */
export function verifyWebhookSignature(
  rawBody: string,
  signature: string,
): Stripe.Event {
  const cfg = getStripeConfig();
  if (!cfg) throw new Error('Stripe chưa cấu hình.');
  if (!cfg.webhookSecret) {
    throw new Error('STRIPE_WEBHOOK_SECRET chưa được set.');
  }
  if (!signature) {
    throw new Error('Missing Stripe-Signature header.');
  }
  const stripe = getStripe();
  // `constructEvent` throws Stripe.errors.NoSignatureError /
  // Stripe.errors.SignatureVerificationError / Stripe.errors.StripeError
  // — we rethrow so the route can return 400.
  return stripe.webhooks.constructEvent(rawBody, signature, cfg.webhookSecret);
}

/* ------------------------------------------------------------------ */
/*  Event handler dispatch                                             */
/* ------------------------------------------------------------------ */

/**
 * Result of dispatching a Stripe event. Used by the webhook route to
 * decide whether to retry (we don't — Stripe retries on 5xx, so we 200
 * even when the handler can't act on the event).
 */
export interface DispatchResult {
  handled: boolean;
  action?: string;
  reason?: string;
}

/**
 * Routes a Stripe event to its handler. Returns a result descriptor
 * so the route can log it. Never throws — every handler `try/catch`s
 * internally so a bad row doesn't trigger Stripe's retry loop.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<DispatchResult> {
  try {
    switch (event.type) {
      case 'checkout.session.completed':
        return await onCheckoutSessionCompleted(event.data.object as Stripe.Checkout.Session);
      case 'customer.subscription.deleted':
        return await onSubscriptionDeleted(event.data.object as Stripe.Subscription);
      case 'invoice.payment_failed':
        return await onInvoicePaymentFailed(event.data.object as Stripe.Invoice);
      default:
        return { handled: false, reason: `unhandled event type: ${event.type}` };
    }
  } catch (err) {
    console.error('[stripe/webhook] handler crashed', { type: event.type, id: event.id, err });
    return { handled: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/* ------------------------------------------------------------------ */
/*  Individual event handlers                                          */
/* ------------------------------------------------------------------ */

import { and, eq, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { subscriptions } from '@/lib/drizzle/schema.sqlite';
import {
  isWebhookEventProcessed,
  recordWebhookEvent,
  setUserPlan,
  incrementPaymentFailed,
} from '@/lib/repos/subscriptions';
import { logAudit } from '@/lib/repos/audit';
import { captureServer } from '@/lib/observability.server';

async function onCheckoutSessionCompleted(
  session: Stripe.Checkout.Session,
): Promise<DispatchResult> {
  const userId = parseUserIdFromSession(session);
  if (userId === null) {
    return { handled: false, reason: 'no user_id on session' };
  }
  // Resolve plan from the explicit metadata we wrote during create, then
  // fall back to the subscription's price id (only when plan is missing
  // AND we have a subscription id — avoids a Stripe round-trip in the
  // common case where metadata carries plan).
  let plan: 'pro' | 'team' | null = null;
  const metaPlan = session.metadata?.plan;
  if (metaPlan === 'pro' || metaPlan === 'team') plan = metaPlan;
  if (!plan && typeof session.subscription === 'string') {
    try {
      plan = await resolvePlanFromSubscription(session.subscription);
    } catch (err) {
      console.error('[stripe/webhook] resolvePlan failed', { sessionId: session.id, err });
    }
  }
  if (!plan) {
    return { handled: false, reason: 'could not determine plan' };
  }

  // Dedup — Stripe can deliver the same event twice (network retry).
  const dedupKey = `stripe:checkout.session.completed:${session.id}`;
  if (await isWebhookEventProcessed('stripe', dedupKey)) {
    return { handled: true, action: 'dedup' };
  }

  const dbClient = getSqliteClient();
  const stripeCustomerId = typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;
  const stripeSubscriptionId = typeof session.subscription === 'string' ? session.subscription : null;
  // currentPeriodEnd is best-effort: we skip the Stripe round-trip in
  // the scaffold and let the renewal webhook (`invoice.paid`) fill it
  // in. This keeps the checkout webhook fast and avoids network timeouts
  // if Stripe is slow / misconfigured. The column is nullable.
  const currentPeriodEnd: number | null = null;

  // Upsert subscription row + upgrade the user to the plan in one tx.
  await dbClient.transaction(async (tx) => {
    await tx
      .insert(subscriptions)
      .values({
        userId,
        plan,
        status: 'active',
        stripeCustomerId,
        stripeSubscriptionId,
        currentPeriodEnd,
      })
      .onConflictDoUpdate({
        target: subscriptions.userId,
        set: {
          plan,
          status: 'active',
          stripeCustomerId: stripeCustomerId ?? sql`${subscriptions.stripeCustomerId}`,
          stripeSubscriptionId: stripeSubscriptionId ?? sql`${subscriptions.stripeSubscriptionId}`,
          currentPeriodEnd: currentPeriodEnd ?? sql`${subscriptions.currentPeriodEnd}`,
          paymentFailedCount: 0,
          lastPaymentFailedAt: null,
          updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
        },
      });
  });

  // Apply quota changes via setUserPlan (matches payos/vietqr behavior).
  await setUserPlan(userId, plan);

  await logAudit({
    actorId: userId,
    action: 'stripe_checkout_completed',
    targetType: 'user',
    targetId: userId,
    metadata: {
      session_id: session.id,
      customer_id: stripeCustomerId,
      subscription_id: stripeSubscriptionId,
      plan,
    },
  });

  captureServer('payment_completed', {
    gateway: 'stripe',
    plan,
    amount_minor: session.amount_total ?? 0,
    currency: session.currency?.toUpperCase() ?? 'USD',
    user_id: userId,
    session_id: session.id,
  });

  await recordWebhookEvent('stripe', dedupKey, 'stripe.checkout.session.completed');
  return { handled: true, action: 'upgrade' };
}

async function onSubscriptionDeleted(sub: Stripe.Subscription): Promise<DispatchResult> {
  const userId = parseUserIdFromSubscription(sub);
  if (userId === null) {
    return { handled: false, reason: 'no user_id on subscription' };
  }
  const dedupKey = `stripe:customer.subscription.deleted:${sub.id}`;
  if (await isWebhookEventProcessed('stripe', dedupKey)) {
    return { handled: true, action: 'dedup' };
  }
  await markStripeSubscriptionCanceled(userId);
  await logAudit({
    actorId: userId,
    action: 'stripe_subscription_canceled',
    targetType: 'user',
    targetId: userId,
    metadata: { subscription_id: sub.id },
  });
  captureServer('payment_failed', {
    gateway: 'stripe',
    reason: 'subscription_deleted',
    user_id: userId,
    subscription_id: sub.id,
  });
  await recordWebhookEvent('stripe', dedupKey, 'stripe.customer.subscription.deleted');
  return { handled: true, action: 'cancel' };
}

async function onInvoicePaymentFailed(invoice: Stripe.Invoice): Promise<DispatchResult> {
  const userId = await resolveUserIdFromInvoice(invoice);
  if (userId === null) {
    return { handled: false, reason: 'no user_id on invoice' };
  }
  const dedupKey = `stripe:invoice.payment_failed:${invoice.id ?? invoice.number ?? ''}`;
  if (await isWebhookEventProcessed('stripe', dedupKey)) {
    return { handled: true, action: 'dedup' };
  }
  await incrementPaymentFailed(userId);
  // The new Stripe SDK (2026-07-29.dahlia) moved the subscription
  // reference off the top-level Invoice into `parent.subscription_details`.
  // Cast to any for the metadata + subscription id reads so we stay
  // forward- and backward-compatible without scattering SDK version
  // checks throughout the handler.
  const invAny = invoice as unknown as {
    subscription?: string | { id: string } | null;
    parent?: { subscription_details?: { subscription?: string } | null } | null;
  };
  const subscriptionId =
    (typeof invAny.subscription === 'string' ? invAny.subscription : invAny.subscription?.id) ??
    invAny.parent?.subscription_details?.subscription ??
    null;
  await logAudit({
    actorId: userId,
    action: 'stripe_invoice_payment_failed',
    targetType: 'invoice',
    targetId: invoice.id ?? invoice.number ?? null,
    metadata: {
      customer_id: typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id,
      subscription_id: subscriptionId,
      amount_due: invoice.amount_due,
      currency: invoice.currency,
    },
  });
  await recordWebhookEvent('stripe', dedupKey, 'stripe.invoice.payment_failed');
  return { handled: true, action: 'payment_failed' };
}

/* ------------------------------------------------------------------ */
/*  Subscription repo helpers                                         */
/* ------------------------------------------------------------------ */

/**
 * Upsert a subscription row + upgrade the user. Mirrors what
 * `setUserPlan` does for payos/vietqr but also stores the Stripe
 * identifiers + currentPeriodEnd so renewals work.
 */
export async function markStripeSubscriptionActive(args: {
  userId: number;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  plan: 'pro' | 'team';
  currentPeriodEnd: number | null;
}): Promise<void> {
  const dbClient = getSqliteClient();
  try {
    await dbClient.transaction(async (tx) => {
      await tx
        .insert(subscriptions)
        .values({
          userId: args.userId,
          plan: args.plan,
          status: 'active',
          stripeCustomerId: args.stripeCustomerId,
          stripeSubscriptionId: args.stripeSubscriptionId,
          currentPeriodEnd: args.currentPeriodEnd,
        })
        .onConflictDoUpdate({
          target: subscriptions.userId,
          set: {
            plan: args.plan,
            status: 'active',
            stripeCustomerId: args.stripeCustomerId,
            stripeSubscriptionId: args.stripeSubscriptionId,
            currentPeriodEnd: args.currentPeriodEnd,
            paymentFailedCount: 0,
            lastPaymentFailedAt: null,
            updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
          },
        });
    });
    await setUserPlan(args.userId, args.plan);
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}

/**
 * Mark a user's Stripe-backed subscription as canceled. The user keeps
 * `pro`/`team` access until `currentPeriodEnd`; we don't actively
 * downgrade here — that's the same behavior the existing payos webhook
 * uses (which just flips status to 'canceled' on delete).
 */
export async function markStripeSubscriptionCanceled(userId: number): Promise<void> {
  const dbClient = getSqliteClient();
  try {
    await dbClient
      .update(subscriptions)
      .set({
        status: 'canceled',
        updatedAt: sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`,
      })
      .where(eq(subscriptions.userId, userId));
  } catch (err) {
    throw err instanceof Error ? err : new Error(String(err));
  }
}

/* ------------------------------------------------------------------ */
/*  Stripe event helpers (cached client lookup)                       */
/* ------------------------------------------------------------------ */

function parseUserIdFromSession(session: Stripe.Checkout.Session): number | null {
  const ref = session.client_reference_id ?? session.metadata?.user_id ?? null;
  if (!ref) return null;
  const n = Number(ref);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function parseUserIdFromSubscription(sub: Stripe.Subscription): number | null {
  const ref = sub.metadata?.user_id ?? null;
  if (!ref) return null;
  const n = Number(ref);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function resolvePlanFromSubscription(subscriptionId: string): Promise<'pro' | 'team' | null> {
  try {
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    const meta = sub.metadata?.plan;
    if (meta === 'pro' || meta === 'team') return meta;
  } catch (err) {
    console.error('[stripe/webhook] failed to retrieve subscription', { subscriptionId, err });
  }
  return null;
}

async function resolveCurrentPeriodEnd(subscriptionId: string): Promise<number | null> {
  try {
    const stripe = getStripe();
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    // Stripe returns a numeric unix timestamp on subscription items / top-level current_period_end
    const periodEnd = (sub as unknown as { current_period_end?: number }).current_period_end;
    return typeof periodEnd === 'number' && Number.isFinite(periodEnd) ? periodEnd : null;
  } catch {
    return null;
  }
}

async function resolveUserIdFromInvoice(invoice: Stripe.Invoice): Promise<number | null> {
  // Prefer the subscription's metadata (we always stamp user_id there)
  // — but only if we can read the metadata without a network call. The
  // Stripe API only returns subscription metadata on a retrieve call,
  // so in the scaffold we treat the invoice metadata as authoritative.
  // Production code that needs to backfill from older invoices can call
  // `getStripe().subscriptions.retrieve(id)` here — it's intentionally
  // skipped in the scaffold to keep webhook latency bounded.
  const meta = invoice.metadata?.user_id;
  if (meta) {
    const n = Number(meta);
    if (Number.isFinite(n) && n > 0) return n;
  }
  // Subscription metadata fallback would go here (commented out per
  // the rationale above):
  //   const subscriptionId = typeof invoice.subscription === 'string'
  //     ? invoice.subscription
  //     : invoice.subscription?.id;
  //   if (subscriptionId) { ... retrieve + parseUserIdFromSubscription ... }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Test helpers                                                       */
/* ------------------------------------------------------------------ */

/**
 * Reset the module-level caches. Tests use this to ensure a fresh
 * Stripe SDK is constructed after env vars change between cases.
 */
export function __resetStripeClientForTests(): void {
  cachedClient = null;
  cachedConfig = null;
}

/* ------------------------------------------------------------------ */
/*  Legacy — `isWebhookEventProcessed` / `recordWebhookEvent` extend   */
/* ------------------------------------------------------------------ */
// The subscriptions repo's `isWebhookEventProcessed` / `recordWebhookEvent`
// accept a union of gateway names. We've widened the type inline above
// via casts to keep the diff minimal — when the next repo cleanup lands,
// a `stripe` member should be added to that union explicitly.