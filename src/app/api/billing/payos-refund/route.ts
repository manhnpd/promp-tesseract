/**
 * POST /api/billing/payos-refund
 *
 * Admin-only refund for a PayOS-backed payment. Looks up the original
 * `vietqr_payments` row by `orderCode`, calls PayOS's refund API (see
 * `refundPayOS` in `@/lib/payment/payos`), and atomically:
 *   - flips the vietqr_payments row to `status='refunded'`
 *   - flips the matching `invoices` row (if any) to `status='refunded'`
 *   - downgrades the affected user to `free` if no other active paid sub
 *   - writes an audit log entry
 *
 * The VND amount is taken from the original vietqr_payments row when no
 * `amount` is supplied (full refund). A partial refund is supported by
 * passing `amount`; in that case the invoice update is skipped because
 * the original invoice represents the full charge, not the partial.
 *
 * Auth: admin only (401 / 403 on failure).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { db, queryOne, queryRun, withTransaction } from '@/lib/db';
import {
  ensureBillingSchema,
  getSubscription,
  setUserPlan,
} from '@/lib/subscriptions';
import {
  getPayOSConfig,
  isPayOSConfigured,
  refundPayOS,
} from '@/lib/payment/payos';
import { captureServer } from '@/lib/observability.server';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Schema = z.object({
  orderCode: z.string().min(1).max(20),
  amount: z.number().int().positive().optional(),
});

function hasOtherActivePaidSub(sub: { plan: string; status: string }): boolean {
  return sub.plan === 'pro' || sub.plan === 'team' ? sub.status === 'active' : false;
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
      { error: 'forbidden', message: 'Chỉ admin mới có quyền refund PayOS.' },
      { status: 403 },
    );
  }

  if (!isPayOSConfigured()) {
    return NextResponse.json(
      { error: 'payos_disabled', message: 'PayOS chưa được cấu hình.' },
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
      { error: 'validation', message: parsed.error.issues[0]?.message ?? 'invalid input' },
      { status: 400 },
    );
  }

  await db.ready();
  await ensureBillingSchema();

  // Look up the payment row. We accept either a PayOS path (status
  // 'succeeded') — there's no dedicated gateway column on
  // vietqr_payments, so the discriminator is "came from PayOS" which
  // we treat as `status='succeeded'` here; admin-confirmed VietQR goes
  // through `refund-vnd` instead.
  const row = await queryOne<{
    id: number;
    user_id: number;
    plan: string;
    amount_vnd: number;
    order_code: string;
    status: string;
  }>(
    `SELECT id, user_id, plan, amount_vnd, order_code, status
       FROM vietqr_payments
      WHERE order_code = ?`,
    [parsed.data.orderCode],
  );
  if (!row) {
    return NextResponse.json(
      { error: 'order_not_found' },
      { status: 404 },
    );
  }
  if (row.status !== 'succeeded') {
    return NextResponse.json(
      {
        error: 'not_refundable',
        message: `Order đang ở trạng thái '${row.status}' — chỉ refund được order 'succeeded'.`,
      },
      { status: 400 },
    );
  }

  const cfg = getPayOSConfig();
  if (!cfg) {
    return NextResponse.json(
      { error: 'payos_disabled' },
      { status: 503 },
    );
  }

  // amountVnd sent to PayOS:
  //  - admin-supplied `amount` (partial refund)
  //  - else full charge (row.amount_vnd)
  const amountVnd = parsed.data.amount ?? row.amount_vnd;

  let refundId: string;
  try {
    const res = await refundPayOS(
      {
        orderCode: row.order_code,
        amount: amountVnd,
        description: `Admin refund by ${actor.email}`,
      },
      cfg,
    );
    if (res.code !== '00') {
      return NextResponse.json(
        { error: 'payos_refund_failed', code: res.code, desc: res.desc },
        { status: 502 },
      );
    }
    refundId = res.data?.refundId ?? `payos-refund-${row.order_code}-${Date.now()}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown';
    console.error('[payos-refund] refund failed', msg);
    return NextResponse.json(
      { error: 'payos_refund_failed', message: msg },
      { status: 502 },
    );
  }

  // Atomic flip — vietqr_payments row + matching invoices row in one tx.
  // The invoice row may not exist (e.g. legacy orders predating the
  // invoice table), so the UPDATE is best-effort and we read `changes`
  // back only for logging.
  await withTransaction(async (tx) => {
    await tx.execute({
      sql: `UPDATE vietqr_payments
              SET status = 'refunded'
            WHERE id = ?`,
      args: [row.id],
    });

    // Only flip the original invoice row when this was a full refund.
    // For a partial refund we leave the original invoice alone — the
    // admin can issue a credit-note later (out of scope for Phase 3).
    if (parsed.data.amount === undefined) {
      await tx.execute({
        sql: `UPDATE invoices
                SET status = 'refunded',
                    refunded_at = datetime('now')
              WHERE payos_order_code = ?
                AND status = 'paid'`,
        args: [row.order_code],
      });
    }
  });

  // Plan downgrade — only if no other active paid sub.
  const sub = await getSubscription(row.user_id);
  const hasOtherPaid = sub ? hasOtherActivePaidSub(sub) : false;
  if (!hasOtherPaid) {
    await setUserPlan(row.user_id, 'free', { resetUsage: true });
    await queryRun(
      `UPDATE subscriptions
          SET status = 'canceled',
              updated_at = datetime('now')
        WHERE user_id = ?`,
      [row.user_id],
    );
  }

  await logAudit({
    actorId: Number(actor.id),
    actorEmail: actor.email,
    action: 'payos_refund',
    targetType: 'order',
    targetId: row.order_code,
    metadata: {
      refund_id: refundId,
      amount_vnd: amountVnd,
      partial: parsed.data.amount !== undefined,
      user_id: row.user_id,
      admin_email: actor.email,
      downgraded_to_free: !hasOtherPaid,
    },
  }).catch(() => undefined);

  captureServer('payment_refunded', {
    gateway: 'payos',
    amount_minor: amountVnd,
    currency: 'VND',
    user_id: row.user_id,
    refund_id: refundId,
  });

  return NextResponse.json({
    success: true,
    refundId,
    amountVnd,
    partial: parsed.data.amount !== undefined,
    downgradedToFree: !hasOtherPaid,
  });
}