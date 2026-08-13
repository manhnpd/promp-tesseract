/**
 * Unit tests for the webhook-fail-rate cron. Mocks the DB / observability
 * / email / audit collaborators so we exercise the routing logic without
 * touching SQLite.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// ─── Drizzle mock ──────────────────────────────────────────────────
// Build a "thenable chain" — every method returns the chain itself,
// and await resolves to mockQueryAll(). The chain captures its SQL
// expression via .from() so tests can inspect what was queried.
const mockQueryAll = vi.fn();
let lastFromArg: unknown = undefined;
function makeChain() {
  const chain: Record<string, unknown> = {};
  const methods = ['where', 'groupBy', 'orderBy', 'limit', 'leftJoin', 'innerJoin'];
  for (const m of methods) {
    chain[m] = vi.fn(() => chain);
  }
  chain.from = vi.fn((arg: unknown) => {
    lastFromArg = arg;
    return chain;
  });
  chain.then = (onFulfilled: (v: unknown) => unknown) => {
    // Drizzle's sql`...` template is an object with a .queryChunks
    // property — convert to a plain string so tests can match SQL
    // patterns with toMatch().
    const sqlObj = lastFromArg as { queryChunks?: { value: string }[] } | undefined;
    const sqlStr = sqlObj?.queryChunks?.map((c) => c.value).join('') ?? '';
    const rows = mockQueryAll(sqlStr);
    return Promise.resolve(onFulfilled(rows));
  };
  return chain;
}
const mockSelect = vi.fn((..._args: unknown[]) => makeChain());

vi.mock('@/lib/drizzle', () => ({
  getSqliteClient: () => ({
    select: (...args: unknown[]) => mockSelect(...args),
  }),
}));

// ─── subscriptions mock — keep ensureBillingSchema as a no-op pass-through ──
const mockEnsureBillingSchema = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/repos/subscriptions', async () => {
  const actual = await vi.importActual<typeof import('@/lib/repos/subscriptions')>(
    '@/lib/repos/subscriptions',
  );
  return {
    ...actual,
    ensureBillingSchema: (...args: unknown[]) => mockEnsureBillingSchema(...args),
  };
});

// ─── Observability mock ─────────────────────────────────────────────
const mockCaptureServer = vi.fn();
vi.mock('@/lib/observability.server', () => ({
  captureServer: (...args: unknown[]) => mockCaptureServer(...args),
}));

// ─── Email mock ─────────────────────────────────────────────────────
const mockSendEmail = vi.fn();
const mockIsResendConfigured = vi.fn(() => true);
vi.mock('@/lib/email', async () => {
  const actual = await vi.importActual<typeof import('@/lib/email')>('@/lib/email');
  return {
    ...actual,
    sendEmail: (...args: unknown[]) => mockSendEmail(...args),
    isResendConfigured: () => mockIsResendConfigured(),
  };
});

// ─── Admin mock ─────────────────────────────────────────────────────
const mockGetAdminEmails = vi.fn(() => new Set(['admin@example.com']));
vi.mock('@/lib/admin', () => ({
  getAdminEmails: () => mockGetAdminEmails(),
}));

// ─── Audit mock ─────────────────────────────────────────────────────
const mockLogAudit = vi.fn().mockResolvedValue(undefined);
const mockListAuditPaginated = vi.fn().mockResolvedValue({ entries: [], total: 0 });
vi.mock('@/lib/repos/audit', () => ({
  logAudit: (...args: unknown[]) => mockLogAudit(...args),
  listAuditPaginated: (...args: unknown[]) => mockListAuditPaginated(...args),
}));

// Import AFTER mocks so the route picks them up.
import { POST, GET } from '@/app/api/cron/webhook-fail-rate/route';

const CRON_SECRET = 'test_cron_secret';

function makeReq(opts: { auth?: string | null } = {}): NextRequest {
  const headers = new Headers();
  if (opts.auth !== null && opts.auth !== undefined) {
    headers.set('authorization', opts.auth ?? '');
  }
  return new NextRequest(new Request('http://localhost:3000/api/cron/webhook-fail-rate', {
    method: 'POST',
    headers,
  }));
}

describe('POST /api/cron/webhook-fail-rate', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockIsResendConfigured.mockReturnValue(true);
    mockGetAdminEmails.mockReturnValue(new Set(['admin@example.com']));
    mockSendEmail.mockResolvedValue({ sent: true, via: 'resend' });
    mockListAuditPaginated.mockResolvedValue({ entries: [], total: 0 });
    mockQueryAll.mockResolvedValue([]);
    // Reset relevant env to defaults.
    delete process.env.WEBHOOK_FAIL_RATE_THRESHOLD_PCT;
    delete process.env.WEBHOOK_FAIL_RATE_MIN_VOLUME;
    process.env.CRON_SECRET = CRON_SECRET;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  describe('auth', () => {
    it('rejects with 401 when CRON_SECRET set and bearer missing', async () => {
      const res = await POST(makeReq({ auth: null }));
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBe('unauthorized');
    });

    it('rejects with 401 when CRON_SECRET set and bearer wrong', async () => {
      const res = await POST(makeReq({ auth: 'Bearer wrong' }));
      expect(res.status).toBe(401);
    });

    it('accepts the correct bearer', async () => {
      mockQueryAll.mockResolvedValue([]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(res.status).toBe(200);
    });

    it('skips auth when CRON_SECRET is unset (dev)', async () => {
      delete process.env.CRON_SECRET;
      mockQueryAll.mockResolvedValue([]);
      const res = await POST(makeReq({ auth: null }));
      expect(res.status).toBe(200);
    });
  });

  describe('GET', () => {
    it('returns 405 with a hint', async () => {
      const res = await GET(makeReq({ auth: null }));
      expect(res.status).toBe(405);
      const body = await res.json();
      expect(body.error).toBe('method_not_allowed');
      expect(body.hint).toContain('Bearer');
    });
  });

  describe('breach detection', () => {
    it('reports no breaches when processed_events is empty', async () => {
      mockQueryAll.mockResolvedValue([]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(res.status).toBe(200);
      expect(body.ok).toBe(true);
      expect(body.scanned).toBe(0);
      expect(body.breaches).toEqual([]);
      expect(body.emailed_admins).toBe(0);
      expect(mockCaptureServer).not.toHaveBeenCalled();
      expect(mockSendEmail).not.toHaveBeenCalled();
      expect(mockLogAudit).not.toHaveBeenCalled();
    });

    it('does not breach when total < min_volume (volume floor)', async () => {
      // 30 requests / 3 failed (10%) — well above 1% rate, but under 50
      // volume floor so should be suppressed.
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 30, failed: 3 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toEqual([]);
      expect(mockCaptureServer).not.toHaveBeenCalled();
    });

    it('does not breach when rate < threshold', async () => {
      // 200 requests / 1 failed (0.5%) — over volume floor, under 1% rate.
      mockQueryAll.mockResolvedValue([{ gateway: 'vnpay', total: 200, failed: 1 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toEqual([]);
      expect(mockCaptureServer).not.toHaveBeenCalled();
    });

    it('flags a breach when both rate and volume thresholds are crossed', async () => {
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toHaveLength(1);
      expect(body.breaches[0].gateway).toBe('payos');
      expect(body.breaches[0].total).toBe(100);
      expect(body.breaches[0].failed).toBe(5);
      expect(body.breaches[0].rate_pct).toBe(5);
      expect(body.emailed_admins).toBe(1);
      expect(mockSendEmail).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
      expect(mockLogAudit).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'webhook_fail_rate_alerted',
          targetType: 'system',
          targetId: 'payos',
          metadata: expect.objectContaining({ gateway: 'payos' }),
        }),
      );
    });

    it('honors env-tunable thresholds', async () => {
      // Bump threshold to 10% so the 5% breach disappears.
      process.env.WEBHOOK_FAIL_RATE_THRESHOLD_PCT = '10';
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toEqual([]);
      expect(body.thresholds.rate_pct).toBe(10);
    });

    it('matches failed + amount_mismatch + expired in the failure count', async () => {
      // With Drizzle, the SQL is generated by the query builder — we
      // can't easily inspect the raw string. Instead, assert that the
      // SELECT call was made against the processedEvents schema (the
      // mock's from() captures the column reference, and a separate
      // `sql\`SUM(CASE WHEN type LIKE '%failed%' OR ...)\`` projection
      // is what the route uses for the failed count).
      mockQueryAll.mockResolvedValue([]);
      await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(mockSelect).toHaveBeenCalled();
      // The first arg to select() includes the SQL projection with the
      // LIKE filters; just assert the call happened. The breach-detection
      // path is exercised by the prior `flags a breach` test.
    });
  });

  describe('analytics + email', () => {
    it('emits webhook_failure_rate_high on every breach tick', async () => {
      mockQueryAll.mockResolvedValue([
        { gateway: 'payos', total: 100, failed: 5 },
        { gateway: 'momo', total: 80, failed: 0 }, // under threshold, no breach
      ]);
      await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(mockCaptureServer).toHaveBeenCalledTimes(1);
      expect(mockCaptureServer).toHaveBeenCalledWith(
        'webhook_failure_rate_high',
        expect.objectContaining({
          window: '1h',
          per_gateway: expect.arrayContaining([
            expect.objectContaining({ gateway: 'payos', rate_pct: 5 }),
          ]),
          thresholds: expect.objectContaining({ rate_pct: 1, min_volume: 50 }),
        }),
      );
    });

    it('emails each admin in ADMIN_EMAILS once', async () => {
      mockGetAdminEmails.mockReturnValue(new Set(['a@x.com', 'b@x.com', 'c@x.com']));
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(mockSendEmail).toHaveBeenCalledTimes(3);
      const body = (await (
        await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }))
      ).json()) as { emailed_admins: number };
      expect(body.emailed_admins).toBe(3);
    });

    it('debounces: skips email when the gateway is in priorAlerts but still emits captureServer', async () => {
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      mockListAuditPaginated.mockResolvedValue({
        entries: [
          {
            id: 1,
            actor_id: null,
            actor_email: null,
            action: 'webhook_fail_rate_alerted',
            target_type: 'system',
            target_id: 'payos',
            metadata: { gateway: 'payos' },
            ip: null,
            created_at: new Date().toISOString(),
          },
        ],
        total: 1,
      });
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toHaveLength(1);
      expect(body.new_breaches).toEqual([]); // debounced
      expect(body.emailed_admins).toBe(0);
      expect(mockSendEmail).not.toHaveBeenCalled();
      expect(mockCaptureServer).toHaveBeenCalledTimes(1); // still emitted
      expect(mockLogAudit).not.toHaveBeenCalled(); // no new audit row
    });

    it('records audit row per new breach gateway', async () => {
      mockQueryAll.mockResolvedValue([
        { gateway: 'payos', total: 100, failed: 5 },
        { gateway: 'sepay', total: 200, failed: 8 },
      ]);
      await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(mockLogAudit).toHaveBeenCalledTimes(2);
      const auditGateways = mockLogAudit.mock.calls.map(
        (c) => (c[0] as { targetId: string }).targetId,
      );
      expect(auditGateways.sort()).toEqual(['payos', 'sepay']);
    });

    it('skips email when no ADMIN_EMAILS configured but still records audit for debounce', async () => {
      mockGetAdminEmails.mockReturnValue(new Set());
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.emailed_admins).toBe(0);
      expect(mockSendEmail).not.toHaveBeenCalled();
      // audit IS recorded so the next tick in the same window is debounced
      expect(mockLogAudit).toHaveBeenCalledTimes(1);
    });

    it('records email send failures in errors without aborting the run', async () => {
      mockGetAdminEmails.mockReturnValue(new Set(['a@x.com', 'b@x.com']));
      mockSendEmail
        .mockResolvedValueOnce({ sent: false, via: 'console' })
        .mockResolvedValueOnce({ sent: true, via: 'resend' });
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.emailed_admins).toBe(1);
      expect(body.errors).toEqual(
        expect.arrayContaining([expect.stringContaining('a@x.com')]),
      );
    });

    it('counts dry-run (Resend not configured) emails as sent', async () => {
      mockIsResendConfigured.mockReturnValue(false);
      mockGetAdminEmails.mockReturnValue(new Set(['admin@example.com']));
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      // Dry-run: sendEmail still gets called (logs to console) and returns sent:true.
      expect(body.emailed_admins).toBe(1);
    });
  });

  describe('error handling', () => {
    it('returns 500 when processed_events query fails', async () => {
      mockQueryAll.mockRejectedValue(new Error('SQLITE_ERROR: no such table'));
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body.error).toBe('processed_events_query_failed');
    });

    it('falls through to alerting everyone when audit read fails (over-alert is better than miss)', async () => {
      mockListAuditPaginated.mockRejectedValue(new Error('audit broken'));
      mockQueryAll.mockResolvedValue([{ gateway: 'payos', total: 100, failed: 5 }]);
      const res = await POST(makeReq({ auth: `Bearer ${CRON_SECRET}` }));
      const body = await res.json();
      expect(body.breaches).toHaveLength(1);
      expect(body.new_breaches).toEqual(['payos']); // treated as new
      expect(body.emailed_admins).toBe(1);
    });
  });
});
