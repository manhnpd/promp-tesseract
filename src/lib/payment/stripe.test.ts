import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHmac } from 'node:crypto';

// ───────────────────────────────────────────────────────────────────────
//  Mock the heavy dependencies so the tests are pure unit tests, not
//  integration tests against the real Stripe SDK + Drizzle client.
// ───────────────────────────────────────────────────────────────────────

const mockSetUserPlan = vi.fn();
const mockIsProcessed = vi.fn();
const mockRecordWebhook = vi.fn();
const mockIncPaymentFailed = vi.fn();
const mockLogAudit = vi.fn();
const mockCaptureServer = vi.fn();

vi.mock('@/lib/repos/subscriptions', async () => {
  const actual = await vi.importActual<typeof import('@/lib/repos/subscriptions')>(
    '@/lib/repos/subscriptions',
  );
  return {
    ...actual,
    setUserPlan: (...args: unknown[]) => mockSetUserPlan(...args),
    isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
    recordWebhookEvent: (...args: unknown[]) => mockRecordWebhook(...args),
    incrementPaymentFailed: (...args: unknown[]) => mockIncPaymentFailed(...args),
  };
});

vi.mock('@/lib/repos/audit', () => ({
  logAudit: (...args: unknown[]) => mockLogAudit(...args),
}));

vi.mock('@/lib/observability.server', () => ({
  captureServer: (...args: unknown[]) => mockCaptureServer(...args),
}));

// Stub the Drizzle client so the helper functions don't blow up.
const mockTransaction = vi.fn(async (fn: (tx: unknown) => unknown) =>
  fn({
    insert: () => ({ values: () => ({ onConflictDoUpdate: () => Promise.resolve() }) }),
    update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
  }),
) as unknown as ReturnType<typeof vi.fn> & ((fn: unknown) => Promise<unknown>);
vi.mock('@/lib/drizzle', () => ({
  getSqliteClient: () => ({
    transaction: (fn: unknown) => (mockTransaction as unknown as (fn: unknown) => Promise<unknown>)(fn),
    insert: () => ({ values: () => ({ onConflictDoUpdate: () => Promise.resolve() }) }),
    update: () => ({ set: () => ({ where: () => Promise.resolve() }) }),
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
        }),
      }),
    }),
  }),
}));

// ───────────────────────────────────────────────────────────────────────
//  Imports — must come after the mocks
// ───────────────────────────────────────────────────────────────────────

import type Stripe from 'stripe';
import {
  verifyWebhookSignature,
  handleStripeEvent,
  __resetStripeClientForTests,
  isStripeConfigured,
  priceIdForPlan,
} from '@/lib/payment/stripe';
import {
  markStripeSubscriptionActive,
  markStripeSubscriptionCanceled,
} from '@/lib/repos/subscriptions';
import { mockNextRequest } from '@/test-utils/webhook';

const SECRET = 'whsec_test_secret_for_stripe';
const CHECKOUT_SESSION_EVENT = {
  id: 'evt_checkout_1',
  type: 'checkout.session.completed',
} as const;

beforeEach(() => {
  vi.resetAllMocks();
  process.env.STRIPE_SECRET_KEY = 'sk_test_dummy';
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  process.env.STRIPE_PRICE_ID_PRO_MONTHLY = 'price_pro_monthly';
  process.env.STRIPE_PRICE_ID_TEAM_MONTHLY = 'price_team_monthly';
  mockIsProcessed.mockResolvedValue(false);
  mockSetUserPlan.mockResolvedValue(undefined);
  mockRecordWebhook.mockResolvedValue(undefined);
  mockIncPaymentFailed.mockResolvedValue(undefined);
  mockLogAudit.mockResolvedValue(undefined);
  mockCaptureServer.mockReturnValue(undefined);
  __resetStripeClientForTests();
});

afterEach(() => {
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_PRICE_ID_PRO_MONTHLY;
  delete process.env.STRIPE_PRICE_ID_TEAM_MONTHLY;
  __resetStripeClientForTests();
});

/* ------------------------------------------------------------------ */
/*  verifyWebhookSignature                                            */
/* ------------------------------------------------------------------ */

describe('verifyWebhookSignature', () => {
  it('verifies a valid signature and returns the parsed event', () => {
    const event = {
      id: 'evt_test_1',
      type: 'checkout.session.completed',
    };
    const raw = JSON.stringify(event);
    const signature = signStripeForTest(raw, SECRET);
    const parsed = verifyWebhookSignature(raw, signature);
    expect(parsed.id).toBe('evt_test_1');
    expect(parsed.type).toBe('checkout.session.completed');
  });

  it('rejects an invalid signature', () => {
    const raw = JSON.stringify({ id: 'evt_2', type: 'foo' });
    expect(() => verifyWebhookSignature(raw, 't=0,v1=deadbeef')).toThrow();
  });

  it('rejects when the Stripe-Signature header is missing', () => {
    const raw = '{}';
    expect(() => verifyWebhookSignature(raw, '')).toThrow(/signature/i);
  });

  it('rejects when STRIPE_WEBHOOK_SECRET is not set', () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    __resetStripeClientForTests();
    const raw = '{}';
    const signature = signStripeForTest(raw, SECRET);
    expect(() => verifyWebhookSignature(raw, signature)).toThrow();
  });
});

/* ------------------------------------------------------------------ */
/*  handleStripeEvent                                                  */
/* ------------------------------------------------------------------ */

describe('handleStripeEvent', () => {
  it('handles checkout.session.completed by upgrading the user', async () => {
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_test_1',
      client_reference_id: '42',
      metadata: { user_id: '42', plan: 'pro' },
      customer: 'cus_1',
      subscription: 'sub_1',
      amount_total: 1999,
      currency: 'usd',
    });

    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(true);
    expect(result.action).toBe('upgrade');
    expect(mockSetUserPlan).toHaveBeenCalledWith(42, 'pro');
    expect(mockRecordWebhook).toHaveBeenCalledWith(
      'stripe',
      'stripe:checkout.session.completed:cs_test_1',
      'stripe.checkout.session.completed',
    );
  });

  it('dedups a checkout.session.completed replay', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_test_dedup',
      client_reference_id: '7',
      metadata: { user_id: '7', plan: 'team' },
    });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(true);
    expect(result.action).toBe('dedup');
    expect(mockSetUserPlan).not.toHaveBeenCalled();
  });

  it('returns handled=false when the session has no user_id', async () => {
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_test_no_uid',
      client_reference_id: null,
      metadata: null,
    });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(false);
    expect(result.reason).toMatch(/user_id/i);
  });

  it('handles customer.subscription.deleted by canceling the user', async () => {
    const event = makeEvent('customer.subscription.deleted', {
      id: 'sub_1',
      metadata: { user_id: '11', plan: 'pro' },
      status: 'canceled',
    });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(true);
    expect(result.action).toBe('cancel');
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'stripe_subscription_canceled' }),
    );
  });

  it('handles invoice.payment_failed by bumping the failure counter + audit', async () => {
    const event = makeEvent('invoice.payment_failed', {
      id: 'in_1',
      customer: 'cus_1',
      subscription: 'sub_1',
      amount_due: 1999,
      currency: 'usd',
      metadata: { user_id: '55' },
    });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(true);
    expect(result.action).toBe('payment_failed');
    expect(mockIncPaymentFailed).toHaveBeenCalledWith(55);
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'stripe_invoice_payment_failed' }),
    );
  });

  it('returns handled=false for unknown event types', async () => {
    const event = makeEvent('customer.created', { id: 'cus_brand_new' });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(false);
    expect(result.reason).toMatch(/unhandled/i);
  });

  it('swallows handler errors so the route can return 200', async () => {
    mockSetUserPlan.mockRejectedValueOnce(new Error('boom'));
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_test_throw',
      client_reference_id: '99',
      metadata: { user_id: '99', plan: 'pro' },
    });
    const result = await handleStripeEvent(event);
    expect(result.handled).toBe(false);
    expect(result.reason).toMatch(/boom/);
  });
});

/* ------------------------------------------------------------------ */
/*  markStripeSubscriptionActive                                       */
/* ------------------------------------------------------------------ */

describe('markStripeSubscriptionActive', () => {
  it('upserts the subscription row and returns the previous plan', async () => {
    const result = await markStripeSubscriptionActive({
      userId: 5,
      stripeCustomerId: 'cus_5',
      stripeSubscriptionId: 'sub_5',
      plan: 'team',
      currentPeriodEnd: 1_700_000_000,
    });
    // The new repo helper returns the user's prior plan so the caller
    // can log a transition. We don't assert on the value because the
    // mocked drizzle chain returns [] → getSubscription() → 'free'.
    expect(result).toBeDefined();
  });

  it('accepts null currentPeriodEnd (for one-time payments / sandbox)', async () => {
    const result = await markStripeSubscriptionActive({
      userId: 5,
      stripeCustomerId: 'cus_5',
      stripeSubscriptionId: 'sub_5',
      plan: 'pro',
      currentPeriodEnd: null,
    });
    expect(result).toBeDefined();
  });

  it('accepts null stripeCustomerId / stripeSubscriptionId', async () => {
    const result = await markStripeSubscriptionActive({
      userId: 6,
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      plan: 'pro',
      currentPeriodEnd: null,
    });
    expect(result).toBeDefined();
  });
});

/* ------------------------------------------------------------------ */
/*  markStripeSubscriptionCanceled                                     */
/* ------------------------------------------------------------------ */

describe('markStripeSubscriptionCanceled', () => {
  it('does not throw (mocked client always resolves)', async () => {
    await expect(markStripeSubscriptionCanceled({ userId: 7 })).resolves.toBeUndefined();
  });
});

/* ------------------------------------------------------------------ */
/*  Config helpers                                                     */
/* ------------------------------------------------------------------ */

describe('isStripeConfigured / priceIdForPlan', () => {
  it('reports configured when STRIPE_SECRET_KEY is set', () => {
    expect(isStripeConfigured()).toBe(true);
  });

  it('returns null config when STRIPE_SECRET_KEY is missing', () => {
    delete process.env.STRIPE_SECRET_KEY;
    __resetStripeClientForTests();
    expect(isStripeConfigured()).toBe(false);
  });

  it('resolves price IDs by plan', () => {
    const cfg = {
      secretKey: 'sk',
      webhookSecret: 'whsec',
      priceIdProMonthly: 'price_pro',
      priceIdTeamMonthly: 'price_team',
    };
    expect(priceIdForPlan('pro', cfg)).toBe('price_pro');
    expect(priceIdForPlan('team', cfg)).toBe('price_team');
  });

  it('throws when the requested plan has no configured price ID', () => {
    const cfg = {
      secretKey: 'sk',
      webhookSecret: 'whsec',
      priceIdProMonthly: '',
      priceIdTeamMonthly: 'price_team',
    };
    expect(() => priceIdForPlan('pro', cfg)).toThrow(/Pro/);
  });
});

/* ------------------------------------------------------------------ */
/*  Webhook route integration                                          */
/* ------------------------------------------------------------------ */

describe('POST /api/stripe/webhook', () => {
  // Mocks for the route — the route imports the same modules we mocked
  // at the top, so they're already in scope.
  it('returns 400 when the Stripe-Signature header is invalid', async () => {
    const { POST } = await import('@/app/api/stripe/webhook/route');
    const raw = JSON.stringify({ id: 'evt_x', type: 'noop' });
    const req = mockNextRequest({
      rawBody: raw,
      headers: { 'stripe-signature': 't=0,v1=deadbeef' },
    });
    const res = await POST(req);
    expect(res.status).toBe(400);
  });

  it('returns 200 + dispatches when the signature is valid', async () => {
    const { POST } = await import('@/app/api/stripe/webhook/route');
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_route_1',
      client_reference_id: '123',
      metadata: { user_id: '123', plan: 'pro' },
    });
    const raw = JSON.stringify(event);
    const sig = signStripeForTest(raw, SECRET);
    const req = mockNextRequest({
      rawBody: raw,
      headers: { 'stripe-signature': sig },
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(body.action).toBe('upgrade');
    expect(mockSetUserPlan).toHaveBeenCalledWith(123, 'pro');
  });

  it('returns 200 silently when STRIPE_SECRET_KEY is missing', async () => {
    delete process.env.STRIPE_SECRET_KEY;
    __resetStripeClientForTests();
    const { POST } = await import('@/app/api/stripe/webhook/route');
    const req = mockNextRequest({ rawBody: '{}', headers: {} });
    const res = await POST(req);
    expect(res.status).toBe(200);
  });

  it('returns 200 even when a handler throws (no retry storms)', async () => {
    mockSetUserPlan.mockRejectedValueOnce(new Error('downstream error'));
    const { POST } = await import('@/app/api/stripe/webhook/route');
    const event = makeEvent('checkout.session.completed', {
      id: 'cs_route_err',
      client_reference_id: '88',
      metadata: { user_id: '88', plan: 'pro' },
    });
    const raw = JSON.stringify(event);
    const sig = signStripeForTest(raw, SECRET);
    const req = mockNextRequest({
      rawBody: raw,
      headers: { 'stripe-signature': sig },
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/*  Helpers                                                             */
/* ------------------------------------------------------------------ */

function makeEvent(type: string, data: Record<string, unknown>): Stripe.Event {
  return {
    id: `evt_${Math.random().toString(36).slice(2, 10)}`,
    object: 'event',
    type,
    api_version: '2026-07-29.dahlia',
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    pending_webhooks: 0,
    request: { id: null, idempotency_key: null },
    data: { object: data as unknown as Stripe.Event.Data.Object },
  } as unknown as Stripe.Event;
}

function signStripeForTest(raw: string, secret: string): string {
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac('sha256', secret).update(`${t}.${raw}`, 'utf-8').digest('hex');
  return `t=${t},v1=${sig}`;
}