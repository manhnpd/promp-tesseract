import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { setUserPlan, PLAN_PRICES_VND, type Plan } from '@/lib/repos/subscriptions';
import { getSqliteClient } from '@/lib/drizzle';
import { invoices as invoicesTable } from '@/lib/drizzle/schema.sqlite';
import { generateInvoiceNumber } from '@/lib/invoice';
import { z } from 'zod';

export const runtime = 'nodejs';

const UpgradeSchema = z.object({
  plan: z.enum(['free', 'pro', 'team']),
  userId: z.number().int().positive().optional(),
});

/**
 * Admin-only manual plan override.
 *
 * Regular users use the configured VND payment providers. This endpoint
 * exists only for admins to grant comped plans or fix stuck states. There
 * is no mock/payment bypass for non-admin users.
 */
export async function POST(req: NextRequest) {
  const actor = await dataGetUser();
  if (!actor) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }
  const isAdmin = await isAdminUser(actor);
  if (!isAdmin) {
    return NextResponse.json(
      {
        error: 'forbidden',
        message:
          'Nâng cấp gói cần hoàn tất thanh toán qua cổng được hỗ trợ. Endpoint này chỉ dành cho admin để cấp quyền thủ công.',
      },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = UpgradeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: 'plan phải là free | pro | team' },
      { status: 400 },
    );
  }

  // Admin can override their own plan, or specify another userId
  const targetUserId = parsed.data.userId ?? Number(actor.id);
  const plan: Plan = parsed.data.plan;
  await setUserPlan(targetUserId, plan);

  // Phase 3 Agent 2 — admin override gets an invoice row too so the
  // billing page shows a history entry. Free upgrades get no invoice
  // (zero amount), paid upgrades get a manual admin invoice with no
  // gateway reference.
  if (plan === 'pro' || plan === 'team') {
    try {
      const amountVnd = PLAN_PRICES_VND[plan].monthly;
      const vatVnd = Math.round(amountVnd * 0.1);
      const invoiceNumber = await generateInvoiceNumber();
      const dbClient = getSqliteClient();
      await dbClient.insert(invoicesTable).values({
        userId: targetUserId,
        invoiceNumber,
        plan,
        amountVnd,
        vatVnd,
        currency: 'VND',
        status: 'paid',
        issuedAt: sql`datetime('now')`,
        paidAt: sql`datetime('now')`,
      });
    } catch (err) {
      // Best-effort — admin override succeeds even if the invoice
      // insert fails. Console so it's visible in Vercel logs.
      console.error('[billing/upgrade] invoice insert failed', err);
    }
  }

  return NextResponse.json({
    success: true,
    plan,
    targetUserId,
    message: `Admin override: user ${targetUserId} → ${plan}`,
  });
}