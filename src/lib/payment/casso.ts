/**
 * Casso payment integration.
 *
 * Per https://docs.casso.vn/ — Casso is a Vietnamese banking aggregator.
 * Pairs with the VietQR flow: when a user transfers to the configured
 * VietQR bank account with our `add_info` (e.g. "PRO PT12345…") in the
 * transfer description, Casso polls the bank, detects the match, and
 * forwards the event to our webhook so we can upgrade the user without
 * any admin action.
 *
 * Flow:
 *   1. User creates a VietQR session (`vietqr_payments` row, status='pending').
 *   2. User scans the QR + transfers at their bank app.
 *   3. Casso's bank polling detects the transfer, fires webhook here.
 *   4. We verify HMAC-SHA256 signature on the raw body, look up the
 *      matching `vietqr_payments` row by `add_info` substring in
 *      `description`, cross-check the amount against the plan minimum,
 *      and upgrade the user.
 *
 * Webhook signature: header `X-Casso-Signature` = HMAC-SHA256(raw_body, api_key).
 *
 * Casso roadmap item: docs/architecture/01-overview.md §4.3 (Q4 2026).
 */

import crypto from 'node:crypto';

export const CASSO_API_BASE = 'https://api.casso.vn/v1';

export interface CassoConfig {
  apiKey: string;
  /** Optional — Casso's docs allow a separate signing secret for webhooks. */
  webhookSecret?: string;
}

export function getCassoConfig(): CassoConfig | null {
  const apiKey = process.env.CASSO_API_KEY ?? '';
  if (!apiKey) return null;
  const webhookSecret = process.env.CASSO_WEBHOOK_SECRET;
  return webhookSecret ? { apiKey, webhookSecret } : { apiKey };
}

export function isCassoConfigured(): boolean {
  return !!getCassoConfig();
}

/**
 * Verify Casso webhook signature.
 *
 * Casso signs the raw request body with HMAC-SHA256 against either
 * `CASSO_WEBHOOK_SECRET` (preferred) or `CASSO_API_KEY` (fallback). The
 * hex signature is passed in the `X-Casso-Signature` header.
 *
 * Constant-time compare via `crypto.timingSafeEqual`.
 */
export function verifyCassoSignature(
  rawBody: string,
  signature: string,
  secret: string,
): boolean {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf-8').digest('hex');
  if (expected.length !== signature.length) return false;
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf-8'),
      Buffer.from(signature, 'utf-8'),
    );
  } catch {
    return false;
  }
}

export interface CassoTransaction {
  id: number;
  /** Bank transaction id (tid). Stable per Casso event. */
  tid: string;
  /** Transfer description — typically includes our add_info. */
  description: string;
  /** Whole VND (no decimals). */
  amount: number;
  cusum_balance: number;
  /** ISO 8601 timestamp. */
  when: string;
  bank_sub_acc_id: string;
}

export interface CassoWebhookPayload {
  error: number;
  data: CassoTransaction;
}

/**
 * Parse a raw Casso webhook body into the typed payload shape.
 *
 * Throws (rather than silently defaulting) on invalid JSON so the
 * webhook route can `console.error` + return 200 — Casso retries on
 * non-2xx, so silent failure there creates a tight retry loop. The
 * vietqr_payments lookup is keyed on a substring match against
 * `description`, so a missing description short-circuits the same way.
 */
export function parseCassoWebhook(rawBody: string): CassoWebhookPayload {
  const parsed = JSON.parse(rawBody) as Partial<CassoWebhookPayload>;
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    typeof parsed.error !== 'number' ||
    typeof parsed.data !== 'object' ||
    parsed.data === null
  ) {
    throw new Error('Invalid Casso webhook payload shape');
  }
  const data = parsed.data;
  if (
    typeof data.id !== 'number' ||
    typeof data.tid !== 'string' ||
    typeof data.description !== 'string' ||
    typeof data.amount !== 'number'
  ) {
    throw new Error('Casso webhook payload missing required transaction fields');
  }
  return {
    error: parsed.error,
    data: {
      id: data.id,
      tid: data.tid,
      description: data.description,
      amount: data.amount,
      cusum_balance: Number(data.cusum_balance ?? 0),
      when: String(data.when ?? ''),
      bank_sub_acc_id: String(data.bank_sub_acc_id ?? ''),
    },
  };
}

/**
 * True iff the event `when` is within `windowMs` of `now`. Used by the
 * webhook route to reject replays beyond the 5-minute replay window —
 * a captured-and-replayed Casso webhook could otherwise re-trigger the
 * upgrade + invoice insert. Sale-row idempotency is the second line.
 */
export function isCassoEventFresh(when: string, now: Date = new Date(), windowMs = 5 * 60_000): boolean {
  if (!when) return false;
  const t = new Date(when).getTime();
  if (!Number.isFinite(t)) return false;
  const ageMs = now.getTime() - t;
  return ageMs >= 0 && ageMs <= windowMs;
}
