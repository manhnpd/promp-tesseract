/**
 * Cache for repeated enhancements.
 *
 * Phase A (sub-task #2): Upstash Redis is required when NODE_ENV=production
 * so cache hits are shared across Vercel function instances. Dev / single-
 * instance setups fall back to the in-memory Map so the app stays
 * self-contained and prevents accidental double-billing on refreshes.
 *
 * The in-memory layer remains the source of truth for the "fast path"
 * even when Upstash is configured — Upstash is consulted for a read first
 * (cross-instance hits), then the local Map, then we write-through to both
 * on a miss. This avoids hammering Upstash on the hot path while still
 * sharing cache state across instances.
 */

import { hashString } from './utils';

interface CacheEntry {
  value: unknown;
  expiresAt: number;
}

const store = new Map<string, CacheEntry>();
const TTL_MS = 1000 * 60 * 60 * 24; // 24h
const MAX_ENTRIES = 5000;

/** True iff both UPSTASH_REDIS_REST_URL and _TOKEN are set. */
export function isUpstashConfigured(): boolean {
  return !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
}

/**
 * True iff we're in production but Upstash is not configured — i.e. the
 * cache is silently falling back to per-instance in-memory storage.
 * Multi-instance deploys will then have inconsistent caches until the
 * env vars are set.
 */
let _prodDegradedWarned = false;
export function isCacheDegradedInProd(): boolean {
  return process.env.NODE_ENV === 'production' && !isUpstashConfigured();
}

function warnProdDegradedOnce(): void {
  if (_prodDegradedWarned) return;
  _prodDegradedWarned = true;
  console.warn(
    '[cache] UPSTASH_REDIS_REST_URL/TOKEN not set in production. ' +
      'Falling back to per-instance in-memory cache — repeated requests ' +
      'across regions/instances will miss the cache. Set the env vars in ' +
      'the Vercel dashboard to fix.',
  );
}

async function upstashGet<T>(key: string): Promise<T | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string | null };
    if (!json.result) return null;
    return JSON.parse(json.result) as T;
  } catch {
    // Silent: in-memory layer still serves as the source of truth.
    return null;
  }
}

async function upstashSet(key: string, value: unknown): Promise<void> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return;

  try {
    const ttlSec = Math.floor(TTL_MS / 1000);
    const payload = encodeURIComponent(JSON.stringify(value));
    await fetch(
      `${url}/set/${encodeURIComponent(key)}/${payload}?EX=${ttlSec}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      },
    );
  } catch {
    // Silent: write-through failures don't break the local layer.
  }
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
 * Read-through cache: Upstash first (cross-instance), then in-memory.
 * In production without Upstash, logs a one-time warning and serves from
 * memory only.
 */
export async function getCached<T = unknown>(key: string): Promise<T | null> {
  if (isCacheDegradedInProd()) warnProdDegradedOnce();

  if (isUpstashConfigured()) {
    const remote = await upstashGet<T>(key);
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
 * Write-through cache: persists to both Upstash (when configured) and the
 * in-memory Map so the next read in any instance sees the fresh value.
 */
export async function setCached(key: string, value: unknown): Promise<void> {
  if (isCacheDegradedInProd()) warnProdDegradedOnce();

  memorySet(key, value);

  if (isUpstashConfigured()) {
    // Fire-and-forget — never await the remote write so the caller stays
    // fast even if Upstash is slow.
    void upstashSet(key, value);
  }
}
