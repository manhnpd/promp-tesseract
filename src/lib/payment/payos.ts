/**
 * PayOS integration for PrompTesseract.
 *
 * PayOS is a Vietnamese payment gateway (https://payos.vn) that handles
 * QR + bank transfer + cards. Unlike VietQR (which is just a QR
 * generator), PayOS sends a webhook when payment succeeds — so the
 * Pro plan activates automatically without admin manual confirmation.
 *
 * Public docs:
 *   - https://payos.vn/docs/api/
 *   - https://payos.vn/docs/du-lieu-tra-ve/webhook/
 *
 * Auth: each request body is signed with HMAC-SHA256 over a sorted
 * `key=value&...` string, using `PAYOS_CHECKSUM_KEY` as the secret.
 * Verified constant-time on the webhook side.
 */

import crypto from 'node:crypto';

export const PAYOS_API_BASE = 'https://api-merchant.payos.vn';

export interface PayOSConfig {
  clientId: string;
  apiKey: string;
  checksumKey: string;
}

export function getPayOSConfig(): PayOSConfig | null {
  const clientId = process.env.PAYOS_CLIENT_ID ?? '';
  const apiKey = process.env.PAYOS_API_KEY ?? '';
  const checksumKey = process.env.PAYOS_CHECKSUM_KEY ?? '';
  if (!clientId || !apiKey || !checksumKey) return null;
  return { clientId, apiKey, checksumKey };
}

export function isPayOSConfigured(): boolean {
  return getPayOSConfig() !== null;
}

export interface PayOSCreateCheckoutArgs {
  orderCode: number; // PayOS requires numeric orderCode, max 6 digits
  amountVnd: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
  buyerName?: string;
  buyerEmail?: string;
  buyerPhone?: string;
  /** ISO 8601, default = now + 24h */
  expiredAt?: number;
}

export interface PayOSCreateCheckoutResponse {
  code: string;
  desc: string;
  data: {
    bin: string;
    accountNumber: string;
    accountName: string;
    amount: number;
    description: string;
    orderCode: number;
    paymentLinkId: string;
    status: string;
    checkoutUrl: string;
    qrCode: string;
  };
  signature: string;
}

/**
 * Build a PayOS signature for a sorted `key=value&...` body. Per PayOS
 * spec, the signature is HMAC-SHA256 of the encoded string with the
 * checksum key, output as hex (lowercase).
 */
function signPayOS(sortedEncoded: string, checksumKey: string): string {
  return crypto.createHmac('sha256', checksumKey).update(sortedEncoded, 'utf-8').digest('hex');
}

/**
 * Encode an object as PayOS expects: sort keys alphabetically, then
 * join as `key=value&...`. Values are URL-encoded (`encodeURIComponent`
 * with space → `+` per their spec).
 */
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

/**
 * Create a PayOS checkout link. Returns the `checkoutUrl` (where to
 * redirect the user) + the `qrCode` (a data URL for embedding as
 * <img> if you want a fallback QR) + `paymentLinkId` for cancel/refund.
 */
export async function createPayOSCheckout(
  args: PayOSCreateCheckoutArgs,
  cfg: PayOSConfig,
): Promise<PayOSCreateCheckoutResponse> {
  const expiredAt = args.expiredAt ?? Date.now() + 24 * 60 * 60 * 1000;

  const payload = {
    orderCode: args.orderCode,
    amount: args.amountVnd,
    description: args.description,
    returnUrl: args.returnUrl,
    cancelUrl: args.cancelUrl,
    ...(args.buyerName ? { buyerName: args.buyerName } : {}),
    ...(args.buyerEmail ? { buyerEmail: args.buyerEmail } : {}),
    ...(args.buyerPhone ? { buyerPhone: args.buyerPhone } : {}),
    expiredAt,
  };

  // Per PayOS docs (payos.vn/docs/api), the create-payment-link signature
  // is computed over ONLY these 5 fields (sorted alphabetically, joined
  // with `=` and `&`): amount, cancelUrl, description, orderCode, returnUrl.
  // Optional fields (buyerName, buyerEmail, buyerPhone, expiredAt) are
  // sent in the body but NOT included in the signature — including them
  // causes PayOS to return "Mã kiểm tra(signature) không hợp lệ".
  const signedPayload = {
    amount: args.amountVnd,
    cancelUrl: args.cancelUrl,
    description: args.description,
    orderCode: args.orderCode,
    returnUrl: args.returnUrl,
  };
  const signature = signPayOS(encodeForPayOS(signedPayload), cfg.checksumKey);

  const body = { ...payload, signature };

  const res = await fetch(`${PAYOS_API_BASE}/v2/payment-requests`, {
    method: 'POST',
    headers: {
      'x-client-id': cfg.clientId,
      'x-api-key': cfg.apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PayOS create-payment failed: ${res.status} ${text}`);
  }

  return (await res.json()) as PayOSCreateCheckoutResponse;
}

/** PayOS webhook payload (subset of fields we care about) */
export interface PayOSWebhookData {
  orderCode: number;
  amount: number;
  description: string;
  accountNumber: string;
  reference: string;
  transactionDateTime: string;
  paymentLinkId: string;
  code: string;
  desc: string;
  counterAccountBankId?: string;
  counterAccountBankName?: string;
  counterAccountName?: string;
  counterAccountNumber?: string;
  currency: string;
  type?: string;
}

export interface PayOSWebhookPayload {
  code: string; // '00' = success
  desc: string;
  data: PayOSWebhookData;
  signature: string;
}

/**
 * Verify the HMAC-SHA256 signature on a PayOS webhook payload.
 * Constant-time compare; rejects if any field is missing or signatures
 * don't match.
 */
export function verifyPayOSWebhook(
  payload: PayOSWebhookPayload,
  checksumKey: string,
): boolean {
  if (!payload?.data || !payload?.signature) return false;
  // PayOS signs over a sorted set of the top-level fields EXCEPT
  // `signature` itself. Per docs:
  //   sortByKey("amount", "code", "desc", "orderCode", "paymentLinkId", "type", "transactionDateTime", ...)
  // We just sort the keys of the entire `data` object, drop `signature`
  // if it accidentally leaked into `data`, and verify.
  const { signature, ...dataFields } = payload.data as PayOSWebhookData & {
    signature?: string;
  };
  const expected = signPayOS(encodeForPayOS(dataFields), checksumKey);
  if (expected.length !== payload.signature.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf-8'),
      Buffer.from(payload.signature, 'utf-8'),
    );
  } catch {
    return false;
  }
}

/** PayOS success / failure codes we care about */
export const PAYOS_SUCCESS_CODE = '00';
export const PAYOS_CANCELLED_CODE = '24';

/** Map a PayOS success code to a coarse status */
export function payOSStatusFromCode(code: string): 'succeeded' | 'cancelled' | 'failed' | 'pending' {
  if (code === PAYOS_SUCCESS_CODE) return 'succeeded';
  if (code === PAYOS_CANCELLED_CODE) return 'cancelled';
  // PayOS uses various non-00 codes for failures; treat anything not
  // '00' or '24' as 'failed' so the DB doesn't get stuck at 'pending'.
  return 'failed';
}

/* ------------------------------------------------------------------ */
/*  Refund helper — Phase 3 Agent 2                                    */
/* ------------------------------------------------------------------ */

/**
 * Refund arguments for PayOS. `amount` is the VND amount to refund
 * (omit / pass undefined for a full refund; PayOS treats the omission
 * the same as `amount === original amount`). `description` is a free-text
 * reason string that shows up on the customer's bank statement.
 */
export interface PayOSRefundArgs {
  orderCode: number | string;
  amount?: number;
  description?: string;
}

export interface PayOSRefundResponse {
  code: string;
  desc: string;
  data: {
    refundId: string;
    orderCode: number;
    amount: number;
    description: string;
    transactionDateTime: string;
    reference: string;
  };
  signature: string;
}

/**
 * Build the body + signature for the PayOS refund call. Exposed so the
 * route handler can stay focused on the HTTP plumbing while the
 * signature contract lives next to the rest of the PayOS auth code.
 *
 * Refund signature rules (per PayOS docs):
 *   - Sort body keys alphabetically, drop undefined fields.
 *   - HMAC-SHA256 the resulting `key=value&...` string with `checksumKey`.
 *   - Output hex (lowercase). Same shape as the create-checkout signature.
 */
export function buildPayOSRefundPayload(
  args: PayOSRefundArgs,
  checksumKey: string,
): { body: Record<string, string | number>; signature: string } {
  const payload: Record<string, string | number> = {
    amount: args.amount ?? 0,
    description: args.description ?? '',
  };
  const signature = signPayOS(encodeForPayOS(payload), checksumKey);
  return { body: payload, signature };
}

/**
 * Refund a PayOS payment (full or partial). Used by the admin PayOS
 * refund endpoint after an admin review. Mirrors `createPayOSCheckout`'s
 * signature + header setup so the auth contract stays in one place.
 *
 * `orderCode` may be a number or numeric string. PayOS validates it
 * server-side and returns one of:
 *   - `code: '00'` + `data.refundId` → success
 *   - non-`00` codes → look up `data` for the error reason
 *
 * Throws on non-2xx HTTP so the route handler can return 502 with the
 * raw error body. Caller is responsible for marking the local row.
 */
export async function refundPayOS(
  args: PayOSRefundArgs,
  cfg: PayOSConfig,
): Promise<PayOSRefundResponse> {
  const { body, signature } = buildPayOSRefundPayload(args, cfg.checksumKey);
  const res = await fetch(
    `${PAYOS_API_BASE}/v2/payment-requests/${encodeURIComponent(String(args.orderCode))}/refund`,
    {
      method: 'POST',
      headers: {
        'x-client-id': cfg.clientId,
        'x-api-key': cfg.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ...body, signature }),
    },
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`PayOS refund failed: ${res.status} ${text}`);
  }

  return (await res.json()) as PayOSRefundResponse;
}
