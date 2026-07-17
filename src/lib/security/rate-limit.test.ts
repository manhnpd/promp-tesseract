import { describe, it, expect, beforeEach } from 'vitest';
import { BUCKETS, bucketFor, checkLimit } from './rate-limit';

describe('rate-limit policy', () => {
  it('bucketFor matches enhance endpoints', () => {
    expect(bucketFor('/api/enhance')?.bucket).toBe('enhance-anon');
    expect(bucketFor('/api/refine')?.bucket).toBe('enhance-anon');
    expect(bucketFor('/api/image-enhance')?.bucket).toBe('enhance-anon');
  });

  it('bucketFor matches auth attempts', () => {
    expect(bucketFor('/api/auth/login')?.bucket).toBe('auth-attempt');
    expect(bucketFor('/api/auth/signup')?.bucket).toBe('auth-attempt');
    expect(bucketFor('/api/auth/forgot')?.bucket).toBe('auth-attempt');
    expect(bucketFor('/api/auth/reset')?.bucket).toBe('auth-attempt');
  });

  it('bucketFor matches other api as api-general', () => {
    expect(bucketFor('/api/ai/metadata')?.bucket).toBe('api-general');
    expect(bucketFor('/api/v1/keys/list')?.bucket).toBe('api-general');
  });

  it('bucketFor returns null for non-api paths', () => {
    expect(bucketFor('/')).toBeNull();
    expect(bucketFor('/dashboard')).toBeNull();
    expect(bucketFor('/_next/image')).toBeNull();
  });

  it('respects sub-paths', () => {
    expect(bucketFor('/api/auth/login/callback')?.bucket).toBe('auth-attempt');
  });

  it('every bucket has a positive limit and window', () => {
    for (const b of BUCKETS) {
      expect(b.limit).toBeGreaterThan(0);
      expect(b.windowSec).toBeGreaterThan(0);
    }
  });
});

describe('checkLimit (in-memory backend)', () => {
  beforeEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  it('returns ok on first request for a new key', async () => {
    const headers = new Headers({ 'x-forwarded-for': '10.0.0.1' });
    const r = await checkLimit({ pathname: '/api/auth/login', headers });
    expect(r.ok).toBe(true);
    expect(r.bucket).toBe('auth-attempt');
    expect(r.remaining).toBe(4); // 5 - 1
  });

  it('denies after the limit is exceeded', async () => {
    const headers = new Headers({ 'x-forwarded-for': '10.0.0.2' });
    for (let i = 0; i < 5; i++) {
      const r = await checkLimit({ pathname: '/api/auth/login', headers });
      expect(r.ok).toBe(true);
    }
    const sixth = await checkLimit({ pathname: '/api/auth/login', headers });
    expect(sixth.ok).toBe(false);
    expect(sixth.retryAfter).toBeGreaterThan(0);
  });

  it('separate IPs have separate buckets', async () => {
    const h1 = new Headers({ 'x-forwarded-for': '10.0.0.3' });
    const h2 = new Headers({ 'x-forwarded-for': '10.0.0.4' });
    for (let i = 0; i < 5; i++) await checkLimit({ pathname: '/api/auth/login', headers: h1 });
    const r = await checkLimit({ pathname: '/api/auth/login', headers: h2 });
    expect(r.ok).toBe(true);
  });

  it('uses separate per-key buckets for the public v1 enhance API', async () => {
    const first = await checkLimit({
      pathname: '/api/v1/enhance',
      headers: new Headers({
        'x-api-key': 'po_live_rate_limit_test_a',
        'x-forwarded-for': '10.0.0.30',
      }),
    });
    const second = await checkLimit({
      pathname: '/api/v1/enhance',
      headers: new Headers({
        'x-api-key': 'po_live_rate_limit_test_b',
        'x-forwarded-for': '10.0.0.30',
      }),
    });

    expect(first.bucket).toBe('api-general');
    expect(first.remaining).toBe(59);
    expect(second.remaining).toBe(59);
  });

  it('different buckets have separate counters', async () => {
    const headers = new Headers({ 'x-forwarded-for': '10.0.0.5' });
    for (let i = 0; i < 5; i++) await checkLimit({ pathname: '/api/auth/login', headers });
    const enhance = await checkLimit({ pathname: '/api/enhance', headers });
    expect(enhance.ok).toBe(true);
  });

  it('returns ok for paths with no matching bucket', async () => {
    const headers = new Headers({});
    const r = await checkLimit({ pathname: '/some/page', headers });
    expect(r.ok).toBe(true);
    expect(r.bucket).toBeNull();
  });
});
