import { describe, it, expect } from 'vitest';
import { computeCsrfToken, verifyCsrf } from './csrf';

// Minimal NextRequest-like mock for verifyCsrf.
function makeReq(opts: {
  method?: string;
  pathname?: string;
  token?: string | null;
  cookie?: string | null;
}): Parameters<typeof verifyCsrf>[0] {
  return {
    method: opts.method ?? 'POST',
    nextUrl: { pathname: opts.pathname ?? '/api/foo' } as URL,
    headers: new Headers(
      opts.token ? { 'x-csrf-token': opts.token } : {},
    ),
    cookies: {
      get: (name: string) =>
        name === 'pt_session' && opts.cookie
          ? { name: 'pt_session', value: opts.cookie }
          : undefined,
    } as unknown as Parameters<typeof verifyCsrf>[0]['cookies'],
  } as unknown as Parameters<typeof verifyCsrf>[0];
}

describe('computeCsrfToken', () => {
  it('is deterministic for the same input', async () => {
    const a = await computeCsrfToken('s1', '/api/foo', 'POST');
    const b = await computeCsrfToken('s1', '/api/foo', 'POST');
    expect(a).toBe(b);
  });

  it('returns base64url (no padding, ~43 chars)', async () => {
    const t = await computeCsrfToken('s1', '/api/foo', 'POST');
    expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('differs for different sessions', async () => {
    const a = await computeCsrfToken('s1', '/api/foo', 'POST');
    const b = await computeCsrfToken('s2', '/api/foo', 'POST');
    expect(a).not.toBe(b);
  });

  it('differs for different paths', async () => {
    const a = await computeCsrfToken('s1', '/api/foo', 'POST');
    const b = await computeCsrfToken('s1', '/api/bar', 'POST');
    expect(a).not.toBe(b);
  });

  it('differs for different methods', async () => {
    const a = await computeCsrfToken('s1', '/api/foo', 'POST');
    const b = await computeCsrfToken('s1', '/api/foo', 'PUT');
    expect(a).not.toBe(b);
  });
});

describe('verifyCsrf', () => {
  const session = 's1';
  const path = '/api/foo';
  let validToken = '';

  it('sets up a valid token', async () => {
    validToken = await computeCsrfToken(session, path, 'POST');
    expect(validToken).toBeTruthy();
  });

  it('returns ok for safe methods', async () => {
    for (const m of ['GET', 'HEAD', 'OPTIONS']) {
      const r = await verifyCsrf(makeReq({ method: m, cookie: session, token: validToken }));
      expect(r.ok).toBe(true);
    }
  });

  it('returns ok for matching token + session + path + method', async () => {
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, token: validToken, cookie: session }));
    expect(r.ok).toBe(true);
  });

  it('returns mismatch for wrong token', async () => {
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, token: 'wrong', cookie: session }));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('mismatch');
  });

  it('returns missing when no token', async () => {
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, cookie: session, token: null }));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('missing');
  });

  it('returns no_session when no session cookie', async () => {
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, token: validToken, cookie: null }));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('no_session');
  });

  it('returns mismatch for token from a different session', async () => {
    const otherToken = await computeCsrfToken('s2', path, 'POST');
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, token: otherToken, cookie: session }));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('mismatch');
  });

  it('returns mismatch for token from a different method', async () => {
    const putToken = await computeCsrfToken(session, path, 'PUT');
    const r = await verifyCsrf(makeReq({ method: 'POST', pathname: path, token: putToken, cookie: session }));
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('mismatch');
  });

  it('returns ok for exempt paths', async () => {
    for (const exempt of [
      '/api/auth/login',
      '/api/auth/signup',
      '/api/auth/oauth/google/callback',
      '/api/csrf',
      '/api/stripe/webhook',
      '/api/cron/daily',
    ]) {
      const r = await verifyCsrf(makeReq({ method: 'POST', pathname: exempt, cookie: session, token: null }));
      expect(r.ok).toBe(true);
    }
  });

  it('treats case-insensitive method correctly', async () => {
    const lower = await computeCsrfToken(session, path, 'post');
    const r = await verifyCsrf(makeReq({ method: 'post', pathname: path, token: lower, cookie: session }));
    expect(r.ok).toBe(true);
  });
});
