import { describe, it, expect } from 'vitest';
import { signMomo, verifyMomoSignature, momoResultStatus, parseMomoQuery } from '@/lib/payment/momo';

const TEST_KEY = 'TEST_MOMO_SECRET';

describe('signMomo + verifyMomoSignature', () => {
  it('signs and verifies a simple request', () => {
    const params = {
      accessKey: 'AK001',
      amount: '100000',
      orderId: 'order-1',
      orderInfo: 'Test',
      partnerCode: 'MOMO',
      requestId: 'req-1',
      requestType: 'captureWallet',
    };
    const sig = signMomo(params, TEST_KEY);
    expect(sig).toMatch(/^[a-f0-9]{64}$/); // SHA-256 hex
    expect(verifyMomoSignature({ ...params, signature: sig }, TEST_KEY)).toBe(true);
  });

  it('rejects tampered params', () => {
    const params = { accessKey: 'AK', amount: '100', orderId: 'a' };
    const sig = signMomo(params, TEST_KEY);
    expect(verifyMomoSignature({ ...params, amount: '999', signature: sig }, TEST_KEY)).toBe(false);
  });

  it('rejects different secret', () => {
    const params = { accessKey: 'AK' };
    const sig = signMomo(params, TEST_KEY);
    expect(verifyMomoSignature({ ...params, signature: sig }, 'OTHER')).toBe(false);
  });

  it('sorts keys alphabetically when signing', () => {
    const sorted = { z: '1', a: '2', m: '3' };
    const sig = signMomo(sorted, TEST_KEY);
    // If sort were broken, signing { a, m, z } vs { z, a, m } would produce different sigs
    const unsorted = { a: '2', m: '3', z: '1' };
    const sig2 = signMomo(unsorted, TEST_KEY);
    expect(sig).toBe(sig2);
  });
});

describe('momoResultStatus', () => {
  it('maps 0 to succeeded', () => {
    expect(momoResultStatus(0).status).toBe('succeeded');
  });
  it('maps 7001 to failed (user cancelled)', () => {
    expect(momoResultStatus(7001).status).toBe('failed');
  });
  it('maps 1006 to failed (declined)', () => {
    expect(momoResultStatus(1006).status).toBe('failed');
  });
  it('maps 7000 to pending (awaiting user confirm)', () => {
    expect(momoResultStatus(7000).status).toBe('pending');
  });
  it('treats unknown codes as pending', () => {
    expect(momoResultStatus(undefined).status).toBe('pending');
  });
});

describe('parseMomoQuery', () => {
  it('parses query string', () => {
    expect(parseMomoQuery('orderId=abc&amount=100&resultCode=0'))
      .toEqual({ orderId: 'abc', amount: '100', resultCode: '0' });
  });
});