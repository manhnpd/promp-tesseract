/**
 * In-memory KV adapter. Always available, no env vars needed. Used as the
 * last-resort fallback when no remote backend is configured (or when the
 * remote backend throws — callers should catch `KvError` and fall back to
 * the `memory` backend).
 *
 * Each instance gets its own Map, so multi-instance deploys will see
 * inconsistent rate limits + caches. That's the same trade-off the legacy
 * `cache.ts` / `ratelimit.ts` made before the KV abstraction.
 */

import { type KvBackendName, type KvClient } from './kv-client';

export const MEMORY_BACKEND: KvBackendName = 'memory';

interface MemoryEntry {
  value: unknown;
  expiresAt: number;
}

const store = new Map<string, MemoryEntry>();

function read(key: string): MemoryEntry | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    store.delete(key);
    return null;
  }
  return entry;
}

function pruneIfLarge(): void {
  if (store.size <= 10_000) return;
  const now = Date.now();
  for (const [k, v] of store) {
    if (v.expiresAt < now) store.delete(k);
  }
}

export class MemoryKvClient implements KvClient {
  public readonly backend: KvBackendName = MEMORY_BACKEND;
  public readonly label: string = 'memory:process-local';

  async healthy(): Promise<boolean> {
    return true;
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    const entry = read(key);
    return entry ? (entry.value as T) : null;
  }

  async set(key: string, value: unknown, ttlSec?: number): Promise<void> {
    const ttlMs = (typeof ttlSec === 'number' && ttlSec > 0 ? ttlSec : 24 * 60 * 60) * 1000;
    pruneIfLarge();
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
  }

  async incr(key: string): Promise<number> {
    const entry = read(key);
    const numeric = entry && typeof entry.value === 'number' ? entry.value : 0;
    const next = numeric + 1;
    // Mirror Upstash EXPIRE NX: keep the existing expiresAt if present,
    // otherwise default to a day so the key never lingers forever.
    const expiresAt = entry?.expiresAt ?? Date.now() + 24 * 60 * 60 * 1000;
    store.set(key, { value: next, expiresAt });
    return next;
  }

  async expire(key: string, ttlSec: number): Promise<void> {
    const entry = read(key);
    if (!entry) return;
    entry.expiresAt = Date.now() + ttlSec * 1000;
  }
}
