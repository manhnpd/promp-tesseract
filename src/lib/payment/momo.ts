/**
 * MoMo payment integration helper.
 *
 * Per https://developers.momo.vn/v3/docs/payment/api/iat-payment/
 *
 * Flow:
 *   1. POST {accessKey, partnerCode, requestId, amount, orderId, ...} to
 *      `${endpoint}/v2/gateway/api/create` with HMAC-SHA256 signature.
 *   2. Receive { payUrl, ... } on success (errorCode === 0).
 *   3. Redirect user to payUrl. MoMo handles wallet/ATM/CC inside their app.
 *   4. MoMo redirects back to returnUrl (browser) + posts IPN (server).
 *   5. Verify signature on IPN → update sale row.
 *
 * Signature: HMAC-SHA256 over raw query string (keys sorted alphabetically,
 * URL-encoded values), using secretKey. Same algorithm for create and verify.
 *
 * Idempotency: `orderId` is our value (`momo-{listingId}-{buyerId}-{ts}`).
 * UNIQUE constraint in DB. MoMo's `transId` is their internal ID (stored for audit).
 */

import crypto from 'node:crypto';

export const MOMO_SANDBOX_ENDPOINT = 'https://test-payment.momo.vn';
export const MOMO_PRODUCTION_ENDPOINT = 'https://payment.momo.vn';

/** MoMo payment request types */
export type MomoRequestType = 'captureWallet' | 'payWithATM' | 'payWithCC' | 'payWithQr';

export function getMomoEndpoint(): string {
  return process.env.MOMO_ENDPOINT ?? MOMO_SANDBOX_ENDPOINT;
}

export function getMomoPartnerCode(): string {
  return process.env.MOMO_PARTNER_CODE ?? '';
}

export function getMomoAccessKey(): string {
  return process.env.MOMO_ACCESS_KEY ?? '';
}

export function getMomoSecretKey(): string {
  return process.env.MOMO_SECRET_KEY ?? '';
}

export function isMomoConfigured(): boolean {
  return !!(getMomoPartnerCode() && getMomoAccessKey() && getMomoSecretKey());
}

/** Per MoMo spec: sort by key, format key=URLEncodedValue, join with &. */
function buildRawSignature(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${k}=${encodeURIComponent(params[k] ?? '').replace(/%20/g, '+')}`)
    .join('&');
}

export function signMomo(params: Record<string, string>, secretKey: string): string {
  const raw = buildRawSignature(params);
  return crypto.createHmac('sha256', secretKey).update(raw, 'utf-8').digest('hex');
}

/** Constant-time string compare. */
export function verifyMomoSignature(
  params: Record<string, string>,
  secretKey: string,
): boolean {
  const filtered: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === 'signature') continue;
    filtered[k] = v;
  }
  const expected = signMomo(filtered, secretKey);
  const provided = params.signature ?? '';
  if (!provided || expected.length !== provided.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf-8'), Buffer.from(provided, 'utf-8'));
  } catch {
    return false;
  }
}

export interface MomoCreateRequest {
  amountVnd: number; // whole VND
  orderId: string;
  orderInfo: string;
  returnUrl: string;
  ipnUrl: string;
  requestId: string;
  requestType?: MomoRequestType;
  extraData?: string;
  lang?: 'vi' | 'en';
}

export interface MomoCreateResponse {
  partnerCode: string;
  requestId: string;
  orderId: string;
  errorCode: number;
  message: string;
  localMessage: string;
  requestType: MomoRequestType;
  payUrl?: string;
  deeplink?: string;
  qrCodeUrl?: string;
  applink?: string;
  signature: string;
}

/**
 * Build a signed MoMo create-payment request body and POST to the gateway.
 * Returns the parsed response. Caller should check `errorCode === 0`.
 */
export async function createMomoPayment(req: MomoCreateRequest): Promise<MomoCreateResponse> {
  const partnerCode = getMomoPartnerCode();
  const accessKey = getMomoAccessKey();
  const secretKey = getMomoSecretKey();
  if (!partnerCode || !accessKey || !secretKey) {
    throw new Error('MoMo chưa cấu hình. Set MOMO_PARTNER_CODE / MOMO_ACCESS_KEY / MOMO_SECRET_KEY.');
  }

  const requestType = req.requestType ?? 'captureWallet';
  const params: Record<string, string> = {
    accessKey,
    amount: String(req.amountVnd),
    extraData: req.extraData ?? '',
    ipnUrl: req.ipnUrl,
    orderId: req.orderId,
    orderInfo: req.orderInfo.slice(0, 255),
    partnerCode,
    redirectUrl: req.returnUrl,
    requestId: req.requestId,
    requestType,
    lang: req.lang ?? 'vi',
  };
  params.signature = signMomo(params, secretKey);

  const endpoint = getMomoEndpoint();
  const url = `${endpoint}/v2/gateway/api/create`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!res.ok) {
    throw new Error(`MoMo gateway trả về HTTP ${res.status}`);
  }
  return (await res.json()) as MomoCreateResponse;
}

/**
 * Map a MoMo resultCode to a coarse status.
 * Reference: https://developers.momo.vn/v3/docs/payment/api/result-handling/
 */
export function momoResultStatus(resultCode: number | undefined): {
  status: 'succeeded' | 'failed' | 'pending';
  message: string;
} {
  switch (resultCode) {
    case 0:
      return { status: 'succeeded', message: 'Thanh toán thành công' };
    case 9000:
      return { status: 'succeeded', message: 'Giao dịch được authorize' };
    case 1006:
      return { status: 'failed', message: 'Giao dịch bị từ chối bởi MoMo' };
    case 1005:
      return { status: 'failed', message: 'URL/IPN không hợp lệ' };
    case 1003:
      return { status: 'failed', message: 'Mã merchant không hợp lệ' };
    case 1002:
      return { status: 'failed', message: 'Dữ liệu không hợp lệ' };
    case 1001:
      return { status: 'failed', message: 'Hệ thống MoMo lỗi' };
    case 10:
    case 11:
    case 12:
    case 13:
    case 20:
    case 21:
      return { status: 'failed', message: 'Giao dịch thất bại' };
    case 7000:
    case 7002:
      return { status: 'pending', message: 'Đang chờ user xác nhận trên MoMo' };
    case 7001:
      return { status: 'failed', message: 'User hủy giao dịch' };
    case 8000:
      return { status: 'failed', message: 'Giao dịch bị từ chối' };
    case 99:
      return { status: 'failed', message: 'Lỗi không xác định' };
    default:
      return { status: 'pending', message: 'Đang chờ xử lý' };
  }
}

export function parseMomoQuery(
  input: string | URLSearchParams | Record<string, string | string[] | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof input === 'string') {
    new URLSearchParams(input).forEach((v, k) => {
      out[k] = v;
    });
  } else if (input instanceof URLSearchParams) {
    input.forEach((v, k) => {
      out[k] = v;
    });
  } else {
    for (const [k, v] of Object.entries(input)) {
      if (v == null) continue;
      out[k] = Array.isArray(v) ? v[0] ?? '' : String(v);
    }
  }
  return out;
}