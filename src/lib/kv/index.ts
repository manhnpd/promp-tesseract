/**
 * KV backend factory. The single entry point used by `cache.ts` and
 * `ratelimit.ts` to obtain a configured `KvClient`.
 *
 * Selection rules (read at first use, then memoized):
 *   1. `KV_BACKEND=memory` → in-process Map. Useful for tests and as a
 *      hard override to bypass any remote backend.
 *   2. `KV_BACKEND=upstash` → require `UPSTASH_REDIS_REST_URL` + `_TOKEN`.
 *   3. `KV_BACKEND=vercel` → require `KV_REST_API_URL` + `KV_REST_API_TOKEN`.
 *   4. `KV_BACKEND=cloudflare` → require `CLOUDFLARE_ACCOUNT_ID` +
 *      `CLOUDFLARE_KV_NAMESPACE_ID` + `CLOUDFLARE_API_TOKEN`.
 *   5. Unset / unknown → legacy behaviour: try Upstash first, then Vercel,
 *      then Cloudflare, then fall back to in-memory. Existing deploys that
 *      only set `UPSTASH_*` continue to work without any env change.
 *
 * If the explicitly requested backend is missing its env vars, we throw
 * loudly via `KvError` — unlike the silent fallback in the previous code,
 * because an explicit `KV_BACKEND` value is a clear user intent.
 */

import {
  type KvBackendName,
  type KvClient,
  KvError,
} from './kv-client';
import { MemoryKvClient, MEMORY_BACKEND } from './kv-memory';
import {
  UpstashKvClient,
  isUpstashKvConfigured,
  UPSTASH_BACKEND,
} from './kv-upstash';
import {
  VercelKvClient,
  isVercelKvConfigured,
  VERCEL_BACKEND,
} from './kv-vercel';
import {
  CloudflareKvClient,
  isCloudflareKvConfigured,
  CLOUDFLARE_BACKEND,
} from './kv-cloudflare';

export {
  type KvBackendName,
  type KvClient,
  KvError,
  MemoryKvClient,
  MEMORY_BACKEND,
  UpstashKvClient,
  UPSTASH_BACKEND,
  VercelKvClient,
  VERCEL_BACKEND,
  CloudflareKvClient,
  CLOUDFLARE_BACKEND,
};

export function resolveKvBackendName(): KvBackendName {
  const explicit = (process.env.KV_BACKEND ?? '').trim().toLowerCase();
  if (explicit) {
    switch (explicit) {
      case 'memory':
      case 'upstash':
      case 'vercel':
      case 'cloudflare':
        return explicit as KvBackendName;
      default:
        // Unknown explicit value — fall through to auto-detect but warn.
        console.warn(`[kv] Unknown KV_BACKEND="${explicit}". Falling back to auto-detect.`);
    }
  }
  // Auto-detect: prefer the original Upstash backend so existing deploys
  // are not affected. Order is intentional.
  if (isUpstashKvConfigured()) return UPSTASH_BACKEND;
  if (isVercelKvConfigured()) return VERCEL_BACKEND;
  if (isCloudflareKvConfigured()) return CLOUDFLARE_BACKEND;
  return 'memory';
}

/**
 * Build a fresh `KvClient` for the given backend. Used both by
 * `getKv()` (memoized) and by the migration script (`scripts/migrate-to-vercel-kv.ts`)
 * which deliberately bypasses the memoized client so the source and target
 * backends are independent.
 */
export function buildKvClient(backend: KvBackendName): KvClient {
  switch (backend) {
    case 'memory':
      return new MemoryKvClient();
    case 'upstash':
      if (!isUpstashKvConfigured()) {
        throw new KvError('upstash', 'UPSTASH_REDIS_REST_URL/TOKEN not set');
      }
      return new UpstashKvClient();
    case 'vercel':
      if (!isVercelKvConfigured()) {
        throw new KvError('vercel', 'KV_REST_API_URL/TOKEN not set');
      }
      return new VercelKvClient();
    case 'cloudflare':
      if (!isCloudflareKvConfigured()) {
        throw new KvError('cloudflare', 'CLOUDFLARE_ACCOUNT_ID/KV_NAMESPACE_ID/API_TOKEN not set');
      }
      return new CloudflareKvClient();
    default: {
      const exhaustive: never = backend;
      throw new KvError('memory', `Unknown backend ${exhaustive as string}`);
    }
  }
}

let _memoized: { backend: KvBackendName; client: KvClient } | null = null;

/**
 * Resolve the active KV backend and return a memoized client. Subsequent
 * calls within the same process always return the same instance — useful
 * for the in-memory backend which keeps state in a module-scoped Map.
 */
export function getKv(): KvClient {
  if (_memoized) return _memoized.client;
  const backend = resolveKvBackendName();
  const client = buildKvClient(backend);
  _memoized = { backend, client };
  return client;
}

/** Same as `getKv` but also returns the resolved backend name. */
export function getKvWithBackend(): { backend: KvBackendName; client: KvClient } {
  if (_memoized) return _memoized;
  const backend = resolveKvBackendName();
  const client = buildKvClient(backend);
  _memoized = { backend, client };
  return _memoized;
}

/**
 * Test-only: forget the memoized client so subsequent calls re-resolve
 * against the current process.env. Production code should never need this.
 */
export function _resetKvForTests(): void {
  _memoized = null;
}
