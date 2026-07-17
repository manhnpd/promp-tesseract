/**
 * CSRF protection via HMAC of (method + pathname + sessionId).
 *
 * See docs/superpowers/specs/2026-07-17-csrf-design.md.
 *
 * Stateless design: the token is a deterministic function of
 *   - method: POST / PUT / PATCH / DELETE
 *   - pathname: request pathname (no query string)
 *   - sessionId: pt_session cookie value
 *   - secret: SESSION_PASSWORD env var (same as iron-session)
 *
 * Client must:
 *   1. GET /api/csrf to obtain a token (or cache an earlier one).
 *   2. Send the token as `X-CSRF-Token` header on the state-changing request.
 *
 * Browser cross-origin protection: even if an attacker can read the
 * token (via XSS on the same origin), they cannot replay it from a
 * different origin because the browser SOP blocks reading the response
 * of /api/csrf from a cross-site script.
 */

import type { NextRequest } from 'next/server';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Paths that skip the CSRF check. Each entry is a prefix. */
const EXEMPT_PATHS = [
  '/api/auth/login',
  '/api/auth/signup',
  '/api/auth/forgot',
  '/api/auth/reset',
  '/api/auth/oauth/',
  '/api/csrf',
  '/api/stripe/webhook',
  '/api/cron/',
];

function getSecret(): string {
  return (
    process.env.SESSION_PASSWORD ??
    'dev-only-change-me-in-production-please-32chars-min!!'
  );
}

/**
 * Base64url-encode bytes (no padding). Web Crypto gives us raw bytes
 * via subtle.exportKey, but we use SubtleCrypto.sign with HMAC and
 * convert the result.
 */
function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  // btoa is available on Edge + Node 16+. Convert to URL-safe by stripping padding.
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(s: string): Uint8Array {
  const padded = s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '=');
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Cached HMAC key derived from SESSION_PASSWORD. */
let cachedKey: CryptoKey | null = null;
let cachedSecretHash = '';

async function getKey(secret: string): Promise<CryptoKey> {
  if (cachedKey && cachedSecretHash === secret) return cachedKey;
  const enc = new TextEncoder();
  cachedKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
  cachedSecretHash = secret;
  return cachedKey;
}

/**
 * Compute the CSRF token for a (session, pathname, method) triple.
 * Returns a base64url-encoded HMAC-SHA256 (~43 chars).
 */
export async function computeCsrfToken(
  sessionId: string,
  pathname: string,
  method: string,
): Promise<string> {
  if (!STATE_CHANGING.has(method.toUpperCase())) {
    // Same format as the verify input but for safe methods the token
    // is never checked. Returning a deterministic value keeps the
    // shape consistent.
  }
  const key = await getKey(getSecret());
  const enc = new TextEncoder();
  const data = enc.encode(`${method.toUpperCase()}:${pathname}:${sessionId}`);
  const sig = await crypto.subtle.sign('HMAC', key, data);
  return bytesToBase64Url(new Uint8Array(sig));
}

/** Constant-time string equality check. */
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export interface VerifyResult {
  ok: boolean;
  reason?: 'missing' | 'mismatch' | 'no_session';
}

/**
 * Verify a request's CSRF token. Returns `{ ok: true }` for safe
 * methods (GET/HEAD/OPTIONS), exempt paths, and matching tokens.
 */
export async function verifyCsrf(req: NextRequest): Promise<VerifyResult> {
  const method = req.method.toUpperCase();
  if (!STATE_CHANGING.has(method)) return { ok: true };
  const pathname = req.nextUrl.pathname;
  if (EXEMPT_PATHS.some((p) => pathname.startsWith(p))) return { ok: true };

  const token = req.headers.get('x-csrf-token');
  if (!token) return { ok: false, reason: 'missing' };
  const session = req.cookies.get('pt_session')?.value;
  if (!session) return { ok: false, reason: 'no_session' };

  const expected = await computeCsrfToken(session, pathname, method);
  if (!timingSafeEqualStr(token, expected)) {
    return { ok: false, reason: 'mismatch' };
  }
  return { ok: true };
}
