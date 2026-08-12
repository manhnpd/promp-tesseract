/**
 * Tests for /api/enhance/stream — the SSE variant of the core
 * enhance route.
 *
 * The pipeline collaborator (dataGetUser, enforceModelGate, etc.) is
 * the same as the buffered route. The streaming-specific concerns are:
 *
 *   1. SSE event format (meta/chunk/done/error events).
 *   2. Cache HIT path emits the full response as a single chunk + done.
 *   3. Token consumption happens at end-of-stream, not per chunk.
 *   4. Fallback chain when the primary provider's stream errors.
 *
 * The AI SDKs are mocked at the @/lib/ai/stream layer — no real LLM
 * call runs in CI.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ─── Mocks ────────────────────────────────────────────────────────────
const {
  mockDataGetUser,
  mockEnforceModelGate,
  mockStreamWithFallback,
  mockGetCached,
  mockSetCached,
  mockGetClientId,
  mockRateLimit,
  mockDetectSensitive,
  mockGetUserPlan,
  mockGetTokenUsage,
  mockTryConsumeDailyCall,
  mockTryConsumeDailyTokens,
  mockTryConsumeTokens,
  mockBuildSystem,
  mockBuildUser,
  mockParseResponse,
} = vi.hoisted(() => {
  return {
    mockDataGetUser: vi.fn(),
    mockEnforceModelGate: vi.fn(),
    mockStreamWithFallback: vi.fn(),
    mockGetCached: vi.fn(),
    mockSetCached: vi.fn(),
    mockGetClientId: vi.fn(() => 'ip-1.2.3.4'),
    mockRateLimit: vi.fn(),
    mockDetectSensitive: vi.fn(() => [] as Array<{ type: string; match: string; masked: string }>),
    mockGetUserPlan: vi.fn(),
    mockGetTokenUsage: vi.fn(),
    mockTryConsumeDailyCall: vi.fn(),
    mockTryConsumeDailyTokens: vi.fn(),
    mockTryConsumeTokens: vi.fn(),
    mockBuildSystem: vi.fn(() => 'SYSTEM_PROMPT'),
    mockBuildUser: vi.fn((p: string) => `USER_${p}`),
    mockParseResponse: vi.fn(),
  };
});

vi.mock('@/lib/data', () => ({ dataGetUser: () => mockDataGetUser() }));

vi.mock('@/lib/ai-gate', () => ({ enforceModelGate: mockEnforceModelGate }));

vi.mock('@/lib/ai/stream', () => ({
  streamWithFallback: (opts: { onChunk?: (_chunk: string) => void }) =>
    mockStreamWithFallback(opts),
}));

vi.mock('@/lib/cache', () => ({
  cacheKey: () => 'mocked-key',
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

// ─── Helpers ──────────────────────────────────────────────────────────
import { POST } from '@/app/api/enhance/stream/route';
import { mockNextRequest } from '@/test-utils/webhook';

function makeReq(body: unknown, headers: Record<string, string> = {}): Request {
  return mockNextRequest({ json: body, headers, method: 'POST' }) as unknown as Request;
}

/** Decode an SSE stream into a list of `{event, data}` events. */
async function decodeSse(res: Response): Promise<Array<{ event: string; data: unknown }>> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  const events: Array<{ event: string; data: unknown }> = [];
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const block = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of block.split('\n')) {
        if (!line || line.startsWith(':')) continue;
        const colon = line.indexOf(':');
        if (colon === -1) continue;
        const field = line.slice(0, colon);
        const value = line.slice(colon + 1).trimStart();
        if (field === 'event') eventName = value;
        else if (field === 'data') dataLines.push(value);
      }
      if (dataLines.length) {
        events.push({ event: eventName, data: JSON.parse(dataLines.join('\n')) });
      }
    }
  }
  return events;
}

// ─── Tests ────────────────────────────────────────────────────────────

describe('POST /api/enhance/stream', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDataGetUser.mockResolvedValue(null);
    mockEnforceModelGate.mockResolvedValue({ model: 'gemini-flash' });
    mockRateLimit.mockResolvedValue({
      success: true,
      remaining: 14,
      resetInSec: 86400,
    });
    mockDetectSensitive.mockReturnValue([]);
    mockGetCached.mockResolvedValue(null);
    mockBuildUser.mockImplementation((p: string) => `USER_${p}`);
    mockParseResponse.mockReturnValue({
      enhanced: 'final enhanced prompt',
      changes: [{ what: 'role', why: 'clarity' }],
      quality: { clarity: 85, specificity: 80, completeness: 75, structure: 90, effectiveness: 88 },
    });
  });

  it('emits meta + chunk events per token, then a done event with the full response', async () => {
    // Mock streamWithFallback to invoke onChunk three times with
    // progressive text, then return a final result.
    mockStreamWithFallback.mockImplementation(async (opts: { onChunk?: (c: string) => void }) => {
      if (opts.onChunk) {
        opts.onChunk('{');
        opts.onChunk('"enhanced":');
        opts.onChunk('"final"}');
      }
      return {
        text: '{"enhanced":"final"}',
        inputTokens: 5,
        outputTokens: 10,
        model: 'gemini-flash',
      };
    });

    const req = makeReq({ prompt: 'hello', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');
    expect(res.headers.get('X-Cache')).toBe('MISS');

    const events = await decodeSse(res as unknown as Response);
    // First event is the meta.
    expect(events[0].event).toBe('meta');
    expect((events[0].data as { cached?: boolean }).cached).toBe(false);
    // Then three chunks.
    expect(events.slice(1, 4).map((e) => e.event)).toEqual(['chunk', 'chunk', 'chunk']);
    expect(events[1].data).toEqual({ text: '{' });
    expect(events[2].data).toEqual({ text: '"enhanced":' });
    expect(events[3].data).toEqual({ text: '"final"}' });
    // Last event is done with the full response payload.
    const done = events[events.length - 1];
    expect(done.event).toBe('done');
    const fullDone = done.data as {
      full: { enhanced: string; tokensUsed: number; model: string };
      tokens: number;
      model: string;
      cached: boolean;
    };
    expect(fullDone.cached).toBe(false);
    expect(fullDone.tokens).toBe(15);
    expect(fullDone.model).toBe('gemini-flash');
    expect(fullDone.full.enhanced).toBe('final enhanced prompt');

    // Final result was written to the cache.
    expect(mockSetCached).toHaveBeenCalledWith('mocked-key', expect.objectContaining({ enhanced: 'final enhanced prompt' }));
  });

  it('cache HIT: emits the cached payload as a single chunk + done, no LLM call', async () => {
    mockGetCached.mockResolvedValue({
      original: 'cached prompt',
      enhanced: 'cached answer',
      changes: [{ what: 'role', why: 'clarity' }],
      quality: { clarity: 85, specificity: 80, completeness: 75, structure: 90, effectiveness: 88 },
      model: 'gemini-flash',
      tokensUsed: 7,
      framework: 'auto',
      createdAt: '2026-08-13T00:00:00Z',
    });

    const req = makeReq({ prompt: 'cached prompt', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Cache')).toBe('HIT');
    // The streaming layer must NOT be called on a cache hit.
    expect(mockStreamWithFallback).not.toHaveBeenCalled();

    const events = await decodeSse(res as unknown as Response);
    expect(events.map((e) => e.event)).toEqual(['meta', 'chunk', 'done']);
    const done = events[events.length - 1];
    expect(done.event).toBe('done');
    expect((done.data as { cached: boolean }).cached).toBe(true);
  });

  it('authenticated: token consumption happens at end-of-stream, not per chunk', async () => {
    mockDataGetUser.mockResolvedValue({ id: '42', email: 'pro@x.com', name: null });
    mockGetUserPlan.mockResolvedValue('pro');
    mockGetTokenUsage.mockResolvedValue({
      used: 100, quota: 1_000_000, remaining: 999_900,
      resetAt: '2026-09-01T00:00:00Z',
      unlimited: false, exceeded: false,
      dailyTokensUsed: 0, dailyTokenCap: 500_000,
      dailyTokensRemaining: 500_000, dailyTokensResetAt: '2026-08-14T00:00:00Z',
      dailyExceeded: false,
    });
    mockTryConsumeDailyCall.mockResolvedValue({ ok: true, used: 1, limit: 300 });
    mockTryConsumeDailyTokens.mockResolvedValue({
      ok: true,
      usage: {
        used: 130, quota: 1_000_000, remaining: 999_870,
        resetAt: '2026-09-01T00:00:00Z',
        unlimited: false, exceeded: false,
        dailyTokensUsed: 30, dailyTokenCap: 500_000,
        dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-14T00:00:00Z',
        dailyExceeded: false,
      },
    });
    mockTryConsumeTokens.mockResolvedValue({
      ok: true,
      usage: {
        used: 130, quota: 1_000_000, remaining: 999_870,
        resetAt: '2026-09-01T00:00:00Z',
        unlimited: false, exceeded: false,
        dailyTokensUsed: 30, dailyTokenCap: 500_000,
        dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-14T00:00:00Z',
        dailyExceeded: false,
      },
    });

    // Track call order: streamWithFallback finishes BEFORE tryConsumeTokens.
    const calls: string[] = [];
    mockStreamWithFallback.mockImplementation(async (opts: { onChunk?: (c: string) => void }) => {
      calls.push('stream');
      if (opts.onChunk) {
        opts.onChunk('chunk-1');
        opts.onChunk('chunk-2');
      }
      return {
        text: 'chunk-1chunk-2',
        inputTokens: 5,
        outputTokens: 10,
        model: 'gemini-flash',
      };
    });
    mockTryConsumeDailyTokens.mockImplementation(async () => {
      calls.push('daily');
      return {
        ok: true,
        usage: {
          used: 130, quota: 1_000_000, remaining: 999_870,
          resetAt: '2026-09-01T00:00:00Z', unlimited: false, exceeded: false,
          dailyTokensUsed: 30, dailyTokenCap: 500_000,
          dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-14T00:00:00Z',
          dailyExceeded: false,
        },
      };
    });
    mockTryConsumeTokens.mockImplementation(async () => {
      calls.push('consume');
      return {
        ok: true,
        usage: {
          used: 130, quota: 1_000_000, remaining: 999_870,
          resetAt: '2026-09-01T00:00:00Z', unlimited: false, exceeded: false,
          dailyTokensUsed: 30, dailyTokenCap: 500_000,
          dailyTokensRemaining: 499_970, dailyTokensResetAt: '2026-08-14T00:00:00Z',
          dailyExceeded: false,
        },
      };
    });

    const req = makeReq({ prompt: 'authed', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    const events = await decodeSse(res as unknown as Response);

    // Stream called once, then daily + consume called exactly once each.
    expect(mockStreamWithFallback).toHaveBeenCalledTimes(1);
    expect(mockTryConsumeDailyTokens).toHaveBeenCalledTimes(1);
    expect(mockTryConsumeTokens).toHaveBeenCalledTimes(1);
    // Order: stream completes BEFORE token consumption.
    expect(calls).toEqual(['stream', 'daily', 'consume']);

    // The done event was emitted last.
    expect(events[events.length - 1].event).toBe('done');
  });

  it('fallback chain: when streamWithFallback succeeds after internal fallback, emits meta + chunk + done', async () => {
    // The provider-fallback loop lives inside streamWithFallback (not
    // in the route), so the route only sees one call. Simulate that
    // the layer recovered from a transient error and emitted one
    // chunk before returning.
    mockStreamWithFallback.mockReset();
    mockStreamWithFallback.mockImplementation(
      async (opts: { onChunk?: (c: string) => void }) => {
        if (opts.onChunk) opts.onChunk('recovered');
        return {
          text: 'recovered',
          inputTokens: 5,
          outputTokens: 5,
          model: 'gemini-flash',
        };
      },
    );

    const req = makeReq({ prompt: 'retry', model: 'claude-haiku' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(200);
    // Route called the streaming layer exactly once (the layer
    // handles its own fallback internally).
    expect(mockStreamWithFallback).toHaveBeenCalledTimes(1);

    const events = await decodeSse(res as unknown as Response);
    expect(events.map((e) => e.event)).toEqual(['meta', 'chunk', 'done']);
    expect((events[events.length - 1].data as { full: { enhanced: string } }).full.enhanced).toBe(
      'final enhanced prompt',
    );
  });

  it('emits an error SSE event when the LLM fails and all fallbacks are exhausted', async () => {
    // First call (and only call) of streamWithFallback rejects.
    mockStreamWithFallback.mockReset();
    mockStreamWithFallback.mockRejectedValue(new Error('All AI providers failed'));

    const req = makeReq({ prompt: 'broken', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(200); // SSE always 200 — error is in the event payload
    expect(res.headers.get('Content-Type')).toContain('text/event-stream');

    const events = await decodeSse(res as unknown as Response);
    // meta + error. No done event.
    expect(events.map((e) => e.event)).toEqual(['meta', 'error']);
    const errEvt = events.find((e) => e.event === 'error');
    expect((errEvt!.data as { message: string }).message).toMatch(/ai_failed/);
    // No setCached on failure path.
    expect(mockSetCached).not.toHaveBeenCalled();
  });

  it('rejects anonymous requests when rate-limited with a 429 JSON (no SSE)', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetInSec: 3600 });
    const req = makeReq({ prompt: 'rate', model: 'gemini-flash' });
    const res = await POST(req as unknown as Parameters<typeof POST>[0]);
    expect(res.status).toBe(429);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    // No SSE on this path.
    expect(res.headers.get('Content-Type')).not.toContain('text/event-stream');
    expect(mockStreamWithFallback).not.toHaveBeenCalled();
  });
});