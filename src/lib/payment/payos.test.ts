import { describe, it, expect } from 'vitest';
import {
  verifyPayOSWebhook,
  payOSStatusFromCode,
  PAYOS_SUCCESS_CODE,
  PAYOS_CANCELLED_CODE,
  buildPayOSRefundPayload,
  refundPayOS,
} from '@/lib/payment/payos';

const TEST_KEY = 'TEST_PAYOS_CHECKSUM';

/**
 * Build a webhook payload whose signature matches what PayOS would send:
 * HMAC-SHA256 over a sorted key=value&... encoding of the `data` object.
 * The webhook verifier recomputes this same hash, so we can use it as
 * ground-truth in the test (no need to mock crypto).
 *
 * We import signPayOS indirectly via the public verifier path — but the
 * verifier doesn't expose sign. So we hand-craft a payload + valid sig
 * by mirroring the encoder/hasher in the source.
 */
import { createHmac } from 'node:crypto';

function encodeForPayOS(params: Record<string, string | number | undefined>): string {
  const sorted = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([k, v]) =>
        `${k}=${encodeURIComponent(String(v)).replace(/%20/g, '+')}`,
    );
  return sorted.join('&');
}

function signPayOS(sortedEncoded: string, checksumKey: string): string {
  return createHmac('sha256', checksumKey).update(sortedEncoded, 'utf-8').digest('hex');
}

function makePayload(
  data: Record<string, string | number>,
  checksumKey: string = TEST_KEY,
  opts: { sign?: string } = {},
) {
  const signature = opts.sign ?? signPayOS(encodeForPayOS(data), checksumKey);
  return {
    code: PAYOS_SUCCESS_CODE,
    desc: 'success',
    data: data as unknown as import('@/lib/payment/payos').PayOSWebhookData,
    signature,
  };
}

describe('verifyPayOSWebhook', () => {
  it('verifies a well-formed payload', () => {
    const payload = makePayload({
      orderCode: 12345,
      amount: 225000,
      description: 'PrompTesseract Pro 12345',
      accountNumber: '0123456789',
      reference: 'TF123',
      transactionDateTime: '2026-07-20T10:00:00Z',
      paymentLinkId: 'link-abc',
      code: '00',
      desc: 'success',
      currency: 'VND',
    });
    expect(verifyPayOSWebhook(payload, TEST_KEY)).toBe(true);
  });

  it('rejects when signature is wrong', () => {
    const payload = makePayload({ orderCode: 1, amount: 100 }, TEST_KEY, { sign: 'deadbeef' });
    expect(verifyPayOSWebhook(payload, TEST_KEY)).toBe(false);
  });

  it('rejects when secret is wrong', () => {
    const payload = makePayload({ orderCode: 1, amount: 100 });
    expect(verifyPayOSWebhook(payload, 'OTHER_SECRET')).toBe(false);
  });

  it('rejects when payload is missing data or signature', () => {
    expect(
      verifyPayOSWebhook({ code: '00', desc: '', data: undefined as never, signature: '' }, TEST_KEY),
    ).toBe(false);
  });

  it('rejects when data fields are tampered after signing', () => {
    const payload = makePayload({ orderCode: 1, amount: 100 });
    const tampered = {
      ...payload,
      data: { ...payload.data, amount: 99999 },
    };
    expect(verifyPayOSWebhook(tampered, TEST_KEY)).toBe(false);
  });

  it('verify is stable across key orderings (data sorted alphabetically)', () => {
    const a = makePayload({
      orderCode: 1,
      amount: 100,
      description: 'test',
      reference: 'r1',
      accountNumber: 'a',
      transactionDateTime: '2026-07-20T10:00:00Z',
      paymentLinkId: 'l1',
      code: '00',
      desc: 'ok',
      currency: 'VND',
    });
    // Same payload but with fields added in a different order — the
    // sign+verify path sorts internally, so it should still verify.
    const b = makePayload(
      {
        currency: 'VND',
        desc: 'ok',
        code: '00',
        paymentLinkId: 'l1',
        transactionDateTime: '2026-07-20T10:00:00Z',
        accountNumber: 'a',
        reference: 'r1',
        description: 'test',
        amount: 100,
        orderCode: 1,
      },
    );
    expect(verifyPayOSWebhook(a, TEST_KEY)).toBe(true);
    expect(verifyPayOSWebhook(b, TEST_KEY)).toBe(true);
  });
});

describe('payOSStatusFromCode', () => {
  it(`maps ${PAYOS_SUCCESS_CODE} to succeeded`, () => {
    expect(payOSStatusFromCode(PAYOS_SUCCESS_CODE)).toBe('succeeded');
  });
  it(`maps ${PAYOS_CANCELLED_CODE} to cancelled`, () => {
    expect(payOSStatusFromCode(PAYOS_CANCELLED_CODE)).toBe('cancelled');
  });
  it('maps unknown codes to failed (not stuck at pending)', () => {
    expect(payOSStatusFromCode('99')).toBe('failed');
    expect(payOSStatusFromCode('500')).toBe('failed');
  });
});

describe('buildPayOSRefundPayload', () => {
  it('signs amount + description over a sorted encoded string', () => {
    // Field order is intentionally not alphabetical in the input —
    // the encoder must sort before signing so the signature is stable
    // regardless of how callers spell the keys.
    const { body, signature } = buildPayOSRefundPayload(
      { orderCode: 12345, amount: 225000, description: 'customer refund' },
      TEST_KEY,
    );
    // Body should contain only amount + description + signature (no
    // orderCode in the signed body; PayOS carries orderCode in the URL).
    expect(body).toEqual({ amount: 225000, description: 'customer refund' });
    expect(signature).toBe(
      signPayOS(encodeForPayOS({ amount: 225000, description: 'customer refund' }), TEST_KEY),
    );
  });

  it('treats undefined description as empty string', () => {
    const { body } = buildPayOSRefundPayload({ orderCode: 1, amount: 100 }, TEST_KEY);
    expect(body).toEqual({ amount: 100, description: '' });
  });

  it('produces a stable signature for the same payload', () => {
    const a = buildPayOSRefundPayload({ orderCode: 1, amount: 100, description: 'd' }, TEST_KEY);
    const b = buildPayOSRefundPayload({ orderCode: 1, amount: 100, description: 'd' }, TEST_KEY);
    expect(a.signature).toBe(b.signature);
  });

  it('signatures differ when amount differs (no accidental collision)', () => {
    const a = buildPayOSRefundPayload({ orderCode: 1, amount: 100 }, TEST_KEY);
    const b = buildPayOSRefundPayload({ orderCode: 1, amount: 200 }, TEST_KEY);
    expect(a.signature).not.toBe(b.signature);
  });
});

describe('refundPayOS', () => {
  it('POSTs to /v2/payment-requests/{orderCode}/refund with the right headers + signature', async () => {
    const orig = globalThis.fetch;
    type Captured = { url: string; bodyText: string; headers: Record<string, string> };
    let captured: Captured = { url: '', bodyText: '', headers: {} };
    (globalThis as { fetch: typeof fetch }).fetch = (async (
      url: string | URL | Request,
      init?: { headers?: Record<string, string>; body?: unknown },
    ): Promise<Response> => {
      const u = String(url);
      const bodyText = typeof init?.body === 'string' ? (init.body as string) : '';
      captured = {
        url: u,
        bodyText,
        headers: (init?.headers as Record<string, string> | undefined) ?? {},
      };
      return new Response(
        JSON.stringify({
          code: '00',
          desc: 'success',
          data: {
            refundId: 'rf_abc',
            orderCode: 12345,
            amount: 225000,
            description: 'customer refund',
            transactionDateTime: '2026-07-20T10:00:00Z',
            reference: 'TF',
          },
          signature: 'deadbeef',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;

    try {
      const cfg = { clientId: 'cid', apiKey: 'ak', checksumKey: TEST_KEY };
      const res = await refundPayOS(
        { orderCode: 12345, amount: 225000, description: 'customer refund' },
        cfg,
      );
      expect(res.code).toBe('00');
      expect(res.data.refundId).toBe('rf_abc');
      // Verify the captured request shape.
      expect(captured.url).toBe(
        'https://api-merchant.payos.vn/v2/payment-requests/12345/refund',
      );
      expect(captured.headers['x-client-id']).toBe('cid');
      expect(captured.headers['x-api-key']).toBe('ak');
      expect(captured.headers['Content-Type']).toBe('application/json');
      const parsed = captured.bodyText
        ? (JSON.parse(captured.bodyText) as { amount: number; description: string; signature: string })
        : null;
      expect(parsed?.amount).toBe(225000);
      expect(parsed?.description).toBe('customer refund');
      // Signature must be a hex sha256 — sanity check length + charset.
      expect(parsed?.signature).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      (globalThis as { fetch: typeof fetch }).fetch = orig;
    }
  });

  it('throws on non-2xx so the caller can surface 502', async () => {
    const orig = globalThis.fetch;
    (globalThis as { fetch: typeof fetch }).fetch = (async (): Promise<Response> => {
      return new Response('ORDER_NOT_FOUND', { status: 400 });
    }) as unknown as typeof fetch;
    try {
      await expect(
        refundPayOS(
          { orderCode: 999, amount: 1 },
          { clientId: 'c', apiKey: 'a', checksumKey: TEST_KEY },
        ),
      ).rejects.toThrow(/PayOS refund failed/);
    } finally {
      (globalThis as { fetch: typeof fetch }).fetch = orig;
    }
  });
});
