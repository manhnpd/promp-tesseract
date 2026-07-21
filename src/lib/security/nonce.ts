/**
 * Per-request CSP nonce.
 *
 * Used by src/proxy.ts (Next.js 16 renamed the old `middleware`
 * convention to `proxy` — same behavior, runs on Node.js by default).
 * We use Web Crypto API so the helper also works on the Edge runtime
 * in case proxy is later opted back into edge.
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

/** Read the nonce from a Headers object (set by proxy.ts). */
export function getNonceFromHeaders(headers: Headers): string | undefined {
  return headers.get('x-nonce') ?? undefined;
}
