/**
 * Tests for /api/enhance — first test file for any API route in
 * the repo. Covers the 9-step pipeline (per plan §1e.7):
 *   1. caller identification
 *   2. rate limit / quota
 *   3. body validation
 *   4. model gate
 *   5. PII scan
 *   6. cache check
 *   7. prompt build
 *   8. LLM call with fallback
 *   9. persist + consume tokens
 *
 * Every collaborator is mocked — no DB, no real LLM call. The test
 * asserts: status code, response headers (X-Cache, X-Sensitive,
 * X-Token-*, X-RateLimit-*), and which collaborators were called
 * with what.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mock collaborators ──────────────────────────────────────────────
// vi.mock factories are hoisted to the top of the file, BEFORE the
// const declarations below. Use vi.hoisted() to define mocks so the
// factory closures can reference them without a TDZ violation.
const {
  mockDataGetUser,
  mockEnforceModelGate,
  mockCallWithFallback,
  mockGetCached,
  mockSetCached,
  mockGetClientId,
  mockRateLimit,
  mockDetectSensitive,
  mockGetUserPlan,
  mockGetTokenUsage,
  mockMaxOutputTokens,
  mockTryConsumeDailyCall,
  mockTryConsumeDailyTokens,
  mockTryConsumeTokens,
  mockBuildSystem,
  mockBuildUser,
  mockParseResponse,
  mockCapture,
  mockQueryRun,
  mockReady,
  mockQueryOne,
  mockQueryAll,
  lastCacheKeyRef,
} = vi.hoisted(() => {
  return {
    mockDataGetUser: vi.fn(),
    mockEnforceModelGate: vi.fn(),
    mockCallWithFallback: vi.fn(),
    mockGetCached: vi.fn(),
    mockSetCached: vi.fn(),
    mockGetClientId: vi.fn(() => 'ip-1.2.3.4'),
    mockRateLimit: vi.fn(),
    mockDetectSensitive: vi.fn(() => [] as Array<{ type: string; match: string; masked: string }>),
    mockGetUserPlan: vi.fn(),
    mockGetTokenUsage: vi.fn(),
    mockMaxOutputTokens: vi.fn(() => 1000),
    mockTryConsumeDailyCall: vi.fn(),
    mockTryConsumeDailyTokens: vi.fn(),
    mockTryConsumeTokens: vi.fn(),
    mockBuildSystem: vi.fn(() => 'SYSTEM_PROMPT'),
    mockBuildUser: vi.fn((p: string) => `USER_${p}`),
    mockParseResponse: vi.fn(),
    mockCapture: vi.fn(),
    mockQueryRun: vi.fn().mockResolvedValue({ changes: 1, lastInsertRowid: 0 }),
    mockReady: vi.fn().mockResolvedValue(undefined),
    mockQueryOne: vi.fn(),
    mockQueryAll: vi.fn(),
    lastCacheKeyRef: { current: null as unknown },
  };
});

vi.mock('@/lib/data', () => ({
  dataGetUser: () => mockDataGetUser(),
}));

vi.mock('@/lib/ai-gate', () => ({
  enforceModelGate: mockEnforceModelGate,
}));

vi.mock('@/lib/ai/provider', () => ({
  callWithFallback: mockCallWithFallback,
}));

vi.mock('@/lib/cache', () => ({
  cacheKey: (parts: unknown) => {
    lastCacheKeyRef.current = parts;
    return 'mocked-key';
  },
  getCached: mockGetCached,
  setCached: mockSetCached,
}));

vi.mock('@/lib/ratelimit', () => ({
  getClientId: () => mockGetClientId(),
  rateLimit: mockRateLimit,
  detectSensitive: () => mockDetectSensitive(),
}));

vi.mock('@/lib/repos/subscriptions', async () => {
  const actual = await vi.importActual<typeof import('@/lib/repos/subscriptions')>(
    '@/lib/repos/subscriptions',
  );
  return {
    ...actual,
    getUserPlan: mockGetUserPlan,
    getTokenUsage: mockGetTokenUsage,
    maxOutputTokens: mockMaxOutputTokens,
    tryConsumeDailyCall: mockTryConsumeDailyCall,
    tryConsumeDailyTokens: mockTryConsumeDailyTokens,
    tryConsumeTokens: mockTryConsumeTokens,
  };
});

vi.mock('@/lib/prompts/enhance-system', () => ({
  buildEnhanceSystemPrompt: () => mockBuildSystem(),
  buildEnhanceUserPrompt: mockBuildUser,
  parseEnhanceResponse: mockParseResponse,
}));

vi.mock('@/lib/observability', () => ({
  capture: mockCapture,
}));

vi.mock('@/lib/drizzle', () => ({
  // Phase A 1g: enhance route no longer uses the legacy @/lib/db
  // helpers — it dynamically imports `@/lib/drizzle` to write the
  // enhance_events ledger. Stub that as a no-op so the fire-and-forget
  // chain doesn't hit a real SQLite connection in CI.
  getSqliteClient: () => ({
    insert: () => ({
      values: () => ({
        catch: () => Promise.resolve(),
      }),
    }),
  }),
}));

// Must come after the mocks.
import { GET, POST } from '@/app/api/enhance/route';
import { mockNextRequest } from '@/test-utils/webhook';

// ─── Helpers ──────────────────────────────────────────────────────────

function makePostReq(body: unknown, headers: Record<string, string> = {}): Request {
  return mockNextRequest({ json: body, headers, method: 'POST' }) as unknown as Request;
}

function defaultSuccessResponse() {
  return {
    text: JSON.stringify({
      enhanced: 'You are a helpful assistant.',
      changes: [{ what: 'role', why: 'clarity' }],
      quality: { clarity: 85 },
    }),
    inputTokens: 10,
    outputTokens: 20,
    model: 'gemini-flash',
  };
}

// ─── GET handler (health check) ─────────────────────────────────────

describe('GET /api/enhance', () => {
  it('returns health-check JSON', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: 'ok', endpoint: 'enhance' });
    expect(typeof body.timestamp).toBe('string');
  });
});

// ─── POST handler: pipeline ──────────────────────────────────────────

describe('POST /api/enhance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Anonymous default — the test can override to simulate a
    // logged-in user.
    mockDataGetUser.mockResolvedValue(null);
    mockEnforceModelGate.mockResolvedValue({ model: 'gemini-flash' });
    mockRateLimit.mockResolvedValue({
      success: true,
      remaining: 14,
      resetInSec: 86400,
    });
    mockDetectSensitive.mockReturnValue([]);
    mockGetCached.mockResolvedValue(null);
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());
    mockParseResponse.mockReturnValue({
      enhanced: 'You are a helpful assistant.',
      changes: [{ what: 'role', why: 'clarity' }],
      quality: { clarity: 85 },
    });
    lastCacheKeyRef.current = null;
  });

  it('1. anonymous: identifies caller + skips authenticated-only paths', async () => {
    const req = makePostReq({ prompt: 'hello', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(200);
    expect(mockDataGetUser).toHaveBeenCalledTimes(1);
    // Authenticated-only helpers must not be called.
    expect(mockTryConsumeDailyCall).not.toHaveBeenCalled();
    expect(mockTryConsumeTokens).not.toHaveBeenCalled();
  });

  it('2a. anonymous: rate-limit check uses the IP', async () => {
    const req = makePostReq({ prompt: 'hello', model: 'gemini-flash' }, { 'x-forwarded-for': '5.6.7.8' });
    await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(mockGetClientId).toHaveBeenCalled();
    // The mock returns a fixed identifier; assert the call shape
    // matches the route's expected contract (identifier, limit, windowSec).
    expect(mockRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        identifier: expect.any(String),
        limit: expect.any(Number),
        windowSec: expect.any(Number),
      }),
    );
  });

  it('2b. anonymous: 16th call → 429 rate_limited', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetInSec: 3600 });
    const res = await POST(
      makePostReq({ prompt: 'hello', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('rate_limited');
    // The LLM must NOT be called when rate-limited.
    expect(mockCallWithFallback).not.toHaveBeenCalled();
  });

  it('3a. body validation: missing prompt → 400', async () => {
    const res = await POST(
      makePostReq({ model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/prompt.*required/i);
  });

  it('3b. body validation: prompt > 4000 chars → 400', async () => {
    const longPrompt = 'a'.repeat(4001);
    const res = await POST(
      makePostReq({ prompt: longPrompt, model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/too long/i);
  });

  it('3c. body validation: invalid JSON → 400', async () => {
    const req = mockNextRequest({ rawBody: 'not json at all', method: 'POST' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/invalid json/i);
  });

  it('4. model gate: 401 when gate returns response (anon + non-flash)', async () => {
    mockEnforceModelGate.mockResolvedValue({
      response: new Response(JSON.stringify({ error: 'login_required' }), { status: 401 }),
    });
    const res = await POST(
      makePostReq({ prompt: 'hello', model: 'claude-haiku' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(401);
  });

  it('4b. model gate: 403 when gate returns response (free + non-flash)', async () => {
    mockDataGetUser.mockResolvedValue({ id: '1', email: 'free@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('free');
    mockEnforceModelGate.mockResolvedValue({
      response: new Response(JSON.stringify({ error: 'model_locked' }), { status: 403 }),
    });
    const res = await POST(
      makePostReq({ prompt: 'hello', model: 'claude-haiku' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(403);
  });

  it('5. PII scan: detectSensitive hits → X-Sensitive-Warning header', async () => {
    mockDetectSensitive.mockReturnValue([
      { type: 'email', match: 'me@x.com', masked: 'm••@x.com' },
    ]);
    const res = await POST(
      makePostReq({ prompt: 'contact me@x.com', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Sensitive-Warning')).toBe('1');
  });

  it('6. cache: HIT short-circuits — LLM NOT called, X-Cache: HIT', async () => {
    mockGetCached.mockResolvedValue({
      enhanced: 'cached answer',
      changes: [],
      quality: { clarity: 80 },
    });
    const res = await POST(
      makePostReq({ prompt: 'cached prompt', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Cache')).toBe('HIT');
    expect(mockCallWithFallback).not.toHaveBeenCalled();
  });

  it('7+8. cache: MISS → build prompts + call LLM + parse', async () => {
    const res = await POST(
      makePostReq({ prompt: 'fresh prompt', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Cache')).toBe('MISS');
    expect(mockBuildSystem).toHaveBeenCalled();
    expect(mockBuildUser).toHaveBeenCalledWith('fresh prompt');
    expect(mockCallWithFallback).toHaveBeenCalledTimes(1);
    expect(mockParseResponse).toHaveBeenCalled();
    // The LLM result was written to the cache.
    expect(mockSetCached).toHaveBeenCalled();
  });

  it('9. authenticated: token consumption wired + X-Token-* headers set', async () => {
    mockDataGetUser.mockResolvedValue({ id: '42', email: 'pro@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 100,
      quota: 1_000_000,
      remaining: 999_900,
      resetAt: '2026-09-01T00:00:00Z',
      unlimited: false,
      exceeded: false,
      dailyTokensUsed: 0,
      dailyTokenCap: 500_000,
      dailyTokensRemaining: 500_000,
      dailyTokensResetAt: '2026-08-05T00:00:00Z',
      dailyExceeded: false,
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 1, limit: 300 });
    mockTryConsumeDailyTokens.mockResolvedValue({
      ok: true,
      usage: {
        used: 100, quota: 1_000_000, remaining: 999_900,
        resetAt: '2026-09-01T00:00:00Z', unlimited: false, exceeded: false,
        dailyTokensUsed: 30, dailyTokenCap: 500_000,
        dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-05T00:00:00Z',
        dailyExceeded: false,
      },
    });
    mockTryConsumeTokens.mockResolvedValue({
      ok: true,
      usage: {
        used: 130, quota: 1_000_000, remaining: 999_870,
        resetAt: '2026-09-01T00:00:00Z', unlimited: false, exceeded: false,
        dailyTokensUsed: 30, dailyTokenCap: 500_000,
        dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-05T00:00:00Z',
        dailyExceeded: false,
      },
    });
    const res = await POST(
      makePostReq({ prompt: 'authed', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(200);
    expect(mockTryConsumeDailyCall).toHaveBeenCalled();
    expect(mockTryConsumeDailyTokens).toHaveBeenCalled();
    expect(mockTryConsumeTokens).toHaveBeenCalled();
    expect(res.headers.get('X-Token-Used')).toBeTruthy();
    expect(res.headers.get('X-Token-Quota')).toBeTruthy();
    expect(res.headers.get('X-Token-Remaining')).toBeTruthy();
  });

  it('9b. authenticated: daily-call cap hit → 429 daily_limit_exceeded', async () => {
    mockDataGetUser.mockResolvedValue({ id: '42', email: 'pro@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 0, quota: 1_000_000, remaining: 1_000_000,
      resetAt: '2026-09-01T00:00:00Z', unlimited: false, exceeded: false,
      dailyTokensUsed: 0, dailyTokenCap: 500_000,
      dailyTokensRemaining: 500_000, dailyTokensResetAt: '2026-08-05T00:00:00Z',
      dailyExceeded: false,
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: false, used: 300, limit: 300 });
    const res = await POST(
      makePostReq({ prompt: 'over-limit', model: 'gemini-flash' }) as unknown as Parameters<typeof POST>[0],
    );
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('daily_limit_exceeded');
  });
});
