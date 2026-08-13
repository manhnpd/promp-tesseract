/**
 * Upstash Redis adapter. Wraps the Upstash REST API (GET /get/<key>,
 * POST /set/<key>/<value>?EX=<ttl>, POST /pipeline) using a Bearer token.
 *
 * Kept as a thin layer over fetch so the cache + ratelimit hot path stays
 * cheap. The in-memory fast path inside `src/lib/cache.ts` means we don't
 * pay a network round-trip on every read.
 *
 * Env vars: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`.
 */

import { asKvError, type KvBackendName, type KvClient } from './kv-client';

export const UPSTASH_BACKEND: KvBackendName = 'upstash';

interface UpstashCommand {
  result?: unknown;
  error?: string;
}

function isUpstashConfigured(): boolean {
  return !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
}

function upstashBase(): { url: string; token: string } {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    throw new Error('UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN not set');
  }
  return { url, token };
}

async function upstashCommand(command: [string, ...string[]]): Promise<UpstashCommand> {
  const { url, token } = upstashBase();
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify([command]),
  });
  if (!res.ok) {
    throw new Error(`upstash_http_${res.status}`);
  }
  const json = (await res.json()) as Array<UpstashCommand>;
  const entry = json[0];
  if (!entry) throw new Error('upstash_empty_response');
  if (entry.error) throw new Error(`upstash_${entry.error}`);
  return entry;
}

async function upstashSingle(
  method: 'GET' | 'POST',
  path: string,
): Promise<{ ok: boolean; body?: unknown }> {
  const { url, token } = upstashBase();
  const res = await fetch(`${url}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!res.ok) return { ok: false };
  try {
    return { ok: true, body: (await res.json()) as unknown };
  } catch {
    return { ok: false };
  }
}

export class UpstashKvClient implements KvClient {
  public readonly backend: KvBackendName = UPSTASH_BACKEND;
  public readonly label: string;

  constructor() {
    // Don't include the secret in the label; only the host (for diagnostics).
    const url = process.env.UPSTASH_REDIS_REST_URL ?? '';
    try {
      this.label = new URL(url).host;
    } catch {
      this.label = 'upstash:unknown';
    }
  }

  async healthy(): Promise<boolean> {
    if (!isUpstashConfigured()) return false;
    try {
      const res = await upstashSingle('GET', '/ping');
      return res.ok;
    } catch {
      return false;
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const res = await upstashSingle('GET', `/get/${encodeURIComponent(key)}`);
      if (!res.ok) return null;
      const body = res.body as { result?: string | null } | undefined;
      const raw = body?.result;
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async set(key: string, value: unknown, ttlSec?: number): Promise<void> {
    try {
      const payload = encodeURIComponent(JSON.stringify(value));
      const path = `/set/${encodeURIComponent(key)}/${payload}` +
        (typeof ttlSec === 'number' && ttlSec > 0 ? `?EX=${Math.floor(ttlSec)}` : '');
      const res = await upstashSingle('POST', path);
      if (!res.ok) throw new Error('upstash_set_failed');
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async incr(key: string): Promise<number> {
    try {
      const cmd = await upstashCommand(['INCR', key]);
      const n = Number(cmd.result ?? 0);
      if (!Number.isFinite(n)) throw new Error('upstash_incr_non_numeric');
      return n;
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async expire(key: string, ttlSec: number): Promise<void> {
    try {
      // NX = only set when no TTL is currently present; idempotent for the
      // rate-limiter "set TTL on the first hit" semantics.
      await upstashCommand(['EXPIRE', key, String(Math.floor(ttlSec)), 'NX']);
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }
}

export function isUpstashKvConfigured(): boolean {
  return isUpstashConfigured();
}