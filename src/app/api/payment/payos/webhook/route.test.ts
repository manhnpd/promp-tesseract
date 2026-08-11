import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';

// Mock the DB layer so the dedup INSERT/SELECT + vietqr_payments read work
// without hitting SQLite. We also capture every call for assertion.
const mockQueryOne = vi.fn();
const mockQueryRun = vi.fn();
const mockReady = vi.fn().mockResolvedValue(undefined);

vi.mock('@/lib/db', () => ({
  db: {
    ready: () => mockReady(),
    queryRun: (sql: string, args: unknown[]) => mockQueryRun(sql, args),
    queryOne: (sql: string, args: unknown[]) => mockQueryOne(sql, args),
    queryAll: vi.fn().mockResolvedValue([]),
  },
  queryRun: (sql: string, args: unknown[]) => mockQueryRun(sql, args),
  queryOne: (sql: string, args: unknown[]) => mockQueryOne(sql, args),
  queryAll: vi.fn().mockResolvedValue([]),
}));

const mockSetUserPlan = vi.fn();
const mockIsProcessed = vi.fn();
const mockRecord = vi.fn();

vi.mock('@/lib/repos/subscriptions', async () => {
  const actual = await vi.importActual<typeof import('@/lib/repos/subscriptions')>(
    '@/lib/repos/subscriptions',
  );
  return {
    ...actual,
    setUserPlan: (...args: unknown[]) => mockSetUserPlan(...args),
    isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
    recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
  };
});

const mockCaptureServer = vi.fn();
vi.mock('@/lib/observability.server', () => ({
  captureServer: (...args: unknown[]) => mockCaptureServer(...args),
}));

// Must come after the mocks.
import { POST } from '@/app/api/payment/payos/webhook/route';
import { mockNextRequest, makePayOSPayload } from '@/test-utils/webhook';

const CHECKSUM = 'TEST_PAYOS_KEY';
const NOW_ISO = new Date().toISOString();
const OLD_ISO = new Date(Date.now() - 10 * 60_000).toISOString(); // 10 min ago

beforeEach(() => {
  vi.resetAllMocks();
  mockIsProcessed.mockResolvedValue(false);
  mockReady.mockResolvedValue(undefined);
  mockQueryRun.mockResolvedValue({ changes: 1 });
  mockSetUserPlan.mockResolvedValue(undefined);
  mockRecord.mockResolvedValue(undefined);
  mockCaptureServer.mockReturnValue(undefined);
  process.env.PAYOS_CLIENT_ID = 'cid';
  process.env.PAYOS_API_KEY = 'ak';
  process.env.PAYOS_CHECKSUM_KEY = CHECKSUM;
});

describe('POST /api/payment/payos/webhook', () => {
  it('returns 200 dedup=true when event_id already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const payload = makePayOSPayload(
      { orderCode: 1, amount: 225000, transactionDateTime: NOW_ISO },
      CHECKSUM,
    );
    const req = mockNextRequest({ json: payload });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ received: true, dedup: true });
    expect(mockSetUserPlan).not.toHaveBeenCalled();
  });

  it('returns 200 on stale event (>5 min) without processing', async () => {
    const payload = makePayOSPayload(
      { orderCode: 1, amount: 225000, transactionDateTime: OLD_ISO },
      CHECKSUM,
    );
    const req = mockNextRequest({ json: payload });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockSetUserPlan).not.toHaveBeenCalled();
    expect(mockRecord).not.toHaveBeenCalled();
  });

  it('returns 200 silently when no matching vietqr row exists', async () => {
    mockQueryOne.mockResolvedValueOnce(null); // processed_events check returns null
    mockQueryOne.mockResolvedValueOnce(null); // vietqr_payments returns null
    const payload = makePayOSPayload(
      { orderCode: 99, amount: 225000, transactionDateTime: NOW_ISO },
      CHECKSUM,
    );
    const req = mockNextRequest({ json: payload });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockSetUserPlan).not.toHaveBeenCalled();
  });

  it('upgrades user + emits payment_completed on success', async () => {
    // Dedup is mocked via mockIsProcessed (returns false). Only the
    // vietqr_payments lookup hits mockQueryOne.
    mockQueryOne.mockResolvedValueOnce({ user_id: 42, plan: 'pro' });
    const payload = makePayOSPayload(
      {
        orderCode: 1234,
        amount: 225000,
        transactionDateTime: NOW_ISO,
        reference: 'TF',
        paymentLinkId: 'pl',
      },
      CHECKSUM,
    );
    const req = mockNextRequest({ json: payload });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockSetUserPlan).toHaveBeenCalledWith(42, 'pro');

    // Verify dedup key is sha256 of JSON.stringify(data) + signature
    const expectedHash = createHash('sha256')
      .update(JSON.stringify(payload.data) + payload.signature)
      .digest('hex');
    expect(mockRecord).toHaveBeenCalledWith('payos', expectedHash, 'payos.succeeded');

    expect(mockCaptureServer).toHaveBeenCalledWith(
      'payment_completed',
      expect.objectContaining({
        gateway: 'payos',
        plan: 'pro',
        amount_minor: 225000,
        currency: 'VND',
        user_id: 42,
        order_code: '1234',
      }),
    );
  });

  it('emits payment_failed for non-00 codes', async () => {
    mockQueryOne.mockResolvedValueOnce({ user_id: 7, plan: 'team' });
    const payload = {
      code: '24', // cancelled
      desc: 'cancelled',
      data: { orderCode: 5678, amount: 725000, transactionDateTime: NOW_ISO },
      signature: '',
    };
    payload.signature = (await import('@/test-utils/webhook')).signPayOS(
      (await import('@/test-utils/webhook')).encodeForPayOS(payload.data),
      CHECKSUM,
    );
    const req = mockNextRequest({ json: payload });
    const res = await POST(req);
    expect(res.status).toBe(200);
    expect(mockSetUserPlan).not.toHaveBeenCalled();
    expect(mockCaptureServer).toHaveBeenCalledWith(
      'payment_failed',
      expect.objectContaining({
        gateway: 'payos',
        plan: 'team',
        reason: '24',
        user_id: 7,
      }),
    );
  });
});
