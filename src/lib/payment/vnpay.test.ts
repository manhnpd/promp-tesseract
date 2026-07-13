import { describe, it, expect } from 'vitest';
import { signVnpay, verifyVnpaySignature, vnpayResponseStatus, parseVnpayQuery } from '@/lib/payment/vnpay';

const TEST_SECRET = 'TEST_SECRET_KEY_FOR_VNPAY_SIGNATURE_VERIFICATION';

describe('signVnpay + verifyVnpaySignature', () => {
  it('signs and verifies a simple params object', () => {
    const params = {
      vnp_TmnCode: 'TESTTMN',
      vnp_Amount: '1000000',
      vnp_TxnRef: 'abc-123',
      vnp_OrderInfo: 'Test order',
    };
    const sig = signVnpay(params, TEST_SECRET);
    expect(sig).toMatch(/^[a-f0-9]{128}$/); // SHA-512 hex
    expect(verifyVnpaySignature({ ...params, vnp_SecureHash: sig }, TEST_SECRET)).toBe(true);
  });

  it('rejects a different secret', () => {
    const params = { vnp_Amount: '100000', vnp_TxnRef: 'xyz' };
    const sig = signVnpay(params, TEST_SECRET);
    expect(verifyVnpaySignature({ ...params, vnp_SecureHash: sig }, 'WRONG_SECRET')).toBe(false);
  });

  it('rejects when params are tampered', () => {
    const params = { vnp_Amount: '100000', vnp_TxnRef: 'abc' };
    const sig = signVnpay(params, TEST_SECRET);
    expect(verifyVnpaySignature({ ...params, vnp_Amount: '999999', vnp_SecureHash: sig }, TEST_SECRET)).toBe(false);
  });

  it('rejects empty signature', () => {
    const params = { vnp_Amount: '100000' };
    const _sig = signVnpay(params, TEST_SECRET);
    expect(verifyVnpaySignature({ ...params, vnp_SecureHash: '' }, TEST_SECRET)).toBe(false);
  });

  it('ignores signature-related fields when verifying', () => {
    const params = { vnp_Amount: '50000', vnp_TxnRef: 'order-1' };
    const sig = signVnpay(params, TEST_SECRET);
    // Add extra fields that might be in the callback but weren't in the original signing
    const tampered = {
      ...params,
      vnp_SecureHash: sig,
      vnp_SecureHashType: 'SHA512', // VNPay adds this
    };
    expect(verifyVnpaySignature(tampered, TEST_SECRET)).toBe(true);
  });
});

describe('vnpayResponseStatus', () => {
  it('maps 00 to succeeded', () => {
    expect(vnpayResponseStatus('00').status).toBe('succeeded');
  });

  it('maps 24 to failed (user cancelled)', () => {
    expect(vnpayResponseStatus('24').status).toBe('failed');
  });

  it('maps 51 to failed (insufficient funds)', () => {
    expect(vnpayResponseStatus('51').status).toBe('failed');
  });

  it('maps 07 to pending', () => {
    expect(vnpayResponseStatus('07').status).toBe('pending');
  });

  it('treats unknown codes as pending', () => {
    // Code 99 is mapped to "Lỗi khác" → failed. Truly unknown codes → pending.
    expect(vnpayResponseStatus('99').status).toBe('failed');
    expect(vnpayResponseStatus(undefined).status).toBe('pending');
    expect(vnpayResponseStatus('').status).toBe('pending');
  });
});

describe('parseVnpayQuery', () => {
  it('parses a query string', () => {
    const out = parseVnpayQuery('vnp_TxnRef=abc&vnp_Amount=100000&vnp_ResponseCode=00');
    expect(out).toEqual({ vnp_TxnRef: 'abc', vnp_Amount: '100000', vnp_ResponseCode: '00' });
  });

  it('handles URLSearchParams', () => {
    const usp = new URLSearchParams('vnp_TxnRef=xyz');
    expect(parseVnpayQuery(usp)).toEqual({ vnp_TxnRef: 'xyz' });
  });

  it('handles a Record', () => {
    expect(parseVnpayQuery({ vnp_TxnRef: 'r1', vnp_Amount: '5000' })).toEqual({ vnp_TxnRef: 'r1', vnp_Amount: '5000' });
  });

  it('skips undefined values', () => {
    expect(parseVnpayQuery({ a: '1', b: undefined, c: '3' })).toEqual({ a: '1', c: '3' });
  });
});