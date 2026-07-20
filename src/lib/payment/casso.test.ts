import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  verifyCassoSignature,
  parseCassoWebhook,
  isCassoEventFresh,
} from '@/lib/payment/casso';

const TEST_KEY = 'TEST_CASSO_API_KEY';

describe('verifyCassoSignature', () => {
  it('verifies a correct HMAC-SHA256 signature', () => {
    const body = JSON.stringify({
      error: 0,
      data: { id: 1, tid: 'TX123', description: 'PT test', amount: 225000 },
    });
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifyCassoSignature(body, sig, TEST_KEY)).toBe(true);
  });

  it('rejects wrong signature', () => {
    const body = '{"error":0,"data":{"id":1,"tid":"x","description":"y","amount":1}}';
    expect(verifyCassoSignature(body, 'deadbeef'.repeat(8), TEST_KEY)).toBe(false);
  });

  it('rejects tampered body (signature was computed before tampering)', () => {
    const original = JSON.stringify({
      error: 0,
      data: { id: 1, tid: 'TX123', description: 'PT test', amount: 100 },
    });
    const sig = crypto.createHmac('sha256', TEST_KEY).update(original, 'utf-8').digest('hex');
    const tampered = JSON.stringify({
      error: 0,
      data: { id: 1, tid: 'TX123', description: 'PT test', amount: 99999 },
    });
    expect(verifyCassoSignature(tampered, sig, TEST_KEY)).toBe(false);
  });

  it('rejects different secret', () => {
    const body = '{"error":0,"data":{"id":1}}';
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifyCassoSignature(body, sig, 'OTHER_SECRET')).toBe(false);
  });

  it('rejects empty signature', () => {
    expect(verifyCassoSignature('{"x":1}', '', TEST_KEY)).toBe(false);
  });

  it('rejects empty secret (refuses to sign with blank key)', () => {
    const body = '{"x":1}';
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifyCassoSignature(body, sig, '')).toBe(false);
  });

  it('rejects different-length signature (potential timing-attack mitigation)', () => {
    const body = '{"a":1}';
    const sig = crypto.createHmac('sha256', TEST_KEY).update(body, 'utf-8').digest('hex');
    expect(verifyCassoSignature(body, sig.slice(0, -4), TEST_KEY)).toBe(false);
  });
});

describe('parseCassoWebhook', () => {
  it('parses a valid payload into the typed shape', () => {
    const body = JSON.stringify({
      error: 0,
      data: {
        id: 42,
        tid: 'BANK_TX_001',
        description: 'PrompTesseract PRO PT12345',
        amount: 225000,
        cusum_balance: 1000000,
        when: '2026-07-20T10:00:00Z',
        bank_sub_acc_id: 'SUB_001',
      },
    });
    const parsed = parseCassoWebhook(body);
    expect(parsed.error).toBe(0);
    expect(parsed.data.tid).toBe('BANK_TX_001');
    expect(parsed.data.amount).toBe(225000);
    expect(parsed.data.description).toBe('PrompTesseract PRO PT12345');
  });

  it('throws on invalid JSON', () => {
    expect(() => parseCassoWebhook('not json at all')).toThrow();
  });

  it('throws when top-level shape is wrong (missing error or data)', () => {
    expect(() => parseCassoWebhook('{"foo":"bar"}')).toThrow();
    expect(() => parseCassoWebhook('{"error":0}')).toThrow();
    expect(() => parseCassoWebhook('{"data":"not-an-object"}')).toThrow();
  });

  it('throws when transaction fields are missing', () => {
    expect(() =>
      parseCassoWebhook(JSON.stringify({ error: 0, data: { id: 1 } })),
    ).toThrow();
  });

  it('coerces missing optional fields to safe defaults', () => {
    const body = JSON.stringify({
      error: 0,
      data: {
        id: 99,
        tid: 'TID_X',
        description: 'd',
        amount: 100,
      },
    });
    const parsed = parseCassoWebhook(body);
    expect(parsed.data.cusum_balance).toBe(0);
    expect(parsed.data.when).toBe('');
    expect(parsed.data.bank_sub_acc_id).toBe('');
  });
});

describe('isCassoEventFresh', () => {
  const now = new Date('2026-07-20T12:00:00Z');

  it('returns true for an event from now', () => {
    expect(isCassoEventFresh('2026-07-20T12:00:00Z', now)).toBe(true);
  });

  it('returns true for an event 4 minutes ago (inside 5-min window)', () => {
    expect(isCassoEventFresh('2026-07-20T11:56:00Z', now)).toBe(true);
  });

  it('returns false for an event 6 minutes ago (stale replay)', () => {
    expect(isCassoEventFresh('2026-07-20T11:54:00Z', now)).toBe(false);
  });

  it('returns false for events from the future', () => {
    expect(isCassoEventFresh('2026-07-20T12:01:00Z', now)).toBe(false);
  });

  it('returns false for unparseable timestamps', () => {
    expect(isCassoEventFresh('not a date', now)).toBe(false);
    expect(isCassoEventFresh('', now)).toBe(false);
  });
});
