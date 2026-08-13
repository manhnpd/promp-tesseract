/**
 * POST /api/billing/refund-vnd
 *
 * Admin-only manual refund for a VietQR-backed (admin-confirmed) payment.
 * This endpoint does NOT call any gateway — VietQR is a QR image + bank
 * transfer, and the only way to actually move money back is via the bank's
 * own app. The endpoint:
 *
 *   1. Marks the vietqr_payments row as 'refunded'.
 *   2. Flips the matching invoices row (if any) to 'refunded'.
 *   3. Downgrades the user to free if no other active paid sub.
 *   4. Emits captureServer('payment_refunded') + logAudit so the admin
 *      console shows the action and the conversion dashboard knows the
 *      money was taken back.
 *
 * The response always reminds the admin to wire the money back
 * externally — that's the part the system can't do for them.
 *
 * Auth: admin only (401 / 403 on failure).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { and, eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { getSqliteClient } from '@/lib/drizzle';
import {
  subscriptions as subscriptionsTable,
  vietqrPayments,
  invoices as invoicesTable,
} from '@/lib/drizzle/schema.sqlite';
import {
  getSubscription,
  setUserPlan,
} from '@/lib/repos/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { logAudit } from '@/lib/repos/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const Schema = z.object({
  orderCode: z.string().min(1).max(40),
  amountVnd: z.number().int().positive(),
  reason: z.string().min(3).max(500),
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
      { error: 'forbidden', message: 'Chỉ admin mới có quyền refund VND.' },
      { status: 403 },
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

  const dbClient = getSqliteClient();

  const rowRows = await dbClient
    .select({
      id: vietqrPayments.id,
      userId: vietqrPayments.userId,
      plan: vietqrPayments.plan,
      amountVnd: vietqrPayments.amountVnd,
      orderCode: vietqrPayments.orderCode,
      status: vietqrPayments.status,
    })
    .from(vietqrPayments)
    .where(eq(vietqrPayments.orderCode, parsed.data.orderCode))
    .limit(1);
  const row = rowRows[0] as
    | {
        id: number;
        userId: number;
        plan: string;
        amountVnd: number;
        orderCode: string;
        status: string;
      }
    | undefined;
  if (!row) {
    return NextResponse.json(
      { error: 'order_not_found' },
      { status: 404 },
    );
  }
  if (row.status !== 'succeeded' && row.status !== 'confirmed') {
    return NextResponse.json(
      {
        error: 'not_refundable',
        message: `Order đang ở trạng thái '${row.status}' — chỉ refund được order 'succeeded' / 'confirmed'.`,
      },
      { status: 400 },
    );
  }

  // Atomic flip — vietqr_payments row + matching invoices row.
  // Drizzle's transaction API: `db.transaction(async (tx) => { ... })`
  // — equivalent to the legacy `withTransaction` helper.
  await dbClient.transaction(async (tx) => {
    await tx
      .update(vietqrPayments)
      .set({ status: 'refunded' as never })
      .where(eq(vietqrPayments.id, row.id));
    // Flip any invoice rows that were keyed on this order_code. There
    // can be 0..1 such rows in practice, but we don't error on
    // absence (legacy orders may pre-date the invoice table).
    await tx
      .update(invoicesTable)
      .set({
        status: 'refunded',
        refundedAt: sql`datetime('now')`,
      })
      .where(
        and(
          eq(invoicesTable.payosOrderCode, row.orderCode),
          eq(invoicesTable.status, 'paid'),
        ),
      );
  });

  const sub = await getSubscription(row.userId);
  const hasOtherPaid = sub ? hasOtherActivePaidSub(sub) : false;
  if (!hasOtherPaid) {
    await setUserPlan(row.userId, 'free', { resetUsage: true });
    await dbClient
      .update(subscriptionsTable)
      .set({ status: 'canceled', updatedAt: sql`datetime('now')` })
      .where(eq(subscriptionsTable.userId, row.userId));
  }

  const refundId = `manual-${row.orderCode}`;

  await logAudit({
    actorId: Number(actor.id),
    actorEmail: actor.email,
    action: 'vietqr_refund_manual',
    targetType: 'order',
    targetId: row.orderCode,
    metadata: {
      amount_vnd: parsed.data.amountVnd,
      reason: parsed.data.reason,
      user_id: row.userId,
      admin_email: actor.email,
      downgraded_to_free: !hasOtherPaid,
      refund_id: refundId,
      note: 'manual_refund_no_gateway',
    },
  }).catch(() => undefined);

  captureServer('payment_refunded', {
    gateway: 'vietqr',
    amount_minor: parsed.data.amountVnd,
    currency: 'VND',
    user_id: row.userId,
    refund_id: refundId,
  });

  return NextResponse.json({
    success: true,
    refundId,
    amountVnd: parsed.data.amountVnd,
    downgradedToFree: !hasOtherPaid,
    message:
      'VietQR refund recorded (manual bank transfer required). Admin must reverse the transfer externally.',
  });
}