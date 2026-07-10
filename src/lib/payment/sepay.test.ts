import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import { verifySepayWebhookSignature, parseSepayWebhook } from '@/lib/payment/sepay';

const TEST_KEY = 'TEST_SEPAY_API_KEY';

describe('verifySepayWebhookSignature', () => {
  it('verifies a correct HMAC-SHA256 signature', () => {
    const body = JSON.stringify({ order_id: 'order-1', amount: 100000, status: 'success' });
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifySepayWebhookSignature(body, sig, TEST_KEY)).toBe(true);
  });

  it('rejects wrong signature', () => {
    const body = '{"order_id":"x"}';
    expect(verifySepayWebhookSignature(body, 'deadbeef'.repeat(8), TEST_KEY)).toBe(false);
  });

  it('rejects tampered body', () => {
    const original = JSON.stringify({ order_id: 'o1', amount: 100 });
    const sig = crypto.createHmac('sha256', TEST_KEY).update(original, 'utf-8').digest('hex');
    const tampered = JSON.stringify({ order_id: 'o1', amount: 999 });
    expect(verifySepayWebhookSignature(tampered, sig, TEST_KEY)).toBe(false);
  });

  it('rejects empty signature', () => {
    expect(verifySepayWebhookSignature('{"x":1}', '', TEST_KEY)).toBe(false);
  });

  it('rejects different-length signature (potential timing-attack mitigation)', () => {
    const body = '{"a":1}';
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifySepayWebhookSignature(body, sig.slice(0, -2), TEST_KEY)).toBe(false);
  });
});

describe('parseSepayWebhook', () => {
  it('parses valid payload', () => {
    const payload = parseSepayWebhook('{"id":1,"order_id":"o1","amount":50000,"status":"success","bank":"VCB","reference":"SE123"}');
    expect(payload).toMatchObject({
      id: 1,
      order_id: 'o1',
      amount: 50000,
      status: 'success',
      bank: 'VCB',
      reference: 'SE123',
    });
  });

  it('returns safe defaults for invalid JSON', () => {
    const payload = parseSepayWebhook('not json');
    expect(payload.order_id).toBe('');
    expect(payload.status).toBe('pending');
  });

  it('accepts Record input', () => {
    const payload = parseSepayWebhook({ id: 2, order_id: 'o2', amount: 100, status: 'failed' });
    expect(payload).toMatchObject({ id: 2, order_id: 'o2', amount: 100, status: 'failed' });
  });
});