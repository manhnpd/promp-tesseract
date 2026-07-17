/**
 * Per-request CSP nonce.
 *
 * Used by src/middleware.ts to (1) generate a 16-byte random nonce
 * per request, (2) include it in the CSP header, and (3) set it as
 * `x-nonce` so server components (e.g. app/layout.tsx) can read it
 * and pass to inline <script> tags.
 *
 * 16 bytes = 128 bits of entropy, base64-encoded = 24 chars
 * (no padding, URL-safe alphabet by default for `randomBytes`).
 */
import { randomBytes } from 'node:crypto';

/** Generate a fresh nonce. Result is 24 base64 chars. */
export function generateNonce(): string {
  return randomBytes(16).toString('base64');
}

/** Read the nonce from a Headers object (set by middleware). */
export function getNonceFromHeaders(headers: Headers): string | undefined {
  return headers.get('x-nonce') ?? undefined;
}
