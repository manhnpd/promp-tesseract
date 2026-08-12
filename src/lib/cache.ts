/**
 * Cache for repeated enhancements.
 *
 * Phase A (sub-task #2): Upstash Redis is required when NODE_ENV=production
 * so cache hits are shared across Vercel function instances. Dev / single-
 * instance setups fall back to the in-memory Map so the app stays
 * self-contained and prevents accidental double-billing on refreshes.
 *
 * Phase E4: the underlying backend is now abstracted behind `@/lib/kv`. The
 * default behaviour is unchanged (Upstash when configured, in-memory
 * otherwise), but operators can flip `KV_BACKEND=vercel|cloudflare|memory`
 * to migrate without touching code.
 *
 * The in-memory layer remains the source of truth for the "fast path"
 * even when a remote backend is configured — the remote is consulted for a
 * read first (cross-instance hits), then the local Map, then we write-
 * through to both on a miss. This avoids hammering the backend on the hot
 * path while still sharing cache state across instances.
 */

import { hashString } from './utils';
import { getKv, type KvClient } from './kv';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const store = new Map<string, CacheEntry>();
const TTL_MS = 1000 * 60 * 60 * 24; // 24h
const MAX_ENTRIES = 5000;

/**
 * Back-compat helper: returns true iff the active KV backend is Upstash
 * AND its env vars are set. Other backends (Vercel, Cloudflare) are
 * surfaced through `@/lib/kv` directly.
 *
 * @deprecated Prefer reading the active backend from `@/lib/kv`'s
 * `resolveKvBackendName()`. Kept for the existing `/api/health` payload
 * shape so monitoring doesn't break on a Vercel-KV migration.
 */
export function isUpstashConfigured(): boolean {
  return getKv().backend === 'upstash';
}

/**
 * True iff we're in production but no remote KV backend is configured —
 * the cache is silently falling back to per-instance in-memory storage.
 * Multi-instance deploys will then have inconsistent caches.
 */
let _prodDegradedWarned = false;
export function isCacheDegradedInProd(): boolean {
  if (process.env.NODE_ENV !== 'production') return false;
  const backend = getKv().backend;
  return backend === 'memory';
}

function warnProdDegradedOnce(): void {
  if (_prodDegradedWarned) return;
  _prodDegradedWarned = true;
  const backend = getKv().backend;
  console.warn(
    `[cache] KV_BACKEND=${backend} but no remote KV configured in production. ` +
      'Falling back to per-instance in-memory cache — repeated requests ' +
      'across regions/instances will miss the cache. Set the env vars in ' +
      'the Vercel dashboard to fix.',
  );
}

async function kvGet<T>(kv: KvClient, key: string): Promise<T | null> {
  // In-memory backend doesn't need a network round-trip — skip it.
  if (kv.backend === 'memory') return null;
  try {
    return await kv.get<T>(key);
  } catch {
    // Silent: in-memory layer still serves as the source of truth.
    return null;
  }
}

async function kvSet(kv: KvClient, key: string, value: unknown): Promise<void> {
  if (kv.backend === 'memory') return;
  // Fire-and-forget — never await the remote write so the caller stays
  // fast even if the backend is slow.
  void kv.set(key, value, Math.floor(TTL_MS / 1000)).catch(() => undefined);
}

/** Cache key = sha256(normalized-prompt + model + framework + granularity + language) */
export async function cacheKey(parts: {
  prompt: string;
  model: string;
  framework: string;
  granularity: string;
  language: string;
  outputFormat: string;
  persona: string;
}): Promise<string> {
  const normalized = parts.prompt.trim().toLowerCase();
  const seed = [normalized, parts.model, parts.framework, parts.granularity, parts.language, parts.outputFormat, parts.persona].join('|');
  return hashString(seed);
}

function memoryGet<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return entry.value as T;
}

function memorySet(key: string, value: unknown): void {
  if (store.size > MAX_ENTRIES) {
    const now = Date.now();
    for (const [k, v] of store) {
      if (v.expiresAt < now) store.delete(k);
    }
  }
  store.set(key, { value, expiresAt: Date.now() + TTL_MS });
}

/**
 * Read-through cache: remote KV first (cross-instance), then in-memory.
 * In production without a remote backend, logs a one-time warning and
 * serves from memory only.
 */
export async function getCached<T = unknown>(key: string): Promise<T | null> {
  if (isCacheDegradedInProd()) warnProdDegradedOnce();

  const kv = getKv();
  if (kv.backend !== 'memory') {
    const remote = await kvGet<T>(kv, key);
    if (remote !== null) {
      // Warm the local layer so subsequent reads in this instance skip
      // the network round-trip.
      memorySet(key, remote);
      return remote;
    }
  }

  return memoryGet<T>(key);
}

/**
 * Write-through cache: persists to both the KV backend (when configured)
 * and the in-memory Map so the next read in any instance sees the fresh
 * value.
 */
export async function setCached(key: string, value: unknown): Promise<void> {
  if (isCacheDegradedInProd()) warnProdDegradedOnce();

  memorySet(key, value);

  const kv = getKv();
  if (kv.backend !== 'memory') {
    void kvSet(kv, key, value);
  }
}
