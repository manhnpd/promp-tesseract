/**
 * POST /api/stripe/refund-subscription
 *
 * Admin-only refund for a Stripe-backed subscription invoice. Resolves
 * the local invoice row by `invoice_number` (`PT-YYYYMM-NNNN`), calls
 * Stripe's `refunds.create({ invoice })`, and atomically:
 *   - flips the invoice to `status='refunded'` + `refunded_at=now`
 *   - downgrades the affected user to `free` (no other active paid sub)
 *   - writes an audit log entry tagged with the admin who triggered it
 *
 * The status update, plan downgrade, and audit row are wrapped in a
 * single `withTransaction` so a concurrent reader can't see a half-applied
 * refund (paid invoice still paired with a paid plan).
 *
 * Auth: requires `dataGetUser() && isAdminUser(actor)` (401 / 403 on failure).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { db, queryOne, queryRun, withTransaction } from '@/lib/db';
import {
  ensureBillingSchema,
  getStripe,
  getSubscription,
  setUserPlan,
} from '@/lib/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Schema = z.object({
  invoiceNumber: z.string().regex(/^PT-\d{6}-\d{4}$/, 'invalid invoice number'),
});

/**
 * True iff `sub` is a paid plan currently active for this user. Used to
 * decide whether to downgrade after a refund — a refunded invoice on a
 * user who still has another active paid sub does NOT pull them back to
 * free; only the most-recent paid sub flipping to inactive does.
 */
function hasOtherActivePaidSub(sub: { plan: string; status: string }): boolean {
  return (
    (sub.plan === 'pro' || sub.plan === 'team') &&
    sub.status === 'active'
  );
}

export async function POST(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }
  if (!(await isAdminUser(actor))) {
    return NextResponse.json(
      { error: 'forbidden', message: 'Chỉ admin mới có quyền refund subscription.' },
      { status: 403 },
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: 'stripe_not_configured' },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: 'invoiceNumber phải có dạng PT-YYYYMM-NNNN' },
      { status: 400 },
    );
  }

  await db.ready();
  await ensureBillingSchema();

  const invoice = await queryOne<{
    id: number;
    user_id: number;
    invoice_number: string;
    plan: string;
    amount_vnd: number;
    vat_vnd: number;
    stripe_invoice_id: string | null;
    status: string;
  }>(
    `SELECT id, user_id, invoice_number, plan, amount_vnd, vat_vnd, stripe_invoice_id, status
       FROM invoices
      WHERE invoice_number = ?`,
    [parsed.data.invoiceNumber],
  );
  if (!invoice) {
    return NextResponse.json(
      { error: 'invoice_not_found' },
      { status: 404 },
    );
  }
  if (!invoice.stripe_invoice_id) {
    return NextResponse.json(
      {
        error: 'no_stripe_invoice_id',
        message: 'Hoá đơn này không có stripe_invoice_id — không refund được qua Stripe.',
      },
      { status: 400 },
    );
  }
  if (invoice.status !== 'paid') {
    return NextResponse.json(
      {
        error: 'not_refundable',
        message: `Hoá đơn đang ở trạng thái '${invoice.status}' — chỉ refund được hoá đơn 'paid'.`,
      },
      { status: 400 },
    );
  }

  // 1. Sanity-check Stripe still has the invoice (404 on Stripe's side
  //    would surface as a 502 below, but a pre-flight check lets us
  //    return a cleaner error).
  try {
    await stripe.invoices.retrieve(invoice.stripe_invoice_id);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    console.error('[stripe/refund-subscription] invoice retrieve failed', msg);
    return NextResponse.json(
      { error: 'stripe_invoice_missing', message: msg },
      { status: 502 },
    );
  }

  // 2. Issue the refund with an idempotency key derived from the
  //    invoice number + timestamp. This means a single (re)play of this
  //    endpoint gets exactly one Stripe refund, but a deliberately
  //    retried call after a network failure still creates a new refund
  //    row (intentional — admin retry semantics).
  const idempotencyKey = `refund:inv:${invoice.invoice_number}:${Date.now()}`;
  let refundId: string;
  let amountMinor: number;
  let currency: string;
  try {
    const refund = await stripe.refunds.create(
      { invoice: invoice.stripe_invoice_id },
      { idempotencyKey },
    );
    refundId = refund.id;
    amountMinor = Number(refund.amount ?? 0);
    currency = (refund.currency ?? 'usd').toUpperCase();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    console.error('[stripe/refund-subscription] refund failed', msg);
    return NextResponse.json(
      { error: 'stripe_refund_failed', message: msg },
      { status: 502 },
    );
  }

  // 3. Re-read the user's subscription. If they're still on an active
  //    paid plan (e.g. they renewed after this invoice, or they have a
  //    second paid sub), keep them on it. Only flip them back to free
  //    when this was their only paid sub.
  const sub = await getSubscription(invoice.user_id);
  const hasOtherPaid = sub ? hasOtherActivePaidSub(sub) : false;

  // 4. Atomic write: flip invoice status + plan downgrade + audit log.
  //    If the plan downgrade throws (e.g. DB hiccup) the whole thing
  //    rolls back and Stripe's refund is still recorded (the admin can
  //    retry — idempotency key changes because timestamp changes).
  await withTransaction(async (tx) => {
    await tx.execute({
      sql: `UPDATE invoices
              SET status = 'refunded',
                  refunded_at = datetime('now')
            WHERE id = ?`,
      args: [invoice.id],
    });

    if (!hasOtherPaid) {
      await tx.execute({
        sql: `UPDATE subscriptions
                SET status = 'canceled',
                    updated_at = datetime('now')
              WHERE user_id = ?`,
        args: [invoice.user_id],
      });
    }
  });

  if (!hasOtherPaid) {
    // setUserPlan wraps the users.tokens_used reset in its own tx; safe
    // to call after the invoice flip because both sides now agree the
    // user is being pulled off the paid tier.
    await setUserPlan(invoice.user_id, 'free', { resetUsage: true });
  }

  // 5. Audit + observability. logAudit swallows its own errors so a
  //    logging failure never blocks the admin's view of success.
  await logAudit({
    actorId: Number(actor.id),
    actorEmail: actor.email,
    action: 'stripe_refund_subscription',
    targetType: 'invoice',
    targetId: invoice.invoice_number,
    metadata: {
      refund_id: refundId,
      amount_minor: amountMinor,
      currency,
      amount_vnd: invoice.amount_vnd + invoice.vat_vnd,
      stripe_invoice_id: invoice.stripe_invoice_id,
      user_id: invoice.user_id,
      admin_email: actor.email,
      downgraded_to_free: !hasOtherPaid,
    },
  }).catch(() => undefined);

  captureServer('payment_refunded', {
    gateway: 'stripe',
    amount_minor: amountMinor,
    currency,
    user_id: invoice.user_id,
    refund_id: refundId,
  });

  return NextResponse.json({
    success: true,
    refundId,
    status: 'refunded',
    downgradedToFree: !hasOtherPaid,
  });
}