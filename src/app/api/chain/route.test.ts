/**
 * Tests for /api/chain — the prompt chaining endpoint.
 *
 * Phase C (item 1): productize the chaining endpoint with coverage.
 * Mirrors the mock pattern from enhance/route.test.ts — every external
 * dependency is replaced with a vi.fn() so the test runs in <100ms.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// --- Mocks ---------------------------------------------------------------

// vi.mock factories are hoisted to the top of the file, BEFORE any
// `const` declarations — so all mock fns must live inside `vi.hoisted`
// to be reachable from inside the factories. We then re-export them as
// top-level `const` so the test bodies can call `.mockReturnValue(...)`
// without going through `mocks.` everywhere.
const mocks = vi.hoisted(() => ({
  callWithFallback: vi.fn(),
  getClientId: vi.fn(),
  rateLimit: vi.fn(),
  detectSensitive: vi.fn(),
  enforceModelGate: vi.fn(),
  tryConsumeDailyCall: vi.fn(),
  tryConsumeDailyTokens: vi.fn(),
  tryConsumeTokens: vi.fn(),
  getTokenUsage: vi.fn(),
  getUserPlan: vi.fn(),
  dataGetUser: vi.fn(),
}));

vi.mock('@/lib/ai/provider', () => ({
  callWithFallback: mocks.callWithFallback,
}));

vi.mock('@/lib/ratelimit', () => ({
  getClientId: () => mocks.getClientId(),
  rateLimit: mocks.rateLimit,
  detectSensitive: () => mocks.detectSensitive(),
}));

vi.mock('@/lib/ai-gate', () => ({
  enforceModelGate: (model: unknown) => mocks.enforceModelGate(model),
}));

vi.mock('@/lib/repos/subscriptions', () => ({
  getTokenUsage: mocks.getTokenUsage,
  getUserPlan: mocks.getUserPlan,
  tryConsumeDailyCall: mocks.tryConsumeDailyCall,
  tryConsumeDailyTokens: mocks.tryConsumeDailyTokens,
  tryConsumeTokens: mocks.tryConsumeTokens,
  maxOutputTokens: () => 2000,
}));

vi.mock('@/lib/data', () => ({
  dataGetUser: mocks.dataGetUser,
}));

import { POST } from '@/app/api/chain/route';

const mockCallWithFallback = mocks.callWithFallback;
const mockGetClientId = mocks.getClientId;
const mockRateLimit = mocks.rateLimit;
const mockDetectSensitive = mocks.detectSensitive;
const mockEnforceModelGate = mocks.enforceModelGate;
const mockTryConsumeDailyCall = mocks.tryConsumeDailyCall;
const mockTryConsumeDailyTokens = mocks.tryConsumeDailyTokens;
const mockTryConsumeTokens = mocks.tryConsumeTokens;
const mockGetTokenUsage = mocks.getTokenUsage;
const mockGetUserPlan = mocks.getUserPlan;
const mockDataGetUser = mocks.dataGetUser;

beforeEach(() => {
  vi.resetAllMocks();
  mockDetectSensitive.mockReturnValue([]);
  mockGetClientId.mockReturnValue('1.2.3.4');
  mockRateLimit.mockResolvedValue({ success: true, remaining: 19, resetInSec: 86400 });
  mockEnforceModelGate.mockResolvedValue({ model: 'gemini-flash' });
  mockDataGetUser.mockResolvedValue(null);
});

function makeReq(body: unknown, headers: Record<string, string> = {}): Request {
  return new Request('http://localhost/api/chain', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

function defaultSuccessResponse() {
  return {
    text: JSON.stringify({
      reasoning: 'This benefits from chaining because it has 3 distinct stages.',
      steps: [
        { index: 1, name: 'Research', description: 'Gather data', prompt: 'Research X' },
        { index: 2, name: 'Outline', description: 'Structure findings', prompt: 'Outline the findings' },
        { index: 3, name: 'Write', description: 'Produce final', prompt: 'Write the final answer' },
      ],
    }),
    inputTokens: 250,
    outputTokens: 480,
    model: 'gemini-flash',
  };
}

// --- Tests ---------------------------------------------------------------

describe('POST /api/chain', () => {
  it('1. anonymous: returns 200 with steps for a valid prompt', async () => {
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());

    const res = await POST(makeReq({ prompt: 'Write a market analysis for SaaS pricing' }) as never);
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.reasoning).toContain('benefits from chaining');
    expect(body.steps).toHaveLength(3);
    expect(body.steps[0].name).toBe('Research');
    expect(body.model).toBe('gemini-flash');
    expect(body.tokensUsed).toBe(730);
    // No token-usage headers for anonymous
    expect(res.headers.get('X-Token-Used')).toBeNull();
  });

  it('2. anonymous: applies IP rate limit before calling LLM', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetInSec: 86400 });
    const res = await POST(makeReq({ prompt: 'anything' }) as never);
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('rate_limited');
    expect(mockCallWithFallback).not.toHaveBeenCalled();
  });

  it('3. authenticated: consumes daily call + tokens and sets X-Token-* headers', async () => {
    mockDataGetUser.mockResolvedValue({ id: '42', email: 'p@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 1000, quota: 1_000_000, remaining: 999_000, resetAt: 'never',
      unlimited: false, exceeded: false, dailyExceeded: false,
      dailyTokensUsed: 0, dailyTokenCap: 100_000, dailyTokensResetAt: 'tomorrow',
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 5, limit: 300 });
    mockTryConsumeDailyTokens.mockResolvedValue({
      ok: true,
      usage: { dailyTokensUsed: 730, dailyTokenCap: 100_000, dailyTokensResetAt: 'tomorrow' },
    });
    mockTryConsumeTokens.mockResolvedValue({
      ok: true,
      usage: { used: 1730, quota: 1_000_000, remaining: 998_270, unlimited: false },
    });
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Token-Used')).toBe('1730');
    expect(res.headers.get('X-Token-Quota')).toBe('1000000');
    expect(res.headers.get('X-Token-Remaining')).toBe('998270');
    expect(res.headers.get('X-Token-Unlimited')).toBeNull();

    expect(mockTryConsumeDailyCall).toHaveBeenCalledWith(42, 'pro');
    expect(mockTryConsumeTokens).toHaveBeenCalledWith(42, 730);
  });

  it('4. authenticated: sets X-Token-Unlimited=1 for team plan', async () => {
    mockDataGetUser.mockResolvedValue({ id: '99', email: 't@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('team');
    mockGetTokenUsage.mockResolvedValue({
      used: 0, quota: 10_000_000, remaining: 10_000_000, resetAt: 'never',
      unlimited: true, exceeded: false, dailyExceeded: false,
      dailyTokensUsed: 0, dailyTokenCap: 1_000_000, dailyTokensResetAt: 'tomorrow',
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 1, limit: 2000 });
    mockTryConsumeDailyTokens.mockResolvedValue({
      ok: true,
      usage: { dailyTokensUsed: 730, dailyTokenCap: 1_000_000, dailyTokensResetAt: 'tomorrow' },
    });
    mockTryConsumeTokens.mockResolvedValue({
      ok: true,
      usage: { used: 730, quota: 10_000_000, remaining: 9_999_270, unlimited: true },
    });
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.headers.get('X-Token-Unlimited')).toBe('1');
  });

  it('5. authenticated: returns 429 when daily token limit exceeded', async () => {
    mockDataGetUser.mockResolvedValue({ id: '7', email: 'p@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 0, quota: 1_000_000, remaining: 1_000_000, resetAt: 'never',
      unlimited: false, exceeded: false, dailyExceeded: false,
      dailyTokensUsed: 99_500, dailyTokenCap: 100_000, dailyTokensResetAt: 'tomorrow',
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 1, limit: 300 });
    mockTryConsumeDailyTokens.mockResolvedValue({
      ok: false,
      usage: { dailyTokensUsed: 100_230, dailyTokenCap: 100_000, dailyTokensResetAt: 'tomorrow' },
    });
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('daily_token_limit_exceeded');
    expect(res.headers.get('Retry-After')).toBe('86400');
  });

  it('6. returns 429 when monthly token quota exceeded', async () => {
    mockDataGetUser.mockResolvedValue({ id: '7', email: 'p@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 1_000_000, quota: 1_000_000, remaining: 0, resetAt: '2030-01-01',
      unlimited: false, exceeded: true, dailyExceeded: false,
      dailyTokensUsed: 0, dailyTokenCap: 100_000, dailyTokensResetAt: 'tomorrow',
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 1, limit: 300 });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('token_quota_exceeded');
    expect(res.headers.get('Retry-After')).toBe('2592000');
    expect(body.upgradeUrl).toBe('/pricing');
  });

  it('7. returns 400 when prompt is missing', async () => {
    const res = await POST(makeReq({ language: 'en' }) as never);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('prompt_required');
  });

  it('8. returns 400 when prompt is empty/whitespace', async () => {
    const res = await POST(makeReq({ prompt: '   ' }) as never);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('prompt_required');
  });

  it('9. returns 400 when body is not valid JSON', async () => {
    const req = new Request('http://localhost/api/chain', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: 'not json{',
    });
    const res = await POST(req as never);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_json');
  });

  it('10. honors model gate (returns gate.response on lock)', async () => {
    mockEnforceModelGate.mockResolvedValue({
      response: new Response(JSON.stringify({ error: 'model_locked' }), { status: 403 }),
    });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('model_locked');
    expect(mockCallWithFallback).not.toHaveBeenCalled();
  });

  it('11. strips ```json fences from LLM output before parsing', async () => {
    mockCallWithFallback.mockResolvedValue({
      ...defaultSuccessResponse(),
      text: '```json\n{"reasoning":"x","steps":[{"index":1,"name":"a","description":"b","prompt":"c"}]}\n```',
    });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.reasoning).toBe('x');
    expect(body.steps).toHaveLength(1);
  });

  it('12. coerces missing/non-array `steps` to empty array', async () => {
    mockCallWithFallback.mockResolvedValue({
      ...defaultSuccessResponse(),
      text: JSON.stringify({ reasoning: 'r', steps: null }),
    });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(200);
    expect((await res.json()).steps).toEqual([]);
  });

  it('13. coerces missing `reasoning` to empty string', async () => {
    mockCallWithFallback.mockResolvedValue({
      ...defaultSuccessResponse(),
      text: JSON.stringify({ steps: [] }),
    });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect((await res.json()).reasoning).toBe('');
  });

  it('14. returns 502 when LLM throws', async () => {
    mockCallWithFallback.mockRejectedValue(new Error('all_providers_failed'));

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body.error).toBe('ai_failed');
    expect(body.message).toBe('all_providers_failed');
  });

  it('15. returns 502 when LLM returns malformed JSON', async () => {
    mockCallWithFallback.mockResolvedValue({
      ...defaultSuccessResponse(),
      text: 'not even close to json',
    });

    const res = await POST(makeReq({ prompt: 'chain me' }) as never);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('ai_failed');
  });

  it('16. defaults language to vi (builds Vietnamese system prompt)', async () => {
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());
    await POST(makeReq({ prompt: 'chain me' }) as never);

    const callArgs = mockCallWithFallback.mock.calls[0][0];
    expect(callArgs.system).toContain('Tiếng Việt');
  });

  it('17. uses English system prompt when language=en', async () => {
    mockCallWithFallback.mockResolvedValue(defaultSuccessResponse());
    await POST(makeReq({ prompt: 'chain me', language: 'en' }) as never);

    const callArgs = mockCallWithFallback.mock.calls[0][0];
    expect(callArgs.system).toContain('English');
    expect(callArgs.system).not.toContain('Tiếng Việt');
  });
});
