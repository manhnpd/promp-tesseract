/**
 * Tests for the KV abstraction. Mock the underlying `fetch` calls so we can
 * exercise each backend without needing real credentials.
 *
 * Coverage:
 *   - get/set/incr/expire happy paths on Upstash, Vercel, Cloudflare
 *   - Backend selection via KV_BACKEND env (auto + explicit)
 *   - In-memory fallback when no backend is configured
 *   - Degraded fallback (network error → throws KvError; caller decides)
 *   - Reset helper clears memoized client
 *
 * We deliberately avoid importing the @vercel/kv package — `kv-vercel.ts`
 * catches the missing-module error and surfaces it as a KvError so the
 * test stays runnable without the SDK installed.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const originalEnv = { ...process.env };

interface FetchCall {
  url: string;
  // Keep this structurally typed — `RequestInit` isn't part of the ESLint
  // browser-globals set in this project, and we don't need its full shape.
  init?: { method?: string; headers?: Record<string, string>; body?: string };
}

function mockFetchSequence(responses: Array<(call: FetchCall) => Response>): { calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  let i = 0;
  const fn = vi.fn(async (input: string | URL, init?: FetchCall['init']): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    calls.push({ url, init });
    const responder = responses[i] ?? responses[responses.length - 1];
    i += 1;
    return responder({ url, init });
  });
  vi.stubGlobal('fetch', fn);
  return { calls };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status });
}

beforeEach(() => {
  // Wipe any KV-related env between tests so auto-detect has a clean slate.
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  delete process.env.CLOUDFLARE_ACCOUNT_ID;
  delete process.env.CLOUDFLARE_KV_NAMESPACE_ID;
  delete process.env.CLOUDFLARE_API_TOKEN;
  delete process.env.KV_BACKEND;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env = { ...originalEnv };
});

// =============================================================
// Upstash adapter
// =============================================================

describe('UpstashKvClient', () => {
  it('reports unconfigured when env vars are absent', async () => {
    const { buildKvClient, KvError } = await import('./index');
    expect(() => buildKvClient('upstash')).toThrow(KvError);
  });

  it('performs get / set / incr / expire', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token-abc';

    const { UpstashKvClient } = await import('./kv-upstash');
    const client = new UpstashKvClient();

    // get on a missing key — returns null
    {
      const { calls } = mockFetchSequence([
        () => jsonResponse({ result: null }),
      ]);
      const v = await client.get('missing');
      expect(v).toBeNull();
      expect(calls[0].url).toBe('https://upstash.example.com/get/missing');
      expect(calls[0].init?.method).toBe('GET');
      const headers = new Headers(calls[0].init?.headers);
      expect(headers.get('Authorization')).toBe('Bearer token-abc');
    }

    // get on a present key — returns parsed JSON
    {
      mockFetchSequence([
        () => jsonResponse({ result: JSON.stringify({ hello: 'world' }) }),
      ]);
      const v = await client.get<{ hello: string }>('present');
      expect(v).toEqual({ hello: 'world' });
    }

    // set with TTL — URL must include ?EX=60
    {
      const { calls } = mockFetchSequence([
        () => jsonResponse({ result: 'OK' }),
      ]);
      await client.set('k', { v: 1 }, 60);
      const url = calls[0].url;
      expect(url).toContain('/set/k/');
      expect(url).toContain('?EX=60');
      expect(url).toContain(encodeURIComponent(JSON.stringify({ v: 1 })));
    }

    // incr via pipeline — returns numeric result
    {
      mockFetchSequence([
        () => jsonResponse([{ result: 5 }]),
      ]);
      const v = await client.incr('counter');
      expect(v).toBe(5);
    }

    // expire — EXPIRE with NX
    {
      const { calls } = mockFetchSequence([
        () => jsonResponse([{ result: 1 }]),
      ]);
      await client.expire('counter', 120);
      const body = JSON.parse(String(calls[0].init?.body));
      expect(body).toEqual([['EXPIRE', 'counter', '120', 'NX']]);
    }

    expect(client.backend).toBe('upstash');
    expect(client.label).toBe('upstash.example.com');
  });

  it('healthy() returns true on a 200 ping, false on failure', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';

    const { UpstashKvClient } = await import('./kv-upstash');

    // Healthy
    {
      mockFetchSequence([() => jsonResponse({ result: 'PONG' })]);
      const c = new UpstashKvClient();
      expect(await c.healthy()).toBe(true);
    }

    // Unhealthy (500)
    {
      mockFetchSequence([() => new Response('boom', { status: 500 })]);
      const c = new UpstashKvClient();
      expect(await c.healthy()).toBe(false);
    }

    // Unconfigured
    {
      delete process.env.UPSTASH_REDIS_REST_URL;
      const c = new UpstashKvClient();
      expect(await c.healthy()).toBe(false);
    }
  });

  it('wraps fetch failures in KvError', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    mockFetchSequence([() => { throw new Error('network_down'); }]);

    const { UpstashKvClient } = await import('./kv-upstash');
    const { KvError } = await import('./kv-client');
    const c = new UpstashKvClient();
    await expect(c.get('k')).rejects.toBeInstanceOf(KvError);
  });
});

// =============================================================
// Vercel KV adapter
// =============================================================

describe('VercelKvClient', () => {
  it('reports unconfigured when env vars are absent', async () => {
    const { buildKvClient, KvError } = await import('./index');
    expect(() => buildKvClient('vercel')).toThrow(KvError);
  });

  it('surfaces a clear error when @vercel/kv is not installed', async () => {
    process.env.KV_REST_API_URL = 'https://kv.vercel.com';
    process.env.KV_REST_API_TOKEN = 'token';

    // Module resolution fails — ensure the loader path catches it.
    // vitest's default resolver will reject the bare specifier because
    // @vercel/kv is not a declared dependency. The adapter should still
    // throw a KvError wrapping the missing-module message.
    const { VercelKvClient } = await import('./kv-vercel');
    const { KvError } = await import('./kv-client');
    const c = new VercelKvClient();
    await expect(c.get('k')).rejects.toBeInstanceOf(KvError);
  });

  it('exposes backend + label metadata', async () => {
    process.env.KV_REST_API_URL = 'https://kv.vercel.com';
    process.env.KV_REST_API_TOKEN = 't';
    const { VercelKvClient } = await import('./kv-vercel');
    const c = new VercelKvClient();
    expect(c.backend).toBe('vercel');
    expect(c.label).toBe('vercel-kv:kv.vercel.com');
  });
});

// =============================================================
// Cloudflare KV adapter
// =============================================================

describe('CloudflareKvClient', () => {
  it('reports unconfigured when env vars are absent', async () => {
    const { buildKvClient, KvError } = await import('./index');
    expect(() => buildKvClient('cloudflare')).toThrow(KvError);
  });

  it('reads JSON values from a Cloudflare KV namespace', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct-123';
    process.env.CLOUDFLARE_KV_NAMESPACE_ID = 'ns-abcdef1234567890abcdef1234567890';
    process.env.CLOUDFLARE_API_TOKEN = 'tok';

    const { CloudflareKvClient } = await import('./kv-cloudflare');
    const c = new CloudflareKvClient();

    // healthy: 404 on sentinel key is considered healthy
    {
      mockFetchSequence([() => new Response('', { status: 404 })]);
      expect(await c.healthy()).toBe(true);
    }

    // get: 404 returns null
    {
      mockFetchSequence([() => new Response('', { status: 404 })]);
      expect(await c.get('missing')).toBeNull();
    }

    // get: 200 returns parsed JSON
    {
      mockFetchSequence([
        () => textResponse(JSON.stringify({ hello: 'world' })),
      ]);
      const v = await c.get<{ hello: string }>('present');
      expect(v).toEqual({ hello: 'world' });
    }

    // set with TTL — URL must include expiration_ttl
    {
      const { calls } = mockFetchSequence([
        () => jsonResponse({ success: true }),
      ]);
      await c.set('k', { v: 1 }, 30);
      expect(calls[0].init?.method).toBe('PUT');
      expect(calls[0].url).toContain('expiration_ttl=30');
      expect(calls[0].url).toContain(encodeURIComponent('k'));
      expect(calls[0].url).toContain('/accounts/acct-123/storage/kv/namespaces/ns-abcdef1234567890abcdef1234567890/values/');
    }

    // incr — read-modify-write under the hood
    {
      mockFetchSequence([
        () => textResponse('3'),
        () => jsonResponse({ success: true }),
      ]);
      const v = await c.incr('counter');
      expect(v).toBe(4);
    }

    expect(c.backend).toBe('cloudflare');
    expect(c.label).toMatch(/^cloudflare-kv:/);
  });

  it('wraps fetch failures in KvError', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'acct';
    process.env.CLOUDFLARE_KV_NAMESPACE_ID = 'ns';
    process.env.CLOUDFLARE_API_TOKEN = 'tok';
    mockFetchSequence([() => { throw new Error('cf_down'); }]);

    const { CloudflareKvClient } = await import('./kv-cloudflare');
    const { KvError } = await import('./kv-client');
    const c = new CloudflareKvClient();
    await expect(c.healthy()).resolves.toBe(false);
    await expect(c.get('k')).rejects.toBeInstanceOf(KvError);
  });
});

// =============================================================
// Memory backend
// =============================================================

describe('MemoryKvClient', () => {
  it('get/set/incr/expire work in-process', async () => {
    const { MemoryKvClient, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    const c = new MemoryKvClient();

    expect(await c.get('absent')).toBeNull();
    await c.set('k', { hello: 'world' }, 60);
    expect(await c.get('k')).toEqual({ hello: 'world' });

    expect(await c.incr('cnt')).toBe(1);
    expect(await c.incr('cnt')).toBe(2);

    await c.expire('cnt', 60);
    // After expire the key is still readable but with a fresh TTL.
    expect(await c.get('cnt')).toBe(2);

    expect(c.backend).toBe('memory');
    expect(c.healthy()).resolves.toBe(true);
  });

  it('respects TTL eviction on get', async () => {
    const { MemoryKvClient } = await import('./index');
    const c = new MemoryKvClient();
    await c.set('ttl-key', 'v', 0.01); // ~10ms
    await new Promise((r) => setTimeout(r, 30));
    expect(await c.get('ttl-key')).toBeNull();
  });
});

// =============================================================
// Factory + backend selection
// =============================================================

describe('getKv() factory + backend selection', () => {
  it('auto-selects upstash when both upstash + vercel are configured (back-compat)', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    process.env.KV_REST_API_URL = 'https://kv.vercel.com';
    process.env.KV_REST_API_TOKEN = 't';

    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    const { backend } = getKvWithBackend();
    expect(backend).toBe('upstash');
  });

  it('selects vercel when only Vercel is configured', async () => {
    process.env.KV_REST_API_URL = 'https://kv.vercel.com';
    process.env.KV_REST_API_TOKEN = 't';

    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    const { backend, client } = getKvWithBackend();
    expect(backend).toBe('vercel');
    expect(client.backend).toBe('vercel');
  });

  it('selects cloudflare when only CF is configured', async () => {
    process.env.CLOUDFLARE_ACCOUNT_ID = 'a';
    process.env.CLOUDFLARE_KV_NAMESPACE_ID = 'n';
    process.env.CLOUDFLARE_API_TOKEN = 't';

    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    expect(getKvWithBackend().backend).toBe('cloudflare');
  });

  it('falls back to memory when nothing is configured', async () => {
    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    expect(getKvWithBackend().backend).toBe('memory');
  });

  it('honours an explicit KV_BACKEND=memory override', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    process.env.KV_BACKEND = 'memory';

    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    expect(getKvWithBackend().backend).toBe('memory');
  });

  it('throws loudly when KV_BACKEND=upstash but env is missing', async () => {
    // Explicit KV_BACKEND is a user intent — failing fast at boot is
    // preferable to silently falling back to memory and masking the
    // misconfiguration from monitoring.
    process.env.KV_BACKEND = 'upstash';
    const { getKv, _resetKvForTests, KvError } = await import('./index');
    _resetKvForTests();
    expect(() => getKv()).toThrow(KvError);
  });

  it('logs and falls back to auto-detect for unknown KV_BACKEND values', async () => {
    process.env.KV_BACKEND = 'memcached';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { getKvWithBackend, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    // No remote env set → falls back to memory.
    expect(getKvWithBackend().backend).toBe('memory');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('memcached'));
  });

  it('memoizes the client so repeated calls return the same instance', async () => {
    const { getKv, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    const a = getKv();
    const b = getKv();
    expect(a).toBe(b);
  });

  it('_resetKvForTests clears the memoized client', async () => {
    const { getKv, _resetKvForTests } = await import('./index');
    const a = getKv();
    _resetKvForTests();
    const b = getKv();
    expect(a).not.toBe(b);
  });
});

// =============================================================
// Degraded fallback semantics
// =============================================================

describe('degraded fallback (network error → KvError → caller decides)', () => {
  it('cache.ts-style consumer: on KvError, falls back to memory for read', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example.com';
    process.env.UPSTASH_REDIS_REST_TOKEN = 't';
    mockFetchSequence([() => { throw new Error('upstash_unreachable'); }]);

    const { UpstashKvClient } = await import('./kv-upstash');
    const { MemoryKvClient, _resetKvForTests } = await import('./index');
    _resetKvForTests();
    const remote = new UpstashKvClient();
    const memory = new MemoryKvClient();
    await memory.set('k', 'memory-value', 60);

    let value: string | null = null;
    try {
      value = await remote.get<string>('k');
    } catch {
      value = await memory.get<string>('k');
    }
    expect(value).toBe('memory-value');
  });
});
