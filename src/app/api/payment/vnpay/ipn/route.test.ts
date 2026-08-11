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
  dataMarkVnpaySaleSucceeded: (...args: unknown[]) => mockMarkSucceeded(...args),
  dataMarkVnpaySaleFailed: (...args: unknown[]) => mockMarkFailed(...args),
  dataGetSaleByVnpayTxnRef: (...args: unknown[]) => mockGetSale(...args),
}));

const mockIsProcessed = vi.fn();
const mockRecord = vi.fn();
vi.mock('@/lib/repos/subscriptions', () => ({
  isWebhookEventProcessed: (...args: unknown[]) => mockIsProcessed(...args),
  recordWebhookEvent: (...args: unknown[]) => mockRecord(...args),
}));

const mockLogAudit = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/audit', () => ({ logAudit: (...args: unknown[]) => mockLogAudit(...args) }));

import { POST } from '@/app/api/payment/vnpay/ipn/route';
import { mockNextRequest } from '@/test-utils/webhook';
import { createHmac } from 'node:crypto';
import { createHash } from 'node:crypto';

const SECRET = 'TEST_VNPAY_SECRET';

function sortObject<T extends Record<string, string>>(o: T): T {
  const sorted: Record<string, string> = {};
  for (const k of Object.keys(o).sort()) sorted[k] = o[k];
  return sorted as T;
}

function signVnpay(params: Record<string, string>): string {
  // VNPay signs over the URL-encoded form with the secret appended, sorted.
  const sorted = sortObject(params);
  const data = Object.entries(sorted)
    .map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%20/g, '+')}`)
    .join('&');
  return createHmac('sha512', SECRET).update(data, 'utf-8').digest('hex');
}

function makeParams(opts: {
  txnRef?: string;
  responseCode?: string;
  amount?: string;
  payDate?: string;
} = {}) {
  // VNPay sends payDate in GMT+7 (Vietnam local). Convert UTC → GMT+7.
  const now = new Date();
  const gmt7 = new Date(now.getTime() + 7 * 60 * 60_000);
  const payDate =
    opts.payDate ??
    `${gmt7.getUTCFullYear()}${String(gmt7.getUTCMonth() + 1).padStart(2, '0')}${String(
      gmt7.getUTCDate(),
    ).padStart(2, '0')}${String(gmt7.getUTCHours()).padStart(2, '0')}${String(
      gmt7.getUTCMinutes(),
    ).padStart(2, '0')}${String(gmt7.getUTCSeconds()).padStart(2, '0')}`;

  const params: Record<string, string> = {
    vnp_TxnRef: opts.txnRef ?? 'txn-1',
    vnp_Amount: opts.amount ?? '1000000',
    vnp_ResponseCode: opts.responseCode ?? '00',
    vnp_PayDate: payDate,
    vnp_TmnCode: 'TEST_TMN',
  };
  params.vnp_SecureHash = signVnpay(params);
  return params;
}

beforeEach(() => {
  vi.resetAllMocks();
  mockIsProcessed.mockResolvedValue(false);
  mockLogAudit.mockResolvedValue(undefined);
  process.env.VNPAY_TMN_CODE = 'TEST_TMN';
  process.env.VNPAY_HASH_SECRET = SECRET;
});

describe('POST /api/payment/vnpay/ipn', () => {
  it('returns RspCode 00 dedup when event already processed', async () => {
    mockIsProcessed.mockResolvedValueOnce(true);
    const params = makeParams({ txnRef: 'txn-dedup' });
    const raw = new URLSearchParams(params).toString();
    const req = mockNextRequest({ rawBody: raw });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.RspCode).toBe('00');
  });

  it('marks sale succeeded on vnp_ResponseCode=00', async () => {
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    mockMarkSucceeded.mockResolvedValueOnce({ id: 1 });
    const params = makeParams({ txnRef: 'txn-ok', responseCode: '00' });
    const raw = new URLSearchParams(params).toString();
    const req = mockNextRequest({ rawBody: raw });
    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.RspCode).toBe('00');
    expect(mockMarkSucceeded).toHaveBeenCalledWith('txn-ok');
    expect(mockRecord).toHaveBeenCalledWith('vnpay', expect.stringContaining('txn-ok'), 'vnpay.succeeded');
  });

  it('marks sale failed on vnp_ResponseCode=24 (cancelled)', async () => {
    mockGetSale.mockResolvedValueOnce({ id: 1, amount_cents: 1_000_000, status: 'pending' });
    const params = makeParams({ txnRef: 'txn-fail', responseCode: '24' });
    const raw = new URLSearchParams(params).toString();
    const req = mockNextRequest({ rawBody: raw });
    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.RspCode).toBe('00');
    expect(mockMarkFailed).toHaveBeenCalledWith('txn-fail', '24');
  });

  it('rejects stale event (>5 min)', async () => {
    const oldPayDate = '20200101000000';
    const params = makeParams({ txnRef: 'txn-stale', payDate: oldPayDate });
    const raw = new URLSearchParams(params).toString();
    const req = mockNextRequest({ rawBody: raw });
    const res = await POST(req);
    const body = await res.json();
    expect(res.status).toBe(200);
    // VNPay returns 00 for stale so they stop retrying
    expect(body.RspCode).toBe('00');
    expect(mockGetSale).not.toHaveBeenCalled();
  });
});
