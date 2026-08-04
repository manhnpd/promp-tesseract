/**
 * Rate limiter. Uses Upstash Redis when configured, falls back to in-memory
 * Map (single-instance) so the app works out of the box without external setup.
 *
 * Phase A (sub-task #2): in production, a missing Upstash config logs a
 * one-time warning at boot and is reported as `degraded_in_prod` via
 * /api/health. We never hard-throw because the route handlers still need
 * to serve — the in-memory fallback keeps the app available while making
 * the misconfiguration visible.
 */

interface RateLimitOptions {
  /** Identifier — usually IP address */
  identifier: string;
  /** Maximum requests within the window */
  limit: number;
  /** Window length in seconds */
  windowSec: number;
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetInSec: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const memoryStore = new Map<string, Bucket>();

/** True iff both UPSTASH_REDIS_REST_URL and _TOKEN are set. */
export function isUpstashConfigured(): boolean {
  return !!process.env.UPSTASH_REDIS_REST_URL && !!process.env.UPSTASH_REDIS_REST_TOKEN;
}

/**
 * True iff we're in production but Upstash is not configured — i.e. the
 * rate limiter is silently falling back to per-instance in-memory storage.
 * Multi-instance deploys will then have inconsistent rate limits until
 * the env vars are set.
 */
let _prodDegradedWarned = false;
export function isRateLimitDegradedInProd(): boolean {
  return process.env.NODE_ENV === 'production' && !isUpstashConfigured();
}

function warnProdDegradedOnce(): void {
  if (_prodDegradedWarned) return;
  _prodDegradedWarned = true;
  console.warn(
    '[ratelimit] UPSTASH_REDIS_REST_URL/TOKEN not set in production. ' +
      'Falling back to per-instance in-memory rate limiting — limits will be ' +
      'inconsistent across Vercel function instances. Set the env vars in ' +
      'the Vercel dashboard to fix.',
  );
}

async function memoryLimit(
  identifier: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const now = Date.now();
  const existing = memoryStore.get(identifier);

  if (!existing || existing.resetAt < now) {
    memoryStore.set(identifier, { count: 1, resetAt: now + windowSec * 1000 });
    // Periodic cleanup
    if (memoryStore.size > 10_000) {
      for (const [k, v] of memoryStore) {
        if (v.resetAt < now) memoryStore.delete(k);
      }
    }
    return { success: true, remaining: limit - 1, resetInSec: windowSec };
  }

  existing.count += 1;
  const resetInSec = Math.max(0, Math.ceil((existing.resetAt - now) / 1000));
  const remaining = Math.max(0, limit - existing.count);
  return { success: existing.count <= limit, remaining, resetInSec };
}

async function upstashLimit(
  identifier: string,
  limit: number,
  windowSec: number,
): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    if (process.env.NODE_ENV === 'production') warnProdDegradedOnce();
    return memoryLimit(identifier, limit, windowSec);
  }

  const key = `ratelimit:${identifier}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  } as const;

  // INCR + EXPIRE atomically using a pipeline.
  const res = await fetch(`${url}/pipeline`, {
    method: 'POST',
    headers,
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, windowSec.toString(), 'NX'],
      ['TTL', key],
    ]),
  });

  if (!res.ok) return memoryLimit(identifier, limit, windowSec);
  const json = (await res.json()) as Array<{ result?: number | string }>;
  const count = Number(json[0]?.result ?? 0);
  const ttl = Number(json[2]?.result ?? windowSec);
  return {
    success: count <= limit,
    remaining: Math.max(0, limit - count),
    resetInSec: ttl,
  };
}

/**
 * Per-IP rate limiter. 10 requests / 24h by default (free tier friendly).
 */
export async function rateLimit(opts: RateLimitOptions): Promise<RateLimitResult> {
  return upstashLimit(opts.identifier, opts.limit, opts.windowSec);
}

/**
 * Extract a stable client identifier from the request headers.
 * Falls back to "unknown" if absent (in which case all requests share a bucket).
 */
export function getClientId(headers: Headers): string {
  const xff = headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  const realIp = headers.get('x-real-ip');
  if (realIp) return realIp;
  return 'unknown';
}

/**
 * Detect sensitive data that we should warn the user about.
 * This is non-blocking — the user can choose to continue.
 */
export interface SensitiveHit {
  type: 'api_key' | 'email' | 'private_key' | 'phone' | 'ssn';
  match: string;
  masked: string;
}

const PATTERNS: Array<{ type: SensitiveHit['type']; regex: RegExp }> = [
  { type: 'api_key', regex: /\b(sk-[A-Za-z0-9]{16,}|sk-ant-[A-Za-z0-9-]{16,}|gho_[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{30,})/g },
  { type: 'private_key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { type: 'email', regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  // High #7: VN mobile numbers like 0901-234-567, +84 901 234 567, landlines
  // 028-1234-5678 were missed by the old 3-3-4 split. Add a VN-specific
  // pattern (10-digit mobile / 11-digit with 0 prefix) plus the original
  // generic 3-3-4 fallback for international.
  { type: 'phone', regex: /(?:\+?84[\s.-]?)?0\d{2}[\s.-]?\d{3}[\s.-]?\d{3,4}\b|\+?\d{1,3}[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g },
  { type: 'ssn', regex: /\b\d{3}-\d{2}-\d{4}\b/g },
];

export function detectSensitive(text: string): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  for (const { type, regex } of PATTERNS) {
    const matches = text.match(regex);
    if (!matches) continue;
    for (const m of matches.slice(0, 3)) {
      hits.push({ type, match: m, masked: mask(m) });
    }
  }
  return hits;
}

function mask(s: string): string {
  if (s.length <= 8) return '••••';
  return s.slice(0, 4) + '••••' + s.slice(-4);
}
