/**
 * Cloudflare KV adapter.
 *
 * Skeleton — wired to the Cloudflare REST API
 *   PUT    /accounts/{account_id}/storage/kv/namespaces/{ns_id}/values/{key}
 *   GET    /accounts/{account_id}/storage/kv/namespaces/{ns_id}/values/{key}
 *   DELETE /accounts/{account_id}/storage/kv/namespaces/{ns_id}/values/{key}
 *
 * Note that Cloudflare KV does NOT support atomic INCR — `incr` is
 * implemented client-side as a GET + add + PUT, which is racy on concurrent
 * requests. For our rate-limit use case the contention is per-IP so the
 * race window is small enough in practice. If a future caller needs strict
 * atomicity, swap this backend for Upstash or Vercel KV.
 *
 * Env vars:
 *   CLOUDFLARE_ACCOUNT_ID   — Cloudflare account ID
 *   CLOUDFLARE_KV_NAMESPACE_ID — KV namespace ID (created in dashboard)
 *   CLOUDFLARE_API_TOKEN    — scoped token with `Workers KV Storage:Edit`
 */

import { asKvError, type KvBackendName, type KvClient } from './kv-client';

export const CLOUDFLARE_BACKEND: KvBackendName = 'cloudflare';

export function isCloudflareKvConfigured(): boolean {
  return !!process.env.CLOUDFLARE_ACCOUNT_ID
    && !!process.env.CLOUDFLARE_KV_NAMESPACE_ID
    && !!process.env.CLOUDFLARE_API_TOKEN;
}

function cloudflareBase(): { account: string; namespace: string; token: string } {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const namespace = process.env.CLOUDFLARE_KV_NAMESPACE_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !namespace || !token) {
    throw new Error('CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_KV_NAMESPACE_ID / CLOUDFLARE_API_TOKEN not set');
  }
  return { account, namespace, token };
}

async function cfFetch(
  path: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<Response> {
  const { account, namespace, token } = cloudflareBase();
  const url = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}${path}`;
  return fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
}

export class CloudflareKvClient implements KvClient {
  public readonly backend: KvBackendName = CLOUDFLARE_BACKEND;
  public readonly label: string;

  constructor() {
    const ns = process.env.CLOUDFLARE_KV_NAMESPACE_ID ?? 'unknown';
    // Namespace IDs are 32-char hex — show last 6 chars for brevity.
    this.label = `cloudflare-kv:${ns.length > 6 ? `…${ns.slice(-6)}` : ns}`;
  }

  async healthy(): Promise<boolean> {
    if (!isCloudflareKvConfigured()) return false;
    try {
      // Listing keys is expensive — use a HEAD-style probe by reading a
      // well-known sentinel key. We don't care if it's present or missing,
      // only that the auth + URL resolve.
      const res = await cfFetch(`/values/__kv_health__`);
      // 200 (hit) or 404 (miss) both indicate a healthy backend.
      return res.status === 200 || res.status === 404;
    } catch {
      return false;
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const res = await cfFetch(`/values/${encodeURIComponent(key)}`);
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`cloudflare_http_${res.status}`);
      const text = await res.text();
      try {
        return JSON.parse(text) as T;
      } catch {
        // Treat non-JSON payloads as raw strings.
        return text as unknown as T;
      }
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async set(key: string, value: unknown, ttlSec?: number): Promise<void> {
    try {
      const url = new URL(
        `https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}` +
          `/storage/kv/namespaces/${process.env.CLOUDFLARE_KV_NAMESPACE_ID}` +
          `/values/${encodeURIComponent(key)}`,
      );
      if (typeof ttlSec === 'number' && ttlSec > 0) {
        // CF KV uses `expiration_ttl` as a relative TTL in seconds.
        url.searchParams.set('expiration_ttl', String(Math.floor(ttlSec)));
      }
      const { account, namespace, token } = cloudflareBase();
      const res = await fetch(url.toString(), {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(value),
      });
      if (!res.ok) {
        // Re-check the base; if the env is gone the request will 404 because
        // the URL above substituted in missing placeholders. Surface a clearer
        // error in that case.
        if (!account || !namespace) throw new Error('cloudflare_env_missing');
        throw new Error(`cloudflare_http_${res.status}`);
      }
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async incr(key: string): Promise<number> {
    // CF KV has no atomic INCR. Read-modify-write under contention is racy
    // but acceptable for our per-IP rate limiter (single-writer per key).
    try {
      const current = await this.get<number>(key);
      const next = (typeof current === 'number' ? current : 0) + 1;
      // Use a long-lived TTL — rate-limiter sets a tighter expire right after.
      await this.set(key, next, 60 * 60 * 24);
      return next;
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async expire(key: string, ttlSec: number): Promise<void> {
    // CF KV stores TTL inline at write time. There's no standalone EXPIRE —
    // re-write the value with the new TTL.
    try {
      const current = await this.get<unknown>(key);
      if (current === null) return;
      await this.set(key, current, ttlSec);
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }
}
