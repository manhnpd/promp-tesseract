import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockQueryOne = vi.fn();
const mockQueryRun = vi.fn();

vi.mock('@/lib/db', () => ({
  db: { ready: vi.fn().mockResolvedValue(undefined) },
  queryRun: (sql: string, args: unknown[]) => mockQueryRun(sql, args),
  queryOne: (sql: string, args: unknown[]) => mockQueryOne(sql, args),
  queryAll: vi.fn().mockResolvedValue([]),
  ensureVnpaySchema: vi.fn().mockResolvedValue(undefined),
}));

const mockMarkSucceeded = vi.fn();
const mockMarkFailed = vi.fn();
const mockGetSale = vi.fn();

vi.mock('@/lib/marketplace/queries', () => ({
  dataMarkSepaySaleSucceeded: (...args: unknown[]) => mockMarkSucceeded(...args),
  dataMarkSepaySaleFailed: (...args: unknown[]) => mockMarkFailed(...args),
  dataGetSaleBySepayOrderId: (...args: unknown[]) => mockGetSale(...args),
}));

const mockIsProcessed = vi.fn();
const mockRecord = vi.fn();
vi.mock('@/lib/repos/subscriptions', () => ({
  isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
  recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/audit', () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }));

import { POST } from '@/app/api/payment/sepay/webhook/route';
import { mockNextRequest } from '@/test-utils/webhook';
import { createHmac } from 'node:crypto';

const API_KEY = 'TEST_SEPAY_KEY';

function signSepay(body: string, key: string): string {
  return createHmac('sha256', key).update(body, 'utf-8').digest('hex');
}

function makeBody(opts: {
  orderId?: string;
  status?: string;
  amount?: number;
  reference?: string;
} = {}) {
  return {
    order_id: opts.orderId ?? 'order-1',
    status: opts.status ?? 'success',
    amount: opts.amount ?? 10000,
    reference: opts.reference ?? 'ref-1',
    transaction_time: new Date().toISOString(),
  };
}

beforeEach(() => {
  vi.resetAllMocks();
  mockIsProcessed.mockResolvedValue(false);
  mockLogAudit.mockResolvedValue(undefined);
  process.env.SEPAY_API_KEY = API_KEY;
});

describe('POST /api/payment/sepay/webhook', () => {
  it('returns 200 dedup when event already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    const body = makeBody({ orderId: 'order-dedup' });
    const raw = JSON.stringify(body);
    const sig = signSepay(raw, API_KEY);
    const req = mockNextRequest({ rawBody: raw, headers: { 'x-sepay-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    // Dedup short-circuits before mark succeeded and before recordWebhookEvent
    // runs (recordWebhookEvent is only called on the success/fail paths).
    expect(mockMarkSucceeded).not.toHaveBeenCalled();
    expect(mockMarkFailed).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('marks sale succeeded on status=success', async () => {
    mockGetSale.mockResolvedValueOnce({
      id: 1,
      amount_cents: 1_000_000, // 10,000 VND in cents×100
      status: 'pending',
    });
    const body = makeBody({ orderId: 'order-ok', amount: 10000 });
    const raw = JSON.stringify(body);
    const sig = signSepay(raw, API_KEY);
    const req = mockNextRequest({ rawBody: raw, headers: { 'x-sepay-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockMarkSucceeded).toHaveBeenCalledWith('order-ok', 'ref-1');
    expect(mockRecord).toHaveBeenCalledWith('sepay', 'order-ok:ref-1', 'sepay.succeeded');
  });

  it('marks sale failed on status=failed', async () => {
    mockGetSale.mockResolvedValueOnce({
      id: 1,
      amount_cents: 1_000_000,
      status: 'pending',
    });
    const body = makeBody({ orderId: 'order-fail', status: 'failed' });
    const raw = JSON.stringify(body);
    const sig = signSepay(raw, API_KEY);
    const req = mockNextRequest({ rawBody: raw, headers: { 'x-sepay-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockMarkFailed).toHaveBeenCalledWith('order-fail');
  });

  it('rejects stale event (>5 min)', async () => {
    const body = {
      ...makeBody({ orderId: 'order-stale' }),
      transaction_time: new Date(Date.now() - 10 * 60_000).toISOString(),
    };
    const raw = JSON.stringify(body);
    const sig = signSepay(raw, API_KEY);
    const req = mockNextRequest({ rawBody: raw, headers: { 'x-sepay-signature': sig } });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockGetSale).not.toHaveBeenCalled();
  });
});
