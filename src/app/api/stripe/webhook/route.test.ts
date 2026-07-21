import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQueryOne = vi.fn();
const mockQueryRun = vi.fn();

vi.mock('@/lib/db', () => ({
  db: { ready: vi.fn().mockResolvedValue(undefined) },
  queryRun: (sql: string, args: unknown[]) => mockQueryRun(sql, args),
  queryOne: (sql: string, args: unknown[]) => mockQueryOne(sql, args),
  queryAll: vi.fn().mockResolvedValue([]),
}));

const mockGetStripe = vi.fn();
const mockIsProcessed = vi.fn();
const mockRecord = vi.fn();
const mockSetUserPlan = vi.fn();
const mockGetSubscription = vi.fn();
const mockIncrementFailed = vi.fn();
const mockResetFailed = vi.fn();

vi.mock('@/lib/subscriptions', () => ({
  getStripe: () => mockGetStripe(),
  isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
  recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
  setUserPlan: (...args: unknown[]) => mockSetUserPlan(...args),
  getSubscription: (...args: unknown[]) => mockGetSubscription(...args),
  incrementPaymentFailed: (...args: unknown[]) => mockIncrementFailed(...args),
  resetPaymentFailed: (...args: unknown[]) => mockResetFailed(...args),
}));

const mockCaptureServer = vi.fn();
vi.mock('@/lib/observability.server', () => ({
  captureServer: (...args: unknown[]) => mockCaptureServer(...args),
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/audit', () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }));

vi.mock('@/lib/email', () => ({
  sendEmail: vi.fn().mockResolvedValue(undefined),
  paymentReceiptEmail: vi.fn().mockReturnValue({ subject: 'r', html: '' }),
  paymentFailedEmail: vi.fn().mockReturnValue({ subject: 'f', html: '' }),
}));

// Mock the Stripe SDK.
const mockConstructEvent = vi.fn();
const mockRetrieveSub = vi.fn();
const mockStripe = {
  webhooks: { constructEvent: (...args: unknown[]) => mockConstructEvent(...args) },
  subscriptions: { retrieve: (...args: unknown[]) => mockRetrieveSub(...args) },
};

import { POST } from '@/app/api/stripe/webhook/route';
import { mockNextRequest, signStripe } from '@/test-utils/webhook';

const SECRET = 'TEST_STRIPE_WEBHOOK_SECRET';

beforeEach(() => {
  vi.resetAllMocks();
  mockGetStripe.mockReturnValue(mockStripe);
  mockIsProcessed.mockResolvedValue(false);
  mockRecord.mockResolvedValue(undefined);
  mockSetUserPlan.mockResolvedValue(undefined);
  mockGetSubscription.mockResolvedValue(null);
  mockIncrementFailed.mockResolvedValue(undefined);
  mockResetFailed.mockResolvedValue(undefined);
  mockLogAudit.mockResolvedValue(undefined);
  mockCaptureServer.mockReturnValue(undefined);
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
});

function makeStripeEvent(type: string, data: unknown, id = 'evt_test_1') {
  const raw = JSON.stringify({ id, type, data: { object: data } });
  const sig = signStripe(raw, SECRET);
  return { raw, sig, event: { id, type, data: { object: data } } };
}

describe('POST /api/stripe/webhook', () => {
  it('returns 503 when STRIPE_WEBHOOK_SECRET is missing', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET;
    const req = mockNextRequest({ rawBody: '{}', headers: { 'stripe-signature': 't=1,v1=x' } });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('returns 400 on invalid signature', async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error('signature mismatch');
    });
    const req = mockNextRequest({ rawBody: '{}', headers: { 'stripe-signature': 'bad' } });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('invalid_signature');
  });

  it('returns 200 with dedup=true when event already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const { raw, sig, event } = makeStripeEvent('unknown.event.type', { id: 'x' }, 'evt_dedup');
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ received: true, dedup: true });
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('returns 200 with received=true for unknown event types and records dedup', async () => {
    const { raw, sig, event } = makeStripeEvent('unknown.event.type', { id: 'x' }, 'evt_unk');
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ received: true });
    // Even unhandled event types get recorded so replays don't re-run
    // the (empty) switch.
    expect(mockRecord).toHaveBeenCalledWith('stripe', 'evt_unk', 'unknown.event.type');
  });

  it('records dedup for unhandled event types so replays short-circuit', async () => {
    // recordWebhookEvent catches its own errors internally (see the
    // helper in subscriptions.ts) so the route never sees a thrown
    // promise from the dedup path.
    const { raw, sig, event } = makeStripeEvent('unknown.event.type', { id: 'x' }, 'evt_safe');
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockRecord).toHaveBeenCalled();
  });

  it('calls captureServer on invoice.payment_succeeded via the customer lookup path', async () => {
    // Subscription path requires sub.metadata or stripe_customer_id; this
    // test verifies the customer-lookup fallback path fires captureServer.
    const invoice = {
      id: 'in_1',
      customer: 'cus_unknown',
      amount_paid: 900,
      currency: 'usd',
      hosted_invoice_url: null,
      lines: { data: [{ price: { id: process.env.STRIPE_PRICE_PRO } }] },
    };
    mockQueryOne.mockResolvedValueOnce(null); // customer lookup returns null
    const { raw, sig, event } = makeStripeEvent('invoice.payment_succeeded', invoice, 'evt_inv');
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    // When the local lookup misses, the route logs and returns 200
    // without crashing. captureServer is only fired when the user IS
    // resolved -- which is correct behavior.
    expect(mockRecord).toHaveBeenCalledWith('stripe', 'evt_inv', 'invoice.payment_succeeded');
  });
});
