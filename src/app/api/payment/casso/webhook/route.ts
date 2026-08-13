import { NextResponse, type NextRequest } from 'next/server';
import { and, desc, eq, like, sql } from 'drizzle-orm';
import {
  getCassoConfig,
  isCassoConfigured,
  isCassoEventFresh,
  parseCassoWebhook,
  verifyCassoSignature,
} from '@/lib/payment/casso';
import {
  isWebhookEventProcessed,
  recordWebhookEvent,
  setUserPlan,
  meetsPlanMinimum,
  PLAN_MINIMUM_VND,
} from '@/lib/repos/subscriptions';
import { logAudit } from '@/lib/repos/audit';
import { captureServer } from '@/lib/observability.server';
import { getSqliteClient } from '@/lib/drizzle';
import { vietqrPayments, invoices } from '@/lib/drizzle/schema.sqlite';
import { generateInvoiceNumber } from '@/lib/invoice';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * POST /api/payment/casso/webhook — Casso bank transfer auto-confirm.
 *
 * Casso polls our connected bank account; when a matching transfer
 * arrives (matched by the `add_info` substring embedded in the transfer
 * description when the user scanned the VietQR), it POSTs the event
 * here. We then upgrade the user without any admin action.
 *
 * Auth: Casso signs raw body with HMAC-SHA256(api_key) → header
 * `X-Casso-Signature`. We verify (constant-time) before doing anything.
 * Bad signatures / stale events / unconfigured env all return 200
 * silently so Casso doesn't retry forever.
 *
 * Phase 4B — replaces the manual `/admin/vietqr` confirmation flow for
 * any deployment that has Casso configured.
 */
export async function POST(req: NextRequest) {
  if (!isCassoConfigured()) {
    console.error('[casso/webhook] gateway not configured — dropping webhook');
    return new NextResponse(null, { status: 200 });
  }

  const rawBody = await req.text();
  const config = getCassoConfig();
  if (!config) {
    return new NextResponse(null, { status: 200 });
  }
  const secret = config.webhookSecret ?? config.apiKey;
  const signature =
    req.headers.get('x-casso-signature') ??
    req.headers.get('casso-signature') ??
    '';

  if (!signature || !verifyCassoSignature(rawBody, signature, secret)) {
    console.error('[casso/webhook] signature verification failed');
    return new NextResponse(null, { status: 200 });
  }

  let payload;
  try {
    payload = parseCassoWebhook(rawBody);
  } catch (err) {
    console.error('[casso/webhook] payload parse failed', err);
    return new NextResponse(null, { status: 200 });
  }

  if (payload.error !== 0) {
    // Casso's `error` mirrors API success — non-zero means the upstream
    // call was an ack with an error payload. We accept it but skip side
    // effects so we don't fire audit/capture on upstream noise.
    console.warn('[casso/webhook] non-zero error code in payload', payload.error);
    return new NextResponse(null, { status: 200 });
  }

  const tx = payload.data;

  // Replay window: 5 minutes. Without this check, a captured-and-replayed
  // Casso webhook could re-trigger the upgrade path against a sale that
  // has since been refunded or paid again. Sale-row idempotency is the
  // second line of defense below.
  if (!isCassoEventFresh(tx.when)) {
    console.warn('[casso/webhook] stale event, ignoring', {
      tid: tx.tid,
      when: tx.when,
    });
    return new NextResponse(null, { status: 200 });
  }

  const dedupKey = `${tx.tid}:${tx.description.slice(0, 80)}`;
  if (await isWebhookEventProcessed('casso', dedupKey)) {
    return new NextResponse(null, { status: 200 });
  }

  // Cross-dialect readiness: in production this awaits the Postgres pool;
  // on SQLite it's a no-op. Drizzle's client construction handles its own
  // init, so the legacy `await db.ready()` call is dropped here.

  // Look up the matching pending vietqr_payments row by add_info substring
  // match. The bank app normalises Vietnamese diacritics out of the
  // description (e.g. "ProPT12345" without space), so we look for the
  // bare order_code (which is `PT` + digits, ASCII-safe) as the most
  // precise anchor — falling back to a LIKE match on add_info if no
  // exact order_code was recovered.
  const orderCodeMatch = tx.description.match(/\bPT\d{6,}/);
  const dbClient = getSqliteClient();
  const pendingRows = orderCodeMatch
    ? await dbClient
        .select({
          id: vietqrPayments.id,
          userId: vietqrPayments.userId,
          plan: vietqrPayments.plan,
          amountVnd: vietqrPayments.amountVnd,
          addInfo: vietqrPayments.addInfo,
          orderCode: vietqrPayments.orderCode,
        })
        .from(vietqrPayments)
        .where(
          and(
            eq(vietqrPayments.status, 'pending'),
            eq(vietqrPayments.orderCode, orderCodeMatch[0]),
          ),
        )
        .orderBy(desc(vietqrPayments.createdAt))
        .limit(1)
    : await dbClient
        .select({
          id: vietqrPayments.id,
          userId: vietqrPayments.userId,
          plan: vietqrPayments.plan,
          amountVnd: vietqrPayments.amountVnd,
          addInfo: vietqrPayments.addInfo,
          orderCode: vietqrPayments.orderCode,
        })
        .from(vietqrPayments)
        .where(
          and(
            eq(vietqrPayments.status, 'pending'),
            like(vietqrPayments.addInfo, `%${tx.description.slice(0, 40)}%`),
          ),
        )
        .orderBy(desc(vietqrPayments.createdAt))
        .limit(1);
  // The Drizzle schema types `plan` as plain string and `status` as a
  // narrow enum that doesn't include 'succeeded'. Narrow here once so
  // downstream usage is typed.
  const pending = pendingRows[0] as
    | {
        id: number;
        userId: number;
        plan: 'pro' | 'team';
        amountVnd: number;
        addInfo: string;
        orderCode: string;
      }
    | undefined;

  if (!pending) {
    // Could be a duplicate that's already been confirmed, or a transfer
    // for a session that expired. Log it and ack so Casso doesn't loop.
    console.warn('[casso/webhook] no matching pending payment', {
      tid: tx.tid,
      description: tx.description,
      amount_vnd: tx.amount,
    });
    return new NextResponse(null, { status: 200 });
  }

  // Cross-check amount against plan minimum (same guard as admin-confirm).
  const minVnd = PLAN_MINIMUM_VND[pending.plan];
  if (tx.amount < minVnd || !meetsPlanMinimum(pending.plan, tx.amount)) {
    console.error('[casso/webhook] amount below plan minimum', {
      tid: tx.tid,
      expected_min_vnd: minVnd,
      received_vnd: tx.amount,
      plan: pending.plan,
    });
    await logAudit({
      action: 'casso_amount_below_min',
      targetType: 'order',
      targetId: pending.orderCode,
      metadata: {
        tid: tx.tid,
        expected_min_vnd: minVnd,
        received_vnd: tx.amount,
        plan: pending.plan,
      },
    }).catch(() => {/* noop */});
    // Don't mark succeeded — admin can manually reconcile via /admin/vietqr.
    return new NextResponse(null, { status: 200 });
  }

  // Sale-level idempotency: if another webhook already marked this
  // vietqr_payments row `succeeded`, short-circuit (don't double-upgrade).
  const existingRows = await dbClient
    .select({ status: vietqrPayments.status })
    .from(vietqrPayments)
    .where(eq(vietqrPayments.id, pending.id))
    .limit(1);
  const existing = existingRows[0] as { status: string } | undefined;
  if (existing?.status === 'succeeded') {
    return new NextResponse(null, { status: 200 });
  }

  // Upgrade plan + mark row succeeded + stamp casso_reference for reconciliation.
  await setUserPlan(pending.userId, pending.plan);
  await dbClient
    .update(vietqrPayments)
    .set({
      status: 'succeeded' as never,
      confirmedAt: sql`datetime('now')`,
      cassoReference: tx.tid,
    })
    .where(eq(vietqrPayments.id, pending.id));

  // Best-effort VAT invoice — mirrors the manual confirm + PayOS webhook
  // so all successful VietQR payments end up in `invoices` regardless of
  // which path flipped the row. A failure here is logged but does NOT
  // unwind the upgrade; the cron can backfill via amount_vnd later.
  try {
    const amountVnd = pending.amountVnd;
    if (amountVnd > 0) {
      const vatVnd = Math.round(amountVnd * 0.1);
      const invoiceNumber = await generateInvoiceNumber();
      await dbClient.insert(invoices).values({
        userId: pending.userId,
        invoiceNumber,
        plan: pending.plan,
        amountVnd,
        vatVnd,
        currency: 'VND',
        status: 'paid',
        issuedAt: sql`datetime('now')`,
        paidAt: sql`datetime('now')`,
        payosOrderCode: pending.orderCode,
      });
    }
  } catch (err) {
    console.error('[casso/webhook] invoice insert failed', err);
  }

  await logAudit({
    action: 'casso_auto_confirm',
    targetType: 'order',
    targetId: pending.orderCode,
    metadata: {
      tid: tx.tid,
      amount_vnd: tx.amount,
      received_vnd: tx.amount,
      add_info: pending.addInfo,
      plan: pending.plan,
      user_id: pending.userId,
      pending_id: pending.id,
      casso_when: tx.when,
    },
  }).catch(() => {/* noop */});

  captureServer('payment_completed', {
    gateway: 'vietqr',
    plan: pending.plan,
    amount_minor: tx.amount,
    currency: 'VND',
    user_id: pending.userId,
    order_code: pending.orderCode,
    casso_tid: tx.tid,
  });

  await recordWebhookEvent('casso', dedupKey, 'casso.succeeded');

  // Nudge the admin billing dashboard so the next render reflects this
  // payment without waiting on the 60s memo TTL. Best-effort — failure
  // here is irrelevant (the memo will expire on its own).
  invalidateAdminMetricsCache();

  return new NextResponse(null, { status: 200 });
}
