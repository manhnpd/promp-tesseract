import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { isAdminUser } from '@/lib/admin';
import { dataGetUser } from '@/lib/data';
import { dataGetSaleById, dataMarkSaleRefunded } from '@/lib/marketplace/queries';
import { getStripe } from '@/lib/subscriptions';
import { logAudit } from '@/lib/audit';

export const runtime = 'nodejs';

const RefundSchema = z.object({
  /** 'duplicate' | 'fraudulent' | 'requested_by_customer' — defaults to 'requested_by_customer' */
  reason: z.enum(['duplicate', 'fraudulent', 'requested_by_customer']).optional(),
  /** Optional amount in cents — if omitted, full refund */
  amountCents: z.number().int().positive().optional(),
});

interface Params {
  params: Promise<{ id: string }>;
}

/**
 * POST /api/admin/sales/[id]/refund
 *
 * Admin-only endpoint to refund a marketplace sale. Calls Stripe's
 * `refunds.create` API, then updates the sale row to 'refunded' and
 * decrements the listing's purchase_count.
 *
 * Auth: requires ADMIN_EMAILS or isAdminUser() check.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const saleId = Number(id);
  if (!Number.isFinite(saleId)) {
    return NextResponse.json({ error: 'invalid_id' }, { status: 400 });
  }

  const user = await dataGetUser();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await isAdminUser(user))) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = RefundSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message },
      { status: 400 },
    );
  }

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const sale = await dataGetSaleById(saleId);
  if (!sale) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  if (sale.status !== 'succeeded') {
    return NextResponse.json(
      { error: 'not_refundable', message: 'Chỉ refund được sales đã succeeded' },
      { status: 409 },
    );
  }
  if (!sale.stripe_payment_intent_id) {
    return NextResponse.json(
      { error: 'no_payment_intent', message: 'Sale này không qua Stripe — không refund được từ đây' },
      { status: 400 },
    );
  }

  try {
    const refund = await stripe.refunds.create(
      {
        payment_intent: sale.stripe_payment_intent_id,
        amount: parsed.data.amountCents, // undefined = full refund
        reason: parsed.data.reason ?? 'requested_by_customer',
        metadata: {
          sale_id: String(sale.id),
          listing_id: String(sale.listing_id),
          admin_id: String(user.id),
        },
      },
      // Idempotency: don't double-refund on retry
      { idempotencyKey: `refund:${sale.id}:${parsed.data.amountCents ?? 'full'}` },
    );

    await dataMarkSaleRefunded(sale.id, refund.id, parsed.data.reason);
    await logAudit({
      actorId: Number(user.id),
      actorEmail: user.email,
      action: 'admin_refund_issued',
      targetType: 'system',
      targetId: String(sale.id),
      metadata: {
        refund_id: refund.id,
        amount_cents: refund.amount,
        reason: parsed.data.reason ?? 'requested_by_customer',
        listing_id: sale.listing_id,
        buyer_id: sale.buyer_id,
      },
    }).catch(() => {/* noop */});

    return NextResponse.json({
      ok: true,
      refundId: refund.id,
      amountCents: refund.amount,
      status: refund.status,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Stripe refund failed';
    console.error('[admin/refund] error:', err);
    return NextResponse.json({ error: 'refund_failed', message: msg }, { status: 502 });
  }
}