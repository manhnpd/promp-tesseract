/**
 * SePay payment integration.
 *
 * Per https://docs.sepay.vn/en/ — SePay is a Vietnamese banking aggregator.
 * 1.2% + 1k VND fee, 24-48h onboarding, REST API, 40+ banks supported.
 *
 * Flow:
 *   1. POST to https://api.sepay.vn/v1/checkout/create with our order info
 *      → receive { checkout_url, qr_code_url }.
 *   2. Redirect buyer to checkout_url (or display QR inline).
 *   3. Buyer completes transfer in their bank app.
 *   4. SePay's bank polling detects the transfer, matches by order_id,
 *      fires webhook to us.
 *   5. We verify HMAC-SHA256 signature on webhook body → mark sale.
 *
 * Webhook signature: header `X-Sepay-Signature` = HMAC-SHA256(raw_body, api_key).
 */

import crypto from 'node:crypto';

export const SEPAY_API_BASE = 'https://api.sepay.vn';
export const SEPAY_SANDBOX_API_BASE = 'https://sb-api.sepay.vn';

export function getSepayApiBase(): string {
  return process.env.SEPAY_API_BASE ?? SEPAY_API_BASE;
}

export function getSepayApiKey(): string {
  return process.env.SEPAY_API_KEY ?? '';
}

export function isSepayConfigured(): boolean {
  return !!getSepayApiKey();
}

export function getSepayEnv(): 'sandbox' | 'production' {
  return process.env.SEPAY_ENV === 'production' ? 'production' : 'sandbox';
}

export interface SepayCreateCheckoutArgs {
  orderId: string;
  amountVnd: number;
  description: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  successUrl: string;
  errorUrl: string;
  cancelUrl: string;
  webhookUrl: string;
}

export interface SepayCreateCheckoutResponse {
  checkoutUrl: string;
  qrCodeUrl?: string;
  orderId: string;
  /** Raw response for debugging */
  raw?: unknown;
}

export async function createSepayCheckout(args: SepayCreateCheckoutArgs): Promise<SepayCreateCheckoutResponse> {
  const apiKey = getSepayApiKey();
  if (!apiKey) throw new Error('SePay chưa cấu hình. Set SEPAY_API_KEY.');

  const res = await fetch(`${getSepayApiBase()}/v1/checkout/create`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      order_id: args.orderId,
      amount: args.amountVnd,
      description: args.description.slice(0, 255),
      buyer_name: args.buyerName,
      buyer_email: args.buyerEmail,
      buyer_phone: args.buyerPhone,
      success_url: args.successUrl,
      error_url: args.errorUrl,
      cancel_url: args.cancelUrl,
      webhook_url: args.webhookUrl,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`SePay API trả về HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const body = (await res.json()) as {
    code?: number;
    data?: { checkout_url?: string; qr_code_url?: string; order_id?: string };
    checkout_url?: string;
    qr_code_url?: string;
  };
  // SePay response shapes vary — try common paths
  const checkoutUrl = body.data?.checkout_url ?? body.checkout_url;
  const qrCodeUrl = body.data?.qr_code_url ?? body.qr_code_url;
  if (!checkoutUrl) {
    throw new Error('SePay không trả về checkout_url hợp lệ');
  }
  return {
    checkoutUrl,
    qrCodeUrl,
    orderId: args.orderId,
    raw: body,
  };
}

/**
 * Verify SePay webhook signature.
 *
 * SePay signs raw request body with HMAC-SHA256(api_key). The signature is
 * passed in the `X-Sepay-Signature` header (or `Authorization: Bearer ...`
 * for some configurations).
 */
export function verifySepayWebhookSignature(rawBody: string, signature: string, apiKey: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', apiKey).update(rawBody, 'utf-8').digest('hex');
  if (expected.length !== signature.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf-8'), Buffer.from(signature, 'utf-8'));
  } catch {
    return false;
  }
}

export interface SepayWebhookPayload {
  id: number;
  order_id: string;
  amount: number;
  description: string;
  bank: string;
  transaction_time: string;
  reference: string;
  status: 'success' | 'failed' | 'pending';
}

export function parseSepayWebhook(input: string | Record<string, unknown>): SepayWebhookPayload {
  let body: Record<string, unknown>;
  if (typeof input === 'string') {
    try {
      body = JSON.parse(input);
    } catch {
      return { id: 0, order_id: '', amount: 0, description: '', bank: '', transaction_time: '', reference: '', status: 'pending' };
    }
  } else {
    body = input;
  }
  return {
    id: Number(body.id ?? 0),
    order_id: String(body.order_id ?? ''),
    amount: Number(body.amount ?? 0),
    description: String(body.description ?? ''),
    bank: String(body.bank ?? ''),
    transaction_time: String(body.transaction_time ?? new Date().toISOString()),
    reference: String(body.reference ?? ''),
    status: (body.status as SepayWebhookPayload['status']) ?? 'pending',
  };
}