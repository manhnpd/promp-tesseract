import { NextResponse, type NextRequest } from 'next/server';
import {
  dataMarkSaleSucceeded,
  dataMarkSaleDisputed,
  dataClearSaleDisputed,
  dataMarkSaleRefunded,
} from '@/lib/marketplace/queries';
import {
  getStripe,
  isWebhookEventProcessed,
  recordWebhookEvent,
} from '@/lib/subscriptions';
import { logAudit } from '@/lib/audit';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';
import { queryOne } from '@/lib/db';

export const runtime = 'nodejs';

/**
 * Stripe webhook for marketplace events. Currently handles:
 *   - payment_intent.succeeded → mark sale succeeded + grant license
 *   - payment_intent.payment_failed → mark sale failed
 *   - account.updated → sync charges_enabled / payouts_enabled
 *
 * Connect this endpoint to a SECOND webhook in the Stripe dashboard
 * (separate from the subscription webhook), listening to the events above.
 */
export async function POST(req: NextRequest) {
  const stripe = getStripe();
  if (!stripe) return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });

  const secret = process.env.STRIPE_WEBHOOK_SECRET_MARKETPLACE;
  if (!secret) {
    return NextResponse.json({ error: 'webhook_secret_not_set' }, { status: 503 });
  }

  const sig = req.headers.get('stripe-signature');
  if (!sig) return NextResponse.json({ error: 'no_signature' }, { status: 400 });

  const rawBody = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'signature verification failed';
    console.error('[marketplace/webhook] signature error:', msg);
    return NextResponse.json({ error: 'invalid_signature', message: msg }, { status: 400 });
  }

  // Dedup: namespace as `mp_stripe:<event.id>` so we don't collide with
  // the subscription Stripe webhook (different secrets, different events).
  // Without this, a Stripe retry could double-process marketplace sales.
  if (await isWebhookEventProcessed('mp_stripe', event.id)) {
    return NextResponse.json({ received: true, dedup: true });
  }

  try {
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        const sale = await dataMarkSaleSucceeded(pi.id);
        if (sale) {
          // Phase 5: invalidate the admin billing dashboard memo so the
          // new marketplace revenue shows up on the next render without
          // waiting for the 60s memo TTL. Best-effort.
          try {
            invalidateAdminMetricsCache();
          } catch (err) {
            console.error('[marketplace/webhook] metrics cache invalidation failed', err);
          }
          await logAudit({
            action: 'marketplace_sale_succeeded',
            targetType: 'system',
            targetId: String(sale.id),
            metadata: {
              listing_id: sale.listing_id,
              buyer_id: sale.buyer_id,
              seller_id: sale.seller_id,
              amount_cents: sale.amount_cents,
              platform_fee_cents: sale.platform_fee_cents,
            },
          }).catch(() => {/* noop */});
        }
        break;
      }
      case 'payment_intent.payment_failed':
      case 'payment_intent.canceled': {
        // Mark sale failed (or delete pending row). Lightweight: just log.
        const pi = event.data.object;
        await logAudit({
          action: 'marketplace_payment_failed',
          targetType: 'system',
          targetId: String(pi.id),
          metadata: { reason: pi.last_payment_error?.message ?? event.type },
        }).catch(() => {/* noop */});
        break;
      }
      case 'account.updated': {
        const acct = event.data.object;
        // Best-effort: log so we can audit, but the /api/marketplace/onboard
        // GET path is what actually syncs our DB.
        await logAudit({
          action: 'marketplace_account_updated',
          targetType: 'system',
          targetId: acct.id,
          metadata: {
            charges_enabled: acct.charges_enabled,
            payouts_enabled: acct.payouts_enabled,
            details_submitted: acct.details_submitted,
          },
        }).catch(() => {/* noop */});
        break;
      }

      case 'charge.dispute.created': {
        // Buyer disputed a marketplace charge. Mark sale as disputed so
        // admin dashboard can review. Seller can be notified separately.
        const dispute = event.data.object as { id: string; charge?: string | { id?: string } | null; amount?: number; reason?: string };
        const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id;
        if (chargeId) {
          // Find sale by stripe_payment_intent_id (the charge's PI)
          const charge = await stripe.charges.retrieve(chargeId).catch(() => null);
          const piId = charge && typeof charge.payment_intent === 'string' ? charge.payment_intent : null;
          if (piId) {
            const sale = await queryOne<{ id: number; listing_id: number; buyer_id: number; seller_id: number } | null>(
              `SELECT id, listing_id, buyer_id, seller_id FROM marketplace_sales WHERE stripe_payment_intent_id = ?`,
              [piId],
            );
            if (sale) {
              await dataMarkSaleDisputed(Number(sale.id));
              await logAudit({
                action: 'marketplace_dispute_opened',
                targetType: 'system',
                targetId: String(sale.id),
                metadata: {
                  dispute_id: dispute.id,
                  amount: dispute.amount,
                  reason: dispute.reason,
                  buyer_id: sale.buyer_id,
                  listing_id: sale.listing_id,
                },
              }).catch(() => {/* noop */});
            }
          }
        }
        break;
      }

      case 'charge.dispute.closed': {
        // Dispute resolved. If we won, clear the disputed flag. If we lost,
        // Stripe will have already issued a chargeback — we still clear the
        // flag since the dispute is no longer active.
        const dispute = event.data.object as { id: string; charge?: string | { id?: string } | null; status?: string };
        const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge?.id;
        if (chargeId) {
          const charge = await stripe.charges.retrieve(chargeId).catch(() => null);
          const piId = charge && typeof charge.payment_intent === 'string' ? charge.payment_intent : null;
          if (piId) {
            const sale = await queryOne<{ id: number } | null>(
              `SELECT id FROM marketplace_sales WHERE stripe_payment_intent_id = ?`,
              [piId],
            );
            if (sale) {
              await dataClearSaleDisputed(Number(sale.id));
              await logAudit({
                action: 'marketplace_dispute_closed',
                targetType: 'system',
                targetId: String(sale.id),
                metadata: { dispute_id: dispute.id, status: dispute.status },
              }).catch(() => {/* noop */});
            }
          }
        }
        break;
      }

      case 'charge.refunded': {
        // Refund happened (could be admin-triggered or Stripe-dashboard).
        // Idempotently mark the sale refunded.
        const charge = event.data.object as { id: string; payment_intent?: string | { id?: string } | null; amount_refunded?: number; refunds?: { data?: Array<{ id: string; reason?: string }> } };
        const piId = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id;
        if (piId) {
          const sale = await queryOne<{ id: number; amount_cents: number } | null>(
            `SELECT id, amount_cents FROM marketplace_sales WHERE stripe_payment_intent_id = ?`,
            [piId],
          );
          if (sale) {
            const latestRefund = charge.refunds?.data?.[0];
            await dataMarkSaleRefunded(
              Number(sale.id),
              latestRefund?.id ?? `auto-${Date.now()}`,
              latestRefund?.reason ?? 'stripe_dashboard_refund',
            );
            await logAudit({
              action: 'marketplace_sale_refunded_auto',
              targetType: 'system',
              targetId: String(sale.id),
              metadata: { amount_refunded: charge.amount_refunded, amount_cents: sale.amount_cents },
            }).catch(() => {/* noop */});
          }
        }
        break;
      }
      default:
        // Unhandled event type — ignore silently (Stripe may send many)
        break;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'handler error';
    console.error('[marketplace/webhook] handler error:', msg);
    // Return 500 so Stripe retries
    return NextResponse.json({ error: 'handler_failed', message: msg }, { status: 500 });
  }

  await recordWebhookEvent('mp_stripe', event.id, event.type);
  return NextResponse.json({ received: true });
}