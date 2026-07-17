import { describe, it, expect } from 'vitest';
import { generateNonce, getNonceFromHeaders } from './nonce';

describe('nonce', () => {
  it('generates a 24-char base64 string', () => {
    const n = generateNonce();
    expect(n).toMatch(/^[A-Za-z0-9+/]{22}={0,2}$/);
  });

  it('produces unique values', () => {
    const set = new Set<string>();
    for (let i = 0; i < 200; i++) set.add(generateNonce());
    expect(set.size).toBe(200);
  });

  it('reads from a Headers-like object', () => {
    const headers = new Headers({ 'x-nonce': 'abc' });
    expect(getNonceFromHeaders(headers)).toBe('abc');
  });

  it('returns undefined when missing', () => {
    const headers = new Headers({});
    expect(getNonceFromHeaders(headers)).toBeUndefined();
  });
});
