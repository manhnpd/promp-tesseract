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
vi.mock('@/lib/subscriptions', () => ({
  getStripe: () => mockGetStripe(),
  isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
  recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
}));

const mockMarkSucceeded = vi.fn();
const mockMarkDisputed = vi.fn();
const mockClearDispute = vi.fn();
const mockMarkRefunded = vi.fn();

vi.mock('@/lib/marketplace/queries', () => ({
  dataMarkSaleSucceeded: (...args: unknown[]) => mockMarkSucceeded(...args),
  dataMarkSaleDisputed: (...args: unknown[]) => mockMarkDisputed(...args),
  dataClearSaleDisputed: (...args: unknown[]) => mockClearDispute(...args),
  dataMarkSaleRefunded: (...args: unknown[]) => mockMarkRefunded(...args),
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/audit', () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }));

// Mock the Stripe SDK so constructEvent accepts our signed payloads.
const mockConstructEvent = vi.fn();
const mockRetrieve = vi.fn();
const mockStripe = {
  webhooks: { constructEvent: (...args: unknown[]) => mockConstructEvent(...args) },
  charges: { retrieve: (...args: unknown[]) => mockRetrieve(...args) },
};

import { POST } from '@/app/api/marketplace/webhook/route';
import { mockNextRequest, signStripe } from '@/test-utils/webhook';

const SECRET = 'TEST_WEBHOOK_SECRET';

beforeEach(() => {
  vi.resetAllMocks();
  mockGetStripe.mockReturnValue(mockStripe);
  mockIsProcessed.mockResolvedValue(false);
  mockRecord.mockResolvedValue(undefined);
  mockLogAudit.mockResolvedValue(undefined);
  process.env.STRIPE_WEBHOOK_SECRET_MARKETPLACE = SECRET;
});

function makeStripeEvent(type: string, data: unknown, id = 'evt_test_1') {
  const raw = JSON.stringify({ id, type, data: { object: data } });
  const sig = signStripe(raw, SECRET);
  return { raw, sig, event: { id, type, data: { object: data } } };
}

describe('POST /api/marketplace/webhook', () => {
  it('returns 400 on missing signature', async () => {
    const req = mockNextRequest({ rawBody: '{}' });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('no_signature');
  });

  it('returns 400 on invalid signature', async () => {
    mockConstructEvent.mockImplementation(() => {
      throw new Error('signature mismatch');
    });
    const raw = JSON.stringify({ id: 'evt_x', type: 'x', data: {} });
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': 'bad' } });
    const res = await POST(req);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('invalid_signature');
  });

  it('returns 503 when STRIPE_WEBHOOK_SECRET_MARKETPLACE missing', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET_MARKETPLACE;
    const req = mockNextRequest({ rawBody: '{}', headers: { 'stripe-signature': 't=1,v1=x' } });
    const res = await POST(req);
    expect(res.status).toBe(503);
  });

  it('returns 200 with dedup=true when event already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const { raw, sig, event } = makeStripeEvent('payment_intent.succeeded', { id: 'pi_1' });
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ received: true, dedup: true });
  });

  it('marks sale succeeded on payment_intent.succeeded and records event', async () => {
    mockIsProcessed.mockResolvedValueOnce(false);
    mockMarkSucceeded.mockResolvedValueOnce({ id: 42, listing_id: 1, buyer_id: 2, seller_id: 3 });
    const { raw, sig, event } = makeStripeEvent(
      'payment_intent.succeeded',
      { id: 'pi_2' },
      'evt_pi_2',
    );
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockMarkSucceeded).toHaveBeenCalledWith('pi_2');
    expect(mockRecord).toHaveBeenCalledWith('mp_stripe', 'evt_pi_2', 'payment_intent.succeeded');
  });

  it('returns 500 when handler errors (so Stripe retries)', async () => {
    mockIsProcessed.mockResolvedValueOnce(false);
    mockMarkSucceeded.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    const { raw, sig, event } = makeStripeEvent(
      'payment_intent.succeeded',
      { id: 'pi_3' },
      'evt_pi_3',
    );
    mockConstructEvent.mockReturnValueOnce(event);
    const req = mockNextRequest({ rawBody: raw, headers: { 'stripe-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(500);
    // Dedup insert happens AFTER the handler, so a 500 means the event
    // is NOT recorded and Stripe can safely retry.
    expect(mockRecord).not.toHaveBeenCalled();
  });
});
