'use client';

/**
 * Client-side CSRF helper. Caches the token in-memory and refreshes
 * it 30s before expiry. Pass the returned object to fetch() headers.
 *
 * Usage:
 *   const csrf = await getCsrfHeaders('POST', '/api/foo');
 *   fetch('/api/foo', { method: 'POST', headers: { 'Content-Type': 'application/json', ...csrf } });
 */

const TTL_MS = 5 * 60 * 1000;
const SAFETY_MS = 30 * 1000;

interface CachedToken {
  token: string;
  expiresAt: number;
}

let cached: CachedToken | null = null;
let pending: Promise<Record<string, string>> | null = null;

function isSafeMethod(method: string): boolean {
  const m = method.toUpperCase();
  return m === 'GET' || m === 'HEAD' || m === 'OPTIONS';
}

export async function getCsrfHeaders(
  method: string,
): Promise<Record<string, string>> {
  if (isSafeMethod(method)) return {};
  // Cache hit (with safety margin so we don't send a token that
  // expires mid-request).
  if (cached && cached.expiresAt > Date.now() + SAFETY_MS) {
    return { 'X-CSRF-Token': cached.token };
  }
  // Coalesce concurrent fetches: if a refresh is already in flight,
  // share the same promise.
  if (pending) return pending;
  pending = (async () => {
    try {
      const r = await fetch('/api/csrf', { credentials: 'same-origin' });
      if (!r.ok) {
        throw new Error(`csrf_fetch_${r.status}`);
      }
      const { token, expiresAt } = (await r.json()) as { token: string; expiresAt: number };
      cached = { token, expiresAt };
      return { 'X-CSRF-Token': token };
    } finally {
      pending = null;
    }
  })();
  return pending;
}
