/**
 * Key-value backend abstraction.
 *
 * Phase E4: as monthly traffic crosses ~1M requests the cost of a managed
 * Redis (Upstash) becomes non-trivial. The migration plan calls for swapping
 * Upstash for an edge KV (Vercel KV or Cloudflare KV) without touching any
 * call sites — the cache (`src/lib/cache.ts`) and rate limiter
 * (`src/lib/ratelimit.ts`) keep their public APIs unchanged, and the
 * `KV_BACKEND` env var flips the active implementation at boot.
 *
 * The interface here is intentionally minimal: just enough for the two
 * existing consumers (`get`/`set` for cache reads, `incr`/`expire` for
 * rate-limiter counters). Backends that can't provide a primitive (e.g. a
 * pure KV without atomic INCR) implement it client-side over the primitive
 * they do have.
 *
 * Adding a new backend:
 *   1. Implement `KvClient` below (or extend `BaseKvClient` for a pure KV
 *      that lacks atomic incr/expire).
 *   2. Register the env-detection predicate in `index.ts` under
 *      `backendFactories`.
 *   3. Set `KV_BACKEND=<your-key>` in `.env` to enable.
 *
 * The contract is intentionally conservative — every method may throw
 * `KvError` on backend errors. Callers (`cache.ts` / `ratelimit.ts`) catch
 * and fall back to the in-memory layer so a transient backend outage never
 * breaks the request path.
 */

export type KvBackendName = 'upstash' | 'vercel' | 'cloudflare' | 'memory';

/** Subset of the cache key namespace used by rate-limit counters. */
export interface KvClient {
  /** Backend identifier — surfaced in /api/health for monitoring. */
  readonly backend: KvBackendName;

  /** Free-form label (host id, region, dataset name) for diagnostics. */
  readonly label: string;

  /** True iff the backend is reachable right now (cheap self-check). */
  healthy(): Promise<boolean>;

  /** Fetch a JSON-encoded value. Returns `null` when missing. */
  get<T = unknown>(key: string): Promise<T | null>;

  /** Write a JSON-encoded value with an optional TTL (seconds). */
  set(key: string, value: unknown, ttlSec?: number): Promise<void>;

  /** Atomic increment, returning the new value. */
  incr(key: string): Promise<number>;

  /** Set a TTL on an existing key (no-op when the key is absent). */
  expire(key: string, ttlSec: number): Promise<void>;
}

/** Domain error thrown by KV backends — kept distinct from generic Error
 *  so callers can decide whether to retry, log, or fall back to memory. */
export class KvError extends Error {
  public readonly backend: KvBackendName;
  public readonly cause?: unknown;

  constructor(backend: KvBackendName, message: string, cause?: unknown) {
    super(`[${backend}] ${message}`);
    this.name = 'KvError';
    this.backend = backend;
    this.cause = cause;
  }
}

/** Helper: convert an arbitrary thrown value into a `KvError`. */
export function asKvError(backend: KvBackendName, err: unknown): KvError {
  if (err instanceof KvError) return err;
  const message = err instanceof Error ? err.message : String(err);
  return new KvError(backend, message, err);
}
