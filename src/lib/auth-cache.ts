/**
 * Per-process auth result cache.
 *
 * Wraps the iron-session + validateSession + findUserById path that fires
 * on every request touching a Server Component. Without this cache, the
 * home page alone issues 2+ DB round-trips per visit just to decide who
 * the user is — one of which the same `getCurrentUser()` call has already
 * made a moment earlier in the request.
 *
 * Cache key = the iron-session `pt_session` cookie value (the session id
 * the server stored). Two requests from the same browser share the key
 * and therefore the cached result.
 *
 * TTL = 30s. Long enough to absorb a page's worth of components
 * (Header, layout banners, the page body) all re-asking, short enough
 * that a logout / role change feels near-instant.
 *
 * Eviction: a simple `setInterval` sweeps expired entries every minute.
 * Bounded by a hard cap (`MAX_ENTRIES = 5000`) that drops the oldest
 * insertion on overflow — this protects against an attacker spamming
 * random session cookies to balloon memory. The cap is generous enough
 * for legitimate traffic (5k unique sessions per process).
 *
 * `server-only` so we can't accidentally pull this into a client bundle.
 *
 * The cache is generic on `T` so callers can cache whichever shape they
 * need (the `User` row from `@/lib/auth` or the slimmer `HeaderUser`
 * shape used by the marketing `Header` component) without an extra
 * conversion step on the hot path.
 */

import 'server-only';

const TTL_MS = 30_000;
const SWEEP_INTERVAL_MS = 60_000;
const MAX_ENTRIES = 5_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  insertedAt: number;
}

const cache = new Map<string, CacheEntry<unknown>>();

// Sweep periodically. We hold the timer ref so we can clear it in tests
// (vitest's afterAll) and avoid leaking handles during hot reloads.
let sweepTimer: ReturnType<typeof setInterval> | null = null;

function ensureSweeper(): void {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(key);
    }
  }, SWEEP_INTERVAL_MS);
  // Don't keep the process alive just for the sweeper.
  if (typeof sweepTimer === 'object' && sweepTimer && 'unref' in sweepTimer) {
    (sweepTimer as { unref: () => void }).unref();
  }
}

function pruneIfOverCapacity(): void {
  if (cache.size <= MAX_ENTRIES) return;
  // Drop the oldest entries first. Map iteration is in insertion order.
  const overflow = cache.size - MAX_ENTRIES;
  let removed = 0;
  for (const key of cache.keys()) {
    if (removed >= overflow) break;
    cache.delete(key);
    removed += 1;
  }
}

/**
 * Read the cached value for `sessionId`, or compute it via `loader` and
 * store the result. `loader` must be cheap-to-expensive: it's only
 * invoked on a cache miss.
 */
export async function getCachedForSession<T>(
  sessionId: string | null,
  loader: () => Promise<T>,
): Promise<T> {
  if (!sessionId) return loader();
  ensureSweeper();

  const now = Date.now();
  const cached = cache.get(sessionId) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const value = await loader();
  cache.set(sessionId, {
    value: value as unknown,
    expiresAt: now + TTL_MS,
    insertedAt: now,
  });
  pruneIfOverCapacity();
  return value;
}

/**
 * Clear the entire cache. Useful for tests and for the rare path that
 * mutates the user record (logout, role change) and needs the next
 * request to see the fresh result.
 */
export function clearAuthCache(): void {
  cache.clear();
}

/** Test-only: stop the sweep timer. Exported so vitest afterAll can call it. */
export function _stopAuthCacheSweeper(): void {
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }
}
