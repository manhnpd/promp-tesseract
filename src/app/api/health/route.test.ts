import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock the DB layer so the SELECT 1 probe doesn't hit SQLite.
const mockReady = vi.fn();
const mockQueryOne = vi.fn();

vi.mock('@/lib/db', () => ({
  db: {
    ready: () => mockReady(),
    queryOne: (sql: string, args: unknown[]) => mockQueryOne(sql, args),
  },
}));

import { GET } from '@/app/api/health/route';

beforeEach(() => {
  vi.resetAllMocks();
  mockReady.mockResolvedValue(undefined);
  mockQueryOne.mockResolvedValue({ ok: 1 });
  // Set every provider key so the default test state is fully healthy.
  process.env.ANTHROPIC_API_KEY = 'test-anthropic';
  process.env.OPENAI_API_KEY = 'test-openai';
  process.env.GOOGLE_GENERATIVE_AI_API_KEY = 'test-gemini';
  process.env.VERCEL = '1';
});

afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  delete process.env.VERCEL;
});

describe('GET /api/health', () => {
  it('returns 200 with structured JSON when every check is ok', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.version).toBe('string');
    expect(typeof body.ts).toBe('string');
    expect(typeof body.uptime_seconds).toBe('number');
    expect(body.checks.db.ok).toBe(true);
    expect(typeof body.checks.db.latency_ms).toBe('number');
    expect(body.checks.edge_runtime).toEqual({ ok: true, runtime: 'nodejs' });
    expect(body.checks.ai_providers.ok).toBe(true);
    expect(body.checks.ai_providers.configured).toEqual(
      expect.arrayContaining(['claude', 'openai', 'gemini']),
    );
    expect(body.checks.ai_providers.missing).toEqual([]);
    expect(body.checks.cron.ok).toBe(true);
    expect(body.checks.cron.last_run).toBeNull();
    // Cache-Control must prevent private caches from storing the probe
    // (`no-store`) while allowing shared CDN edges to absorb a probe
    // burst for up to 10s (`max-age=10`). Monitoring systems still see
    // a transition within ~10s.
    expect(res.headers.get('Cache-Control')).toBe('no-store, max-age=10');
  });

  it('returns 503 when DB probe fails', async () => {
    mockQueryOne.mockRejectedValueOnce(new Error('db_unreachable'));
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.checks.db.ok).toBe(false);
    expect(body.checks.db.error).toBe('db_unreachable');
    // Other checks should still report so the on-call gets a full picture.
    expect(body.checks.edge_runtime.ok).toBe(true);
    expect(body.checks.ai_providers.ok).toBe(true);
  });

  it('returns 503 when DB probe exceeds the 3s timeout', async () => {
    // Probe never resolves — withTimeout should fire and report a timeout.
    mockQueryOne.mockImplementationOnce(
      () => new Promise(() => {}),
    );
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.checks.db.ok).toBe(false);
    expect(body.checks.db.error).toMatch(/timeout_3000ms/);
    expect(typeof body.checks.db.latency_ms).toBe('number');
  });

  it('returns 503 when no AI providers are configured', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.checks.ai_providers.ok).toBe(false);
    expect(body.checks.ai_providers.configured).toEqual([]);
    expect(body.checks.ai_providers.missing).toEqual(['claude', 'openai', 'gemini']);
    expect(body.ok).toBe(false);
  });

  it('lists only the providers with their env keys set', async () => {
    delete process.env.OPENAI_API_KEY;
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.checks.ai_providers.configured).toEqual(['claude', 'gemini']);
    expect(body.checks.ai_providers.missing).toEqual(['openai']);
  });

  it('never throws when the DB probe itself rejects', async () => {
    mockReady.mockRejectedValueOnce(new Error('schema_failed'));
    const res = await GET();
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.checks.db.ok).toBe(false);
  });
});
