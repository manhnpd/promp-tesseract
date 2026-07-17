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
  it('parses URL-encoded query string', () => {
    expect(parseMomoQuery('orderId=abc&amount=100&resultCode=0'))
      .toEqual({ orderId: 'abc', amount: '100', resultCode: '0' });
  });

  it('parses a URLSearchParams instance', () => {
    expect(parseMomoQuery(new URLSearchParams('orderId=abc&amount=100')))
      .toEqual({ orderId: 'abc', amount: '100' });
  });

  it('parses a plain object (used for IPN JSON payloads)', () => {
    // The IPN route parses the JSON body into a string-only object
    // before calling verifyMomoSignature — this branch covers that path.
    // Before the Critical #3 fix, the IPN route passed the JSON string
    // here and URLSearchParams silently dropped every field.
    expect(
      parseMomoQuery({ orderId: 'abc', amount: '10000', resultCode: '0' }),
    ).toEqual({ orderId: 'abc', amount: '10000', resultCode: '0' });
  });

  it('drops null/undefined entries from object input', () => {
    expect(parseMomoQuery({ orderId: 'abc', amount: '100', extra: undefined }))
      .toEqual({ orderId: 'abc', amount: '100' });
  });
});

describe('verifyMomoSignature over a realistic IPN payload', () => {
  // Mirrors the JSON body MoMo actually posts to /api/payment/momo/ipn.
  // Confirms that signing + verifying an IPN-shaped payload works
  // end-to-end (so the Critical #3 fix can prove itself with a real-world
  // shape rather than just a key=value string).
  it('signs and verifies an IPN-shaped payload', () => {
    // signMomo() does NOT filter the signature key — if a `signature: ''`
    // entry is in the params, it gets hashed in. verifyMomoSignature()
    // strips `signature` before re-signing, so we must NOT include the
    // empty placeholder here. (Mirrors createMomoPayment which builds the
    // dict first, then sets `params.signature = signMomo(params, key)`.)
    const params = {
      partnerCode: 'MOMO',
      orderId: 'momo-listing-1-buyer-1-1234567890',
      requestId: 'req-1',
      amount: '100000',
      orderInfo: 'Test listing',
      orderType: 'momo_wallet',
      transId: 'trans-1',
      resultCode: '0',
      message: 'Success',
      payType: 'web',
      responseTime: '1700000000000',
      extraData: '',
    };
    const sig = signMomo(params, TEST_KEY);
    expect(verifyMomoSignature({ ...params, signature: sig }, TEST_KEY)).toBe(true);
    // Tamper detection still works on the IPN shape.
    expect(verifyMomoSignature({ ...params, signature: sig, amount: '999' }, TEST_KEY)).toBe(false);
  });
});