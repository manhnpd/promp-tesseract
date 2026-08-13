/**
 * Vercel KV adapter. Built on top of `@vercel/kv`, which itself is a thin
 * wrapper around Upstash Redis with Vercel-provided env vars
 * (`KV_URL`, `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `KV_REST_API_READ_ONLY_TOKEN`).
 *
 * The SDK is imported lazily so we don't crash in dev / local / test
 * environments where `@vercel/kv` is not installed and the env vars aren't
 * set. The cache + ratelimit callers always wrap reads/writes in try/catch
 * and fall back to memory, so a missing SDK at runtime is recoverable.
 *
 * Env vars (set automatically by Vercel when you provision KV):
 *   KV_REST_API_URL
 *   KV_REST_API_TOKEN
 */

import { asKvError, type KvBackendName, type KvClient } from './kv-client';

export const VERCEL_BACKEND: KvBackendName = 'vercel';

interface VercelKvLike {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number }): Promise<'OK' | unknown>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<0 | 1>;
  ping?(): Promise<'PONG' | unknown>;
}

export function isVercelKvConfigured(): boolean {
  return !!process.env.KV_REST_API_URL && !!process.env.KV_REST_API_TOKEN;
}

let _kv: VercelKvLike | null = null;
let _loadAttempted = false;
let _loadError: Error | null = null;

async function loadVercelKv(): Promise<VercelKvLike> {
  if (_kv) return _kv;
  if (_loadError) throw _loadError;
  if (_loadAttempted) {
    // Race: another caller is loading. Surface a sentinel error so we retry
    // on the next call rather than wedging into an infinite "loading" state.
    throw new Error('vercel_kv_load_pending');
  }
  _loadAttempted = true;
  try {
    // Dynamic import keeps the SDK off the cold-start path when the env
    // isn't set.
    //
    // @vercel/kv is an OPTIONAL dependency — Vercel installs it in the
    // deployment environment where KV is provisioned, but it's not in
    // package.json, so we resolve it through a runtime-constructed
    // Function to bypass the static type checker.
    const dynImport = new Function('spec', 'return import(spec)') as (s: string) => Promise<unknown>;
    let mod: { kv?: VercelKvLike } | null = null;
    try {
      mod = (await dynImport('@vercel/kv')) as { kv?: VercelKvLike };
    } catch (importErr) {
      try {
        mod = require('@vercel/kv');
      } catch (requireErr) {
        throw new Error(`@vercel/kv not installed (${(requireErr as Error).message}; import said: ${(importErr as Error).message})`);
      }
    }
    if (!mod?.kv) throw new Error('@vercel/kv export `kv` missing');
    _kv = mod.kv;
    return _kv;
  } catch (err) {
    _loadError = err instanceof Error ? err : new Error(String(err));
    throw _loadError;
  }
}

export class VercelKvClient implements KvClient {
  public readonly backend: KvBackendName = VERCEL_BACKEND;
  public readonly label: string;

  constructor() {
    const url = process.env.KV_REST_API_URL ?? '';
    try {
      this.label = `vercel-kv:${new URL(url).host}`;
    } catch {
      this.label = 'vercel-kv';
    }
  }

  async healthy(): Promise<boolean> {
    if (!isVercelKvConfigured()) return false;
    try {
      const kv = await loadVercelKv();
      if (kv.ping) {
        await kv.ping();
        return true;
      }
      // Fallback: round-trip a tiny key.
      await kv.set('__kv_health__', '1', { ex: 5 });
      const v = await kv.get<string>('__kv_health__');
      return v === '1';
    } catch {
      return false;
    }
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const kv = await loadVercelKv();
      return await kv.get<T>(key);
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async set(key: string, value: unknown, ttlSec?: number): Promise<void> {
    try {
      const kv = await loadVercelKv();
      const opts = typeof ttlSec === 'number' && ttlSec > 0 ? { ex: Math.floor(ttlSec) } : undefined;
      await kv.set(key, value, opts);
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async incr(key: string): Promise<number> {
    try {
      const kv = await loadVercelKv();
      return await kv.incr(key);
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }

  async expire(key: string, ttlSec: number): Promise<void> {
    try {
      const kv = await loadVercelKv();
      // Vercel KV's expire is "set TTL regardless" — equivalent to Upstash
      // EXPIRE without NX. For the rate-limit semantics ("TTL on first hit")
      // we want the NX behaviour, but the actual route handlers always
      // call expire *after* a freshly-created incr, so the key already has
      // no TTL and a plain EXPIRE is safe.
      await kv.expire(key, Math.floor(ttlSec));
    } catch (err) {
      throw asKvError(this.backend, err);
    }
  }
}
