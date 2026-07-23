/**
 * POST /api/payment/payos/webhook
 *
 * Receives payment events from PayOS. Verifies HMAC-SHA256 signature,
 * then upgrades the user to Pro/Team when the event indicates success.
 *
 * Event flow:
 *   1. PayOS POSTs `{ code, desc, data, signature }` here.
 *   2. We verify signature against PAYOS_CHECKSUM_KEY.
 *   3. Look up the pending row in vietqr_payments by order_code.
 *   4. Mark the row succeeded + call setUserPlan (which the webhook
 *      side of /api/billing/vietqr-checkout also uses).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createHash } from 'node:crypto';
import { db, queryOne, queryRun } from '@/lib/db';
import {
  getPayOSConfig,
  payOSStatusFromCode,
  verifyPayOSWebhook,
  type PayOSWebhookPayload,
} from '@/lib/payment/payos';
import {
  ensureBillingSchema,
  isWebhookEventProcessed,
  PLAN_PRICES_VND,
  recordWebhookEvent,
  setUserPlan,
} from '@/lib/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { generateInvoiceNumber } from '@/lib/invoice';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * GET handler — PayOS performs a "URL validation" check before saving
 * a webhook URL. It sends a GET request and expects a 2xx response.
 * Without this, the dashboard shows "Webhook url không hoạt động"
 * even when the POST handler is correct.
 */
export function GET() {
  return NextResponse.json({ ok: true, message: 'PayOS webhook ready' });
}

const FIVE_MIN_MS = 5 * 60_000;

export async function POST(req: NextRequest) {
  const cfg = getPayOSConfig();
  if (!cfg) {
    // PayOS will retry on 5xx. We just return 200 to stop the loop
    // if env vars haven't been set yet.
    return new NextResponse(null, { status: 200 });
  }

  let payload: PayOSWebhookPayload;
  try {
    const raw = await req.text();
    // TEMPORARY DEBUG: log what PayOS sends so we can understand the
    // dashboard URL-validation probe.
    console.log('[payos/webhook] POST probe', {
      bodyLength: raw?.length ?? 0,
      bodyPreview: raw?.slice(0, 200),
      contentType: req.headers.get('content-type'),
      userAgent: req.headers.get('user-agent'),
    });
    // PayOS sometimes sends a body-less POST (or `{}`) as a "URL validity"
    // probe during dashboard setup. Treat any body that's empty OR lacks
    // a `signature` field as a valid probe and return 200 immediately.
    if (!raw || raw.trim() === '' || raw.trim() === '{}') {
      return new NextResponse(null, { status: 200 });
    }
    payload = JSON.parse(raw) as PayOSWebhookPayload;
    if (!payload?.signature || !payload?.data) {
      // Body parsed but isn't a real PayOS event — likely another probe
      // variant (e.g. JSON with empty signature). Treat as success so the
      // dashboard URL check passes.
      return new NextResponse(null, { status: 200 });
    }
  } catch (err) {
    // Non-JSON body — likely a probe. Return 200 to pass the dashboard
    // URL check; the actual handler logic is reached when PayOS sends a
    // properly-signed JSON event.
    console.log('[payos/webhook] POST probe json-parse-error', err);
    return new NextResponse(null, { status: 200 });
  }

  if (!verifyPayOSWebhook(payload, cfg.checksumKey)) {
    console.error('[payos/webhook] signature verification failed', {
      code: payload.code,
      desc: payload.desc,
      orderCode: payload.data?.orderCode,
    });
    return new NextResponse(null, { status: 401 });
  }

  const { data } = payload;
  const orderCode = String(data.orderCode);
  const status = payOSStatusFromCode(payload.code);

  // Replay protection: PayOS payload includes `transactionDateTime`
  // (ISO 8601). Reject events older than 5 minutes — without this, a
  // captured-and-replayed webhook could re-trigger the upgrade flow.
  if (data.transactionDateTime) {
    const ts = Date.parse(data.transactionDateTime);
    if (Number.isFinite(ts)) {
      const ageMs = Date.now() - ts;
      if (ageMs > FIVE_MIN_MS) {
        console.warn('[payos/webhook] stale event, ignoring', {
          ageMs,
          orderCode,
        });
        return new NextResponse(null, { status: 200 });
      }
    }
  }

  // Dedup: stable sha256 of data+signature. The signature is included
  // so identical payloads signed by different secret keys can't collide.
  const dedupKey = createHash('sha256')
    .update(JSON.stringify(data) + payload.signature)
    .digest('hex');
  if (await isWebhookEventProcessed('payos', dedupKey)) {
    return NextResponse.json({ received: true, dedup: true });
  }

  // Find the pending row. PayOS is async; we may receive duplicate
  // deliveries, so the UPDATE is idempotent.
  const row = await queryOne<{ user_id: number; plan: string }>(
    'SELECT user_id, plan FROM vietqr_payments WHERE order_code = ?',
    [orderCode],
  );
  if (!row) {
    // Unknown orderCode — log and 200 (don't make PayOS retry forever).
    console.warn('[payos/webhook] no matching payment row for', orderCode);
    return new NextResponse(null, { status: 200 });
  }

  // Mark the row with the new status. We use a 'status' column that
  // was added in the original schema with the default 'pending' and
  // allowed values ('pending','confirmed','succeeded','cancelled',
  // 'failed','expired','refunded') per the centralized billing schema.
  if (status === 'succeeded') {
    try {
      await db.ready();
      await ensureBillingSchema();
      await db.queryRun(
        `UPDATE vietqr_payments
           SET status = 'succeeded',
               confirmed_at = datetime('now')
         WHERE order_code = ?`,
        [orderCode],
      );
    } catch (err) {
      console.error('[payos/webhook] failed to mark succeeded', err);
      return new NextResponse(null, { status: 500 });
    }
    // Upgrade the user to the plan.
    try {
      await setUserPlan(row.user_id, row.plan as 'pro' | 'team');
    } catch (err) {
      console.error('[payos/webhook] setUserPlan failed', err);
      // The row is marked succeeded; admin can re-trigger from
      // /admin/vietqr (which queries vietqr_payments by order_code).
      return new NextResponse(null, { status: 500 });
    }

    // Phase 5: invalidate the admin billing dashboard memo so the new
    // active subscriber + invoice shows up on the next render without
    // waiting for the 60s memo TTL. Best-effort.
    try {
      invalidateAdminMetricsCache();
    } catch (err) {
      console.error('[payos/webhook] metrics cache invalidation failed', err);
    }

    // Phase 3 Agent 2 — record a VAT invoice row for the charge so
    // /api/billing/invoices shows it, and so future refunds can flip
    // it to 'refunded'. The amount_vnd stored is the price (not
    // price+vat); vat_vnd is 10% of that; total = price + vat. This
    // mirrors the convention used by the monthly-invoice cron
    // (src/app/api/cron/issue-monthly-invoices/route.ts) so all
    // invoices read the same way downstream.
    try {
      const plan = row.plan as 'pro' | 'team';
      const amountVnd =
        typeof data.amount === 'number' && data.amount > 0
          ? data.amount
          : PLAN_PRICES_VND[plan].monthly;
      const vatVnd = Math.round(amountVnd * 0.1);
      const invoiceNumber = await generateInvoiceNumber();
      await queryRun(
        `INSERT INTO invoices (
            user_id, invoice_number, plan, amount_vnd, vat_vnd, currency,
            status, issued_at, paid_at, payos_order_code
         ) VALUES (?, ?, ?, ?, ?, 'VND', 'paid', datetime('now'), datetime('now'), ?)`,
        [row.user_id, invoiceNumber, plan, amountVnd, vatVnd, orderCode],
      );
    } catch (err) {
      // Invoice insert failure is non-fatal — the user is upgraded and
      // the vietqr_payments row is succeeded. Admin can re-trigger the
      // invoice from the cron or from /admin/billing.
      console.error('[payos/webhook] invoice insert failed', err);
    }

    // Phase 2: server-side funnel event. Amount is in VND × 1 (minor
    // unit = VND for this gateway), so amount_minor === amount_vnd.
    captureServer('payment_completed', {
      gateway: 'payos',
      plan: row.plan,
      amount_minor: data.amount ?? 0,
      currency: 'VND',
      user_id: row.user_id,
      order_code: orderCode,
    });
  } else {
    captureServer('payment_failed', {
      gateway: 'payos',
      plan: row.plan as 'pro' | 'team' | undefined,
      reason: payload.code,
      user_id: row.user_id,
      order_code: orderCode,
    });
    try {
      await db.queryRun(
        `UPDATE vietqr_payments SET status = 'failed' WHERE order_code = ?`,
        [orderCode],
      );
    } catch (err) {
      console.error('[payos/webhook] failed to mark failed', err);
    }
  }

  await recordWebhookEvent('payos', dedupKey, `payos.${status}`);

  // PayOS expects a 200 JSON ack.
  return NextResponse.json({ received: true });
}
