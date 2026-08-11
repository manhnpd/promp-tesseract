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
  dataMarkMomoSaleSucceeded: (...args: unknown[]) => mockMarkSucceeded(...args),
  dataMarkMomoSaleFailed: (...args: unknown[]) => mockMarkFailed(...args),
  dataGetSaleByMomoOrderId: (...args: unknown[]) => mockGetSale(...args),
}));

const mockIsProcessed = vi.fn();
const mockRecord = vi.fn();
vi.mock('@/lib/repos/subscriptions', () => ({
  isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
  recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/audit', () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }));

import { POST } from '@/app/api/payment/momo/ipn/route';
import { mockNextRequest } from '@/test-utils/webhook';
import { signMomo } from '@/lib/payment/momo';

const SECRET = 'TEST_MOMO_SECRET';

function makeBody(opts: {
  orderId?: string;
  resultCode?: number;
  amount?: string;
  transId?: string;
  responseTime?: number;
} = {}) {
  const params: Record<string, string> = {
    partnerCode: 'MOMO',
    orderId: opts.orderId ?? 'order-1',
    requestId: 'req-1',
    amount: opts.amount ?? '10000',
    transId: opts.transId ?? 'trans-1',
    resultCode: String(opts.resultCode ?? 0),
    responseTime: String(opts.responseTime ?? Date.now()),
    extraData: '',
    message: 'Success',
  };
  return { ...params, signature: signMomo(params, SECRET) };
}

beforeEach(() => {
  vi.resetAllMocks();
  mockIsProcessed.mockResolvedValue(false);
  mockLogAudit.mockResolvedValue(undefined);
  process.env.MOMO_PARTNER_CODE = 'MOMO';
  process.env.MOMO_ACCESS_KEY = 'AK';
  process.env.MOMO_SECRET_KEY = SECRET;
});

describe('POST /api/payment/momo/ipn', () => {
  it('returns 204 dedup when event already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const body = makeBody();
    const req = mockNextRequest({ rawBody: JSON.stringify(body) });
    const res = await POST(req);
    // MoMo returns 204 for dedup (matches the success path).
    expect(res.status).toBe(204);
    expect(mockGetSale).not.toHaveBeenCalled();
  });

  it('marks sale succeeded on resultCode=0', async () => {
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    const body = makeBody({ orderId: 'order-2', resultCode: 0 });
    const req = mockNextRequest({ rawBody: JSON.stringify(body) });
    const res = await POST(req);
    expect(res.status).toBe(204);
    expect(mockMarkSucceeded).toHaveBeenCalledWith('order-2', 'trans-1');
    expect(mockRecord).toHaveBeenCalledWith('momo', 'order-2:trans-1', 'momo.succeeded');
  });

  it('marks sale failed on resultCode=1006 (declined)', async () => {
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    const body = makeBody({ orderId: 'order-3', resultCode: 1006 });
    const req = mockNextRequest({ rawBody: JSON.stringify(body) });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockMarkFailed).toHaveBeenCalledWith('order-3', 1006);
    expect(mockRecord).toHaveBeenCalledWith('momo', 'order-3:trans-1', 'momo.failed');
  });

  it('rejects stale event (>5 min)', async () => {
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    const oldTs = Date.now() - 10 * 60_000;
    const body = makeBody({ orderId: 'order-4', responseTime: oldTs });
    const req = mockNextRequest({ rawBody: JSON.stringify(body) });
    const res = await POST(req);
    // MoMo returns 200 for stale so they stop retrying
    expect(res.status).toBe(200);
    expect(mockMarkSucceeded).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });
});
