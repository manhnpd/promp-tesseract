/**
 * Tests for /api/cron/dunning-run — automated dunning email cron.
 *
 * Phase D (D3): the cron walks subscriptions.payment_failed_count > 0,
 * skips users reminded inside the 24h dedupe window, and sends a
 * paymentFailedEmail to the rest. We mock all DB + email deps so the
 * test runs in <100ms.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks (vi.hoisted because vi.mock factories are hoisted) -----------

const mocks = vi.hoisted(() => ({
  // DB query for the dunning queue
  dbSelect: vi.fn(),
  dbFrom: vi.fn(),
  dbInnerJoin: vi.fn(),
  dbWhere: vi.fn(),
  dbOrderBy: vi.fn(),
  // Audit log dedupe + per-user writes
  listAuditPaginated: vi.fn(),
  logAudit: vi.fn(),
  // Email transport
  sendEmail: vi.fn(),
  // Analytics
  captureServer: vi.fn(),
}));

// Mock @/lib/drizzle so we can return a fake Drizzle chain that resolves
// to whatever the test wants from `queue`.
vi.mock('@/lib/drizzle', () => ({
  getSqliteClient: () => ({
    select: mocks.dbSelect,
  }),
}));

vi.mock('@/lib/repos/audit', () => ({
  listAuditPaginated: mocks.listAuditPaginated,
  logAudit: mocks.logAudit,
}));

vi.mock('@/lib/email', () => ({
  sendEmail: mocks.sendEmail,
  paymentFailedEmail: (args: { name: string | null; plan: 'pro' | 'team'; failureCount: number; appUrl: string }) => ({
    subject: `[PrompTesseract] Không thể gia hạn gói ${args.plan === 'team' ? 'Team' : 'Pro'} (lần ${args.failureCount})`,
    html: `<p>html for ${args.plan} attempt ${args.failureCount}</p>`,
    text: `text for ${args.plan} attempt ${args.failureCount}`,
  }),
}));

vi.mock('@/lib/observability.server', () => ({
  captureServer: mocks.captureServer,
}));

// Resolve the fluent chain: select().from().innerJoin().where().orderBy()
// returns a Promise<Array<...>>.
function setQueue(rows: unknown[]) {
  mocks.dbOrderBy.mockResolvedValue(rows);
  mocks.dbWhere.mockReturnValue({ orderBy: mocks.dbOrderBy });
  mocks.dbInnerJoin.mockReturnValue({ where: mocks.dbWhere });
  mocks.dbFrom.mockReturnValue({ innerJoin: mocks.dbInnerJoin });
  mocks.dbSelect.mockReturnValue({ from: mocks.dbFrom });
}

import { POST } from '@/app/api/cron/dunning-run/route';

beforeEach(() => {
  vi.resetAllMocks();
  // Default: no prior reminders in window → nothing to dedupe
  mocks.listAuditPaginated.mockResolvedValue({ entries: [] });
  // Default: sendEmail succeeds and reports `sent: true`
  mocks.sendEmail.mockResolvedValue({ sent: true, via: 'resend' });
  mocks.logAudit.mockResolvedValue(undefined);
  process.env.NEXT_PUBLIC_APP_URL = 'http://localhost:3000';
  delete process.env.CRON_SECRET;
});

function makeReq(headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/cron/dunning-run', {
    method: 'POST',
    headers,
  });
}

describe('POST /api/cron/dunning-run', () => {
  it('1. returns 401 when CRON_SECRET is set and Bearer is wrong', async () => {
    process.env.CRON_SECRET = 'topsecret';
    const res = await POST(makeReq({ authorization: 'Bearer wrong' }) as never);
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('unauthorized');
  });

  it('2. returns 200 with auth when CRON_SECRET matches', async () => {
    process.env.CRON_SECRET = 'topsecret';
    setQueue([]);
    const res = await POST(makeReq({ authorization: 'Bearer topsecret' }) as never);
    expect(res.status).toBe(200);
    expect((await res.json()).scanned).toBe(0);
  });

  it('3. empty queue short-circuits without calling sendEmail', async () => {
    setQueue([]);
    const res = await POST(makeReq() as never);
    expect(res.status).toBe(200);
    expect((await res.json()).scanned).toBe(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
    expect(mocks.captureServer).not.toHaveBeenCalled();
  });

  it('4. sends one email per user in the queue', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: '2026-08-10T00:00:00Z' },
      { user_id: 2, email: 'b@x.com', plan: 'team', payment_failed_count: 3, last_payment_failed_at: '2026-08-10T00:00:00Z' },
    ]);
    const res = await POST(makeReq() as never);
    const body = await res.json();
    expect(body.scanned).toBe(2);
    expect(body.sent).toBe(2);
    expect(body.debounced).toBe(0);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(2);
  });

  it('5. respects 24h dedupe window via audit_log', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
      { user_id: 2, email: 'b@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
      { user_id: 3, email: 'c@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
    ]);
    // Users 1 + 2 already got a dunning email inside the window
    mocks.listAuditPaginated.mockResolvedValue({
      entries: [
        { metadata: { user_id: 1 } },
        { metadata: { user_id: 2 } },
      ],
    });
    const res = await POST(makeReq() as never);
    const body = await res.json();
    expect(body.scanned).toBe(3);
    expect(body.sent).toBe(1);
    expect(body.debounced).toBe(2);
    expect(mocks.sendEmail).toHaveBeenCalledTimes(1);
    expect(mocks.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'c@x.com' }),
    );
  });

  it('6. skips rows without an email address', async () => {
    setQueue([
      { user_id: 1, email: null, plan: 'pro', payment_failed_count: 2, last_payment_failed_at: null },
    ]);
    const res = await POST(makeReq() as never);
    const body = await res.json();
    expect(body.scanned).toBe(1);
    expect(body.sent).toBe(0);
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it('7. clamps failure_count between 1 and 99 for the template', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 999, last_payment_failed_at: null },
    ]);
    await POST(makeReq() as never);
    // The email subject is built from the clamped count, so we check
    // that sendEmail got a subject with "99" (the cap), not "999".
    const call = mocks.sendEmail.mock.calls[0][0];
    expect(call.subject).toContain('lần 99');
  });

  it('8. records one audit row per successfully-sent email', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
      { user_id: 2, email: 'b@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
    ]);
    mocks.sendEmail
      .mockResolvedValueOnce({ sent: true, via: 'resend' })
      .mockResolvedValueOnce({ sent: false, via: 'resend' });
    await POST(makeReq() as never);
    // Only the first one succeeded, so only one audit row should be
    // written (the second one failed send and we skip the audit log).
    expect(mocks.logAudit).toHaveBeenCalledTimes(1);
    expect(mocks.logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'dunning_auto_sent',
        targetType: 'user',
        targetId: '1',
        metadata: expect.objectContaining({ user_id: 1 }),
      }),
    );
  });

  it('9. captures dunning_run_completed analytics with totals', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
    ]);
    await POST(makeReq() as never);
    expect(mocks.captureServer).toHaveBeenCalledWith(
      'dunning_run_completed',
      expect.objectContaining({
        scanned: 1,
        sent: 1,
        debounced: 0,
        error_count: 0,
      }),
    );
  });

  it('10. counts per-user send failures into errors[] but does not abort the run', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
      { user_id: 2, email: 'b@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
    ]);
    mocks.sendEmail
      .mockResolvedValueOnce({ sent: true, via: 'resend' })
      .mockRejectedValueOnce(new Error('resend_503'));
    const res = await POST(makeReq() as never);
    const body = await res.json();
    expect(body.sent).toBe(1);
    expect(body.errors).toHaveLength(1);
    expect(body.errors[0]).toMatch(/resend_503/);
    expect(res.status).toBe(200);
  });

  it('11. returns 500 when the queue DB query fails', async () => {
    mocks.dbOrderBy.mockRejectedValue(new Error('db_locked'));
    const res = await POST(makeReq() as never);
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('queue_query_failed');
  });

  it('12. degrades gracefully when audit_log dedupe query fails', async () => {
    setQueue([
      { user_id: 1, email: 'a@x.com', plan: 'pro', payment_failed_count: 1, last_payment_failed_at: null },
    ]);
    mocks.listAuditPaginated.mockRejectedValue(new Error('audit_db_down'));
    const res = await POST(makeReq() as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    // Falls back to "send to everyone" — better to over-send than miss.
    expect(body.sent).toBe(1);
  });

  it('13. GET returns 405 with a hint about POST + Bearer', async () => {
    const { GET } = await import('@/app/api/cron/dunning-run/route');
    const req = new Request('http://localhost/api/cron/dunning-run', { method: 'GET' });
    const res = await GET(req as never);
    expect(res.status).toBe(405);
    const body = await res.json();
    expect(body.error).toBe('method_not_allowed');
    expect(body.hint).toContain('POST');
  });
});
