/**
 * VNPay payment integration helper.
 *
 * Per https://sandbox.vnpayment.vn/apis/docs/huong-dan-tich-hop/
 *
 * Flow:
 *   1. Build query params + sort alphabetically + URL-encode (RFC 3986-ish)
 *   2. Sign with HMAC-SHA512(secret) → hex uppercase
 *   3. Append `vnp_SecureHash` (and `vnp_SecureHashType=SHA512`)
 *   4. Buyer redirected to vnpay URL → completes payment
 *   5. VNPay redirects back to returnUrl + posts async IPN to ipnUrl
 *   6. Verify incoming signature = HMAC-SHA512 over received params (minus
 *      the hash fields) — constant-time comparison
 *
 * Idempotency: each payment uses a unique `vnp_TxnRef` (we generate it
 * when creating the payment and store it in `marketplace_sales.vnpay_txn_ref`).
 */

import crypto from 'node:crypto';

export const VNPAY_VERSION = '2.1.0';
export const VNPAY_COMMAND = 'pay';
export const VNPAY_CURRENCY = 'VND';
export const VNPAY_ORDER_TYPE = 'other';
export const VNPAY_LOCALE = 'vn';
export const VNPAY_SECURE_HASH_TYPE = 'SHA512';

export const VNPAY_SANDBOX_URL = 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html';
export const VNPAY_PRODUCTION_URL = 'https://vnpayment.vn/paymentv2/vpcpay.html';

export function getVnpayBaseUrl(): string {
  return process.env.VNPAY_URL ?? VNPAY_SANDBOX_URL;
}

export function getVnpayTmnCode(): string {
  return process.env.VNPAY_TMN_CODE ?? '';
}

export function getVnpayHashSecret(): string {
  return process.env.VNPAY_HASH_SECRET ?? '';
}

export function isVnpayConfigured(): boolean {
  return !!(getVnpayTmnCode() && getVnpayHashSecret());
}

/** Per VNPay spec — sort params alphabetically, then URL-encode each value. */
function sortObject(obj: Record<string, string>): Array<[string, string]> {
  return Object.entries(obj).sort(([a], [b]) => a.localeCompare(b));
}

/**
 * URL-encode per VNPay spec: `encodeURIComponent` then replace `+` with space
 * and `%20` with `+`. (VNPay quirk: spaces should encode as `+`, not `%20`.)
 */
function vnpUrlEncode(str: string): string {
  return encodeURIComponent(str).replace(/%20/g, '+');
}

export function signVnpay(params: Record<string, string>, secret: string): string {
  const sorted = sortObject(params);
  const signData = sorted.map(([k, v]) => `${k}=${vnpUrlEncode(v)}`).join('&');
  return crypto.createHmac('sha512', secret).update(signData, 'utf-8').digest('hex');
}

/**
 * Verify an incoming VNPay callback/IPN signature.
 *
 * Steps per spec:
 *   1. Remove `vnp_SecureHash` + `vnp_SecureHashType` from params
 *   2. Sort remaining params alphabetically
 *   3. Re-sign with HMAC-SHA512
 *   4. Constant-time compare
 */
export function verifyVnpaySignature(
  params: Record<string, string>,
  secret: string,
): boolean {
  const filtered: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    if (k === 'vnp_SecureHash' || k === 'vnp_SecureHashType') continue;
    filtered[k] = v;
  }
  const expected = signVnpay(filtered, secret);
  const provided = params.vnp_SecureHash ?? '';
  if (!provided) return false;
  // Constant-time compare — both must be same length to avoid early return leak.
  if (expected.length !== provided.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf-8'), Buffer.from(provided, 'utf-8'));
  } catch {
    return false;
  }
}

export interface VnpayBuildPaymentUrlArgs {
  amountVnd: number;
  orderInfo: string;
  txnRef: string;
  returnUrl: string;
  ipnUrl: string;
  /** Optional — VNPay uses UTC, default to now */
  createDate?: Date;
  /** Optional — client IP, VNPay recommends passing it but not strictly required */
  clientIp?: string;
  /** Optional — bank code (e.g. 'VCB', 'TCB'); if omitted shows all banks */
  bankCode?: string;
  /** Optional — locale 'vn' | 'en', defaults to 'vn' */
  locale?: 'vn' | 'en';
}

/** VNPay requires amount in VND × 100 (no decimals, no fractional units). */
function amountToVnpay(vnd: number): string {
  return String(Math.round(vnd * 100));
}

function formatVnpayDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
  );
}

/** Build a signed VNPay payment URL. Throws if VNPay not configured. */
export function buildVnpayPaymentUrl(args: VnpayBuildPaymentUrlArgs): string {
  const tmnCode = getVnpayTmnCode();
  const hashSecret = getVnpayHashSecret();
  if (!tmnCode || !hashSecret) {
    throw new Error('VNPay chưa cấu hình. Set VNPAY_TMN_CODE + VNPAY_HASH_SECRET.');
  }

  const params: Record<string, string> = {
    vnp_Version: VNPAY_VERSION,
    vnp_Command: VNPAY_COMMAND,
    vnp_TmnCode: tmnCode,
    vnp_Amount: amountToVnpay(args.amountVnd),
    vnp_CurrCode: VNPAY_CURRENCY,
    vnp_TxnRef: args.txnRef,
    vnp_OrderInfo: args.orderInfo.slice(0, 255), // VNPay max length
    vnp_OrderType: VNPAY_ORDER_TYPE,
    vnp_Locale: args.locale ?? VNPAY_LOCALE,
    vnp_ReturnUrl: args.returnUrl,
    vnp_IpAddr: args.clientIp ?? '127.0.0.1',
    vnp_CreateDate: formatVnpayDate(args.createDate ?? new Date()),
  };
  if (args.bankCode) params.vnp_BankCode = args.bankCode;

  const secureHash = signVnpay(params, hashSecret);

  const base = getVnpayBaseUrl();
  const query = sortObject(params)
    .map(([k, v]) => `${k}=${vnpUrlEncode(v)}`)
    .concat([
      `vnp_SecureHashType=${VNPAY_SECURE_HASH_TYPE}`,
      `vnp_SecureHash=${secureHash}`,
    ])
    .join('&');
  return `${base}?${query}`;
}

/**
 * Map a VNPay response code → human-readable status.
 * Reference: https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/
 */
export function vnpayResponseStatus(responseCode: string | undefined): {
  status: 'succeeded' | 'failed' | 'pending';
  message: string;
} {
  switch (responseCode) {
    case '00':
      return { status: 'succeeded', message: 'Thanh toán thành công' };
    case '07':
      return { status: 'pending', message: 'Trừ tiền thành công nhưng chưa ghi nhận giao dịch' };
    case '09':
      return { status: 'failed', message: 'Thẻ/tài khoản chưa đăng ký Internet Banking' };
    case '10':
      return { status: 'failed', message: 'Xác thực thông tin thẻ sai quá 3 lần' };
    case '11':
    case '12':
    case '13':
      return { status: 'failed', message: 'Đã hết hạn chờ thanh toán' };
    case '24':
      return { status: 'failed', message: 'Khách hàng hủy giao dịch' };
    case '51':
      return { status: 'failed', message: 'Tài khoản không đủ số dư' };
    case '65':
      return { status: 'failed', message: 'Vượt quá hạn mức giao dịch trong ngày' };
    case '75':
      return { status: 'failed', message: 'Ngân hàng đang bảo trì' };
    case '79':
      return { status: 'failed', message: 'Nhập sai mật khẩu thanh toán quá số lần' };
    case '99':
      return { status: 'failed', message: 'Lỗi khác' };
    default:
      return { status: 'pending', message: 'Đang chờ xử lý' };
  }
}

/** Format a raw query string (or Record) into a clean Record. */
export function parseVnpayQuery(
  input: string | URLSearchParams | Record<string, string | string[] | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  if (typeof input === 'string') {
    const usp = new URLSearchParams(input);
    usp.forEach((v, k) => {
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