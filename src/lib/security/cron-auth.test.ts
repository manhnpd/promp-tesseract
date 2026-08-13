import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { requireCronAuth } from './cron-auth';

// Mutable copies — `process.env.NODE_ENV` and `process.env.CRON_SECRET` are
// typed as readonly in this TS config, but `requireCronAuth` reads them
// lazily and accepts an env bag, so a plain object works for tests.
const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
const ORIGINAL_CRON_SECRET = process.env.CRON_SECRET;
const ENV: Record<string, string | undefined> = {
  NODE_ENV: process.env.NODE_ENV,
  CRON_SECRET: process.env.CRON_SECRET,
};

function makeReq(opts: { bearer?: string | null } = {}): Parameters<typeof requireCronAuth>[0] {
  const headers = new Headers();
  if (opts.bearer !== null && opts.bearer !== undefined) {
    headers.set('authorization', opts.bearer);
  }
  return { headers } as unknown as Parameters<typeof requireCronAuth>[0];
}

describe('requireCronAuth', () => {
  beforeEach(() => {
    ENV.NODE_ENV = undefined;
    ENV.CRON_SECRET = undefined;
  });

  afterEach(() => {
    ENV.NODE_ENV = ORIGINAL_NODE_ENV;
    ENV.CRON_SECRET = ORIGINAL_CRON_SECRET;
  });

  it('returns null (allow) in dev when CRON_SECRET is unset and no header', () => {
    ENV.NODE_ENV = 'development';
    expect(requireCronAuth(makeReq({ bearer: null }), ENV)).toBeNull();
  });

  it('returns null (allow) in test when CRON_SECRET is unset', () => {
    ENV.NODE_ENV = 'test';
    expect(requireCronAuth(makeReq({ bearer: null }), ENV)).toBeNull();
  });

  it('returns 503 server_misconfigured in production when CRON_SECRET is unset', () => {
    ENV.NODE_ENV = 'production';
    const result = requireCronAuth(makeReq({ bearer: null }), ENV);
    expect(result).not.toBeNull();
    expect(result!.status).toBe(503);
  });

  it('returns 503 even with a valid Bearer header in production when CRON_SECRET is unset', () => {
    ENV.NODE_ENV = 'production';
    // Header is irrelevant when the server itself is misconfigured —
    // we refuse to serve, not to authenticate.
    const result = requireCronAuth(makeReq({ bearer: 'Bearer whatever' }), ENV);
    expect(result).not.toBeNull();
    expect(result!.status).toBe(503);
  });

  it('returns 401 in production with CRON_SECRET set but no header', () => {
    ENV.NODE_ENV = 'production';
    ENV.CRON_SECRET = 'topsecret';
    const result = requireCronAuth(makeReq({ bearer: null }), ENV);
    expect(result).not.toBeNull();
    expect(result!.status).toBe(401);
  });

  it('returns 401 in production with wrong Bearer', () => {
    ENV.NODE_ENV = 'production';
    ENV.CRON_SECRET = 'topsecret';
    const result = requireCronAuth(makeReq({ bearer: 'Bearer wrong-value' }), ENV);
    expect(result).not.toBeNull();
    expect(result!.status).toBe(401);
  });

  it('returns null (allow) in production with correct Bearer', () => {
    ENV.NODE_ENV = 'production';
    ENV.CRON_SECRET = 'topsecret';
    expect(requireCronAuth(makeReq({ bearer: 'Bearer topsecret' }), ENV)).toBeNull();
  });

  it('returns null (allow) in dev with CRON_SECRET set + correct Bearer', () => {
    ENV.NODE_ENV = 'development';
    ENV.CRON_SECRET = 'topsecret';
    expect(requireCronAuth(makeReq({ bearer: 'Bearer topsecret' }), ENV)).toBeNull();
  });

  it('returns 401 in dev with CRON_SECRET set + wrong Bearer (always enforced when set)', () => {
    ENV.NODE_ENV = 'development';
    ENV.CRON_SECRET = 'topsecret';
    const result = requireCronAuth(makeReq({ bearer: 'Bearer wrong' }), ENV);
    expect(result).not.toBeNull();
    expect(result!.status).toBe(401);
  });

  it('accepts a raw secret (no Bearer prefix)', () => {
    ENV.NODE_ENV = 'production';
    ENV.CRON_SECRET = 'rawsecret';
    expect(requireCronAuth(makeReq({ bearer: 'rawsecret' }), ENV)).toBeNull();
  });
});
