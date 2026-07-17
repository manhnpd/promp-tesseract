/**
 * Rate limit policy for middleware.
 *
 * Maps request paths to "buckets" (limit + window), then delegates
 * to the primitive rate limiter in @/lib/ratelimit (which handles
 * the Upstash + in-memory backend choice).
 *
 * See docs/superpowers/specs/2026-07-17-middleware-hardening-design.md
 * §6 for the full design.
 */
import { rateLimit, getClientId, type RateLimitResult } from '@/lib/ratelimit';

export type RateLimitBucket =
  | 'enhance-anon'
  | 'enhance-auth'
  | 'auth-attempt'
  | 'api-general';

export interface BucketConfig {
  /** Regex or function matching the path. */
  match: (_pathname: string) => boolean;
  /** Limit value. */
  limit: number;
  /** Window length in seconds. */
  windowSec: number;
  /** Human-readable bucket name. */
  bucket: RateLimitBucket;
}

export const BUCKETS: BucketConfig[] = [
  {
    bucket: 'enhance-anon',
    match: (p) => /^\/api\/(enhance|refine|image-enhance)(\/|$)/.test(p),
    limit: 15,
    windowSec: 60 * 60 * 24, // 1 day
  },
  {
    bucket: 'auth-attempt',
    match: (p) => /^\/api\/auth\/(login|signup|forgot|reset)(\/|$)/.test(p),
    limit: 5,
    windowSec: 60, // 1 minute
  },
  // High #9: exempt gateway webhooks + cron from the rate limiter.
  // - Stripe webhook: gateways retry on non-2xx, so 429ing them causes
  //   infinite retry loops.
  // - Payment-gateway IPNs (VNPay / MoMo / SePay): same — non-2xx retries.
  // - Cron: Vercel cron worker fires from a fixed IP at unpredictable times;
  //   if the bucket were shared with /api/* user traffic, the cron could
  //   trip itself, or user traffic could eat the cron slot.
  // - OAuth callback: provider servers don't carry session cookies, but
  //   rate-limiting their IP would lock out legitimate users.
  // These return null from bucketFor() so checkLimit() no-ops.
  {
    bucket: 'api-general',
    match: (p) =>
      /^\/api\//.test(p) &&
      !/^\/api\/(stripe\/webhook|payment\/(vnpay|momo|sepay)\/(ipn|webhook|return)|cron\/|auth\/oauth\/)/.test(p),
    limit: 60,
    windowSec: 60, // 1 minute
  },
];

/**
 * Find the first bucket matching the path. Returns null if no bucket
 * matches (caller decides whether to skip the limit or apply a default).
 */
export function bucketFor(pathname: string): BucketConfig | null {
  return BUCKETS.find((b) => b.match(pathname)) ?? null;
}

export interface CheckLimitInput {
  pathname: string;
  headers: Headers;
}

export interface CheckLimitResult {
  ok: boolean;
  bucket: RateLimitBucket | null;
  limit?: number;
  remaining?: number;
  resetAt?: number;
  retryAfter?: number;
}

const TEST_BYPASS_HEADER = 'x-test-bypass-ratelimit';

async function rateLimitIdentifier(pathname: string, headers: Headers): Promise<string> {
  if (/^\/api\/v1\/enhance(\/|$)/.test(pathname)) {
    const headerKey = headers.get('x-api-key')?.trim();
    const authorization = headers.get('authorization') ?? '';
    const bearerKey = authorization.match(/^Bearer\s+(po_live_[A-Za-z0-9_-]+)$/)?.[1];
    const apiKey = headerKey || bearerKey;

    if (apiKey) {
      // Never put a raw credential in Redis or the in-memory bucket map.
      const digest = await globalThis.crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(apiKey),
      );
      const hash = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');
      return `api-key:${hash}`;
    }
  }

  return `ip:${getClientId(headers)}`;
}

/**
 * Check rate limit for a request. Returns the bucket that matched
 * (or null) and whether the request is allowed.
 *
 * If `X-Test-Bypass-RateLimit: 1` is set AND NODE_ENV is not
 * production, the check is skipped (E2E test path).
 */
export async function checkLimit(input: CheckLimitInput): Promise<CheckLimitResult> {
  const bucket = bucketFor(input.pathname);
  if (!bucket) return { ok: true, bucket: null };

  // E2E test bypass (dev only).
  if (process.env.NODE_ENV !== 'production') {
    if (input.headers.get(TEST_BYPASS_HEADER) === '1') {
      return { ok: true, bucket: bucket.bucket, limit: bucket.limit, remaining: bucket.limit };
    }
  }

  const clientId = await rateLimitIdentifier(input.pathname, input.headers);
  const key = `rl:${clientId}:${bucket.bucket}`;

  // Adapt the primitive to our key.
  const result: RateLimitResult = await rateLimit({
    identifier: key,
    limit: bucket.limit,
    windowSec: bucket.windowSec,
  });

  return {
    ok: result.success,
    bucket: bucket.bucket,
    limit: bucket.limit,
    remaining: result.remaining,
    resetAt: Math.floor(Date.now() / 1000) + result.resetInSec,
    retryAfter: result.success ? undefined : result.resetInSec,
  };
}
