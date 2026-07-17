/**
 * Per-request CSP nonce.
 *
 * Used by src/middleware.ts (which runs on the Edge runtime, so we
 * use Web Crypto API instead of `node:crypto`).
 *
 * 16 bytes = 128 bits of entropy, base64-encoded.
 */

/** Generate a fresh nonce. Result is 24 base64 chars. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  // Convert to base64 without padding.
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/=+$/, '');
}

/** Read the nonce from a Headers object (set by middleware). */
export function getNonceFromHeaders(headers: Headers): string | undefined {
  return headers.get('x-nonce') ?? undefined;
}
