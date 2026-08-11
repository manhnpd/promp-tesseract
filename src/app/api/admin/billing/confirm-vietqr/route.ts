import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { and, desc, eq, sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { getSqliteClient } from '@/lib/drizzle';
import { users, vietqrPayments, invoices as invoicesTable } from '@/lib/drizzle/schema.sqlite';
import { setUserPlan, PLAN_MINIMUM_VND } from '@/lib/repos/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { logAudit } from '@/lib/repos/audit';
import { generateInvoiceNumber } from '@/lib/invoice';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

/**
 * Admin-only endpoint: manually confirm a VietQR payment.
 *
 * Flow:
 *   1. User pays via bank transfer (QR code on /billing/vietqr-pay)
 *   2. Admin sees the money in bank app, notes the addInfo code
 *      (e.g. "PrompTesseract PRO PT123456789")
 *   3. Admin opens /admin/vietqr → finds pending row → clicks "Xác nhận"
 *      OR admin calls this API directly with the addInfo code
 *   4. Plan is upgraded, payment marked confirmed
 *
 * Without this endpoint, payments would only auto-confirm via Casso webhook.
 */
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
      { error: 'forbidden', message: 'Chỉ admin mới có quyền xác nhận thanh toán.' },
      { status: 403 },
    );
  }

  const Schema = z.object({
    userEmail: z.string().email(),
    plan: z.enum(['pro', 'team']),
    addInfo: z.string().min(3).max(50),
    amountVnd: z.number().int().positive().optional(),
  });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }

  const dbClient = getSqliteClient();
  const userEmailNormalized = parsed.data.userEmail.trim().toLowerCase();
  const userRows = await dbClient
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(eq(users.email, userEmailNormalized))
    .limit(1);
  const user = userRows[0] as { id: number; email: string } | undefined;
  if (!user) {
    return NextResponse.json(
      { error: 'user_not_found', message: `Email ${parsed.data.userEmail} chưa đăng ký.` },
      { status: 404 },
    );
  }

  // Try to find the matching pending payment by addInfo code (most precise match)
  const pendingRows = await dbClient
    .select({
      id: vietqrPayments.id,
      orderCode: vietqrPayments.orderCode,
      amountVnd: vietqrPayments.amountVnd,
    })
    .from(vietqrPayments)
    .where(
      and(
        eq(vietqrPayments.userId, Number(user.id)),
        eq(vietqrPayments.status, 'pending'),
        eq(vietqrPayments.addInfo, parsed.data.addInfo),
      ),
    )
    .orderBy(desc(vietqrPayments.createdAt))
    .limit(1);
  const pending = pendingRows[0] as
    | { id: number; orderCode: string; amountVnd: number }
    | undefined;

  // High #17: cross-check the pending payment amount against an expected
  // minimum for the plan. Without this, a compromised admin session (or
  // honest mistake) could mark a 10k VND pending row as confirmed for the
  // team plan (~10M VND) and the user gets a free upgrade. Source of
  // truth: PLAN_MINIMUM_VND in src/lib/repos/subscriptions.ts (central registry).
  const minVnd = PLAN_MINIMUM_VND[parsed.data.plan];
  if (pending && minVnd && pending.amountVnd < minVnd) {
    return NextResponse.json(
      {
        error: 'amount_below_plan',
        expected_min_vnd: minVnd,
        received_vnd: pending.amountVnd,
        message: `Payment ${pending.amountVnd} VND below the minimum ${minVnd} VND for the ${parsed.data.plan} plan.`,
      },
      { status: 400 },
    );
  }

// Upgrade plan
  await setUserPlan(Number(user.id), parsed.data.plan);

  // Mark payment(s) confirmed
  if (pending) {
    await dbClient
      .update(vietqrPayments)
      .set({
        status: 'confirmed',
        confirmedBy: Number(actor.id),
        confirmedAt: sql`datetime('now')`,
      })
      .where(eq(vietqrPayments.id, pending.id));
  } else {
    // No matching pending — still mark any pending payments for this user as confirmed
    await dbClient
      .update(vietqrPayments)
      .set({
        status: 'confirmed',
        confirmedBy: Number(actor.id),
        confirmedAt: sql`datetime('now')`,
      })
      .where(
        and(
          eq(vietqrPayments.userId, Number(user.id)),
          eq(vietqrPayments.status, 'pending'),
        ),
      );
  }

  // Phase 3 Agent 2 — record a VAT invoice row for the admin-confirmed
  // payment. Same convention as the PayOS webhook: amountVnd = price,
  // vatVnd = 10% of that, total = price + vat. Mirrors the monthly
  // cron so all invoice rows read the same way downstream.
  // Best-effort — a failure here doesn't unwind the admin confirm,
  // since the user is already upgraded and the cron can backfill.
  try {
    const amountVnd = pending?.amountVnd ?? 0;
    if (amountVnd > 0) {
      const vatVnd = Math.round(amountVnd * 0.1);
      const invoiceNumber = await generateInvoiceNumber();
      await dbClient.insert(invoicesTable).values({
        userId: Number(user.id),
        invoiceNumber,
        plan: parsed.data.plan,
        amountVnd,
        vatVnd,
        currency: 'VND',
        status: 'paid',
        issuedAt: sql`datetime('now')`,
        paidAt: sql`datetime('now')`,
        payosOrderCode: pending?.orderCode ?? null,
      });
    }
  } catch (err) {
    console.error('[confirm-vietqr] invoice insert failed', err);
  }

  // Phase 5: invalidate the admin billing dashboard memo so the new
  // active subscriber + invoice shows up on the next render without
  // waiting for the 60s memo TTL. Best-effort wrapped in try/catch
  // since this is the admin UI path (not a webhook) — failure here
  // must never surface as a failed admin action.
  try {
    invalidateAdminMetricsCache();
  } catch (err) {
    console.error('[confirm-vietqr] metrics cache invalidation failed', err);
  }

  // Audit log + observability funnel event. Previously a bare
  // `console.log(...)` was the only trace of admin confirms — Phase 2
  // routes through `logAudit` so the audit trail is queryable, and
  // `captureServer` so the conversion dashboard sees admin-confirmed
  // VietQR payments under the `admin` gateway bucket.
  await logAudit({
    action: 'vietqr_confirm_admin',
    targetType: 'user',
    targetId: String(user.id),
    metadata: {
      plan: parsed.data.plan,
      add_info: parsed.data.addInfo,
      amount_vnd: pending?.amountVnd ?? null,
      admin_email: actor.email,
      pending_id: pending?.id ?? null,
    },
  }).catch(() => {/* noop */});

  captureServer('payment_completed', {
    gateway: 'admin',
    plan: parsed.data.plan,
    amount_minor: pending?.amountVnd ?? 0,
    currency: 'VND',
    user_id: Number(user.id),
    order_code: pending?.orderCode,
  });

  return NextResponse.json({
    success: true,
    userId: user.id,
    email: user.email,
    plan: parsed.data.plan,
    addInfo: parsed.data.addInfo,
    pendingId: pending?.id ?? null,
    message: `Đã xác nhận thanh toán VietQR cho ${user.email} → ${parsed.data.plan.toUpperCase()}. User nhận được ${parsed.data.plan === 'pro' ? '1.000.000' : '10.000.000'} token/tháng.`,
  });
}

/** GET — list pending + recent confirmed VietQR payments (admin only) */
export async function GET(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (!(await isAdminUser(actor))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  const status = req.nextUrl.searchParams.get('status') ?? 'pending';

  const dbClient = getSqliteClient();
  const rowsRaw = await dbClient
    .select({
      id: vietqrPayments.id,
      userEmail: users.email,
      plan: vietqrPayments.plan,
      amountVnd: vietqrPayments.amountVnd,
      addInfo: vietqrPayments.addInfo,
      orderCode: vietqrPayments.orderCode,
      status: vietqrPayments.status,
      expiresAt: vietqrPayments.expiresAt,
      createdAt: vietqrPayments.createdAt,
      confirmedAt: vietqrPayments.confirmedAt,
    })
    .from(vietqrPayments)
    .innerJoin(users, eq(users.id, vietqrPayments.userId))
    .where(eq(vietqrPayments.status, status as 'pending' | 'confirmed' | 'expired' | 'failed' | 'cancelled'))
    .orderBy(desc(vietqrPayments.createdAt))
    .limit(50);
  const rows = rowsRaw.map((r) => ({
    id: r.id,
    user_email: r.userEmail,
    plan: r.plan,
    amount_vnd: r.amountVnd,
    add_info: r.addInfo,
    order_code: r.orderCode,
    status: r.status,
    expires_at: r.expiresAt,
    created_at: r.createdAt ?? '',
    confirmed_at: r.confirmedAt,
  }));

  return NextResponse.json({ payments: rows });
}