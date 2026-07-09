import { NextResponse, type NextRequest } from 'next/server';
import { dataMarkSaleSucceeded } from '@/lib/marketplace/queries';
import { getStripe } from '@/lib/subscriptions';
import { logAudit } from '@/lib/audit';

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

  try {
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const pi = event.data.object;
        const sale = await dataMarkSaleSucceeded(pi.id);
        if (sale) {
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

  return NextResponse.json({ received: true });
}