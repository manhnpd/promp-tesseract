import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getAdminBillingMetrics } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

/**
 * GET /api/admin/billing/metrics — admin billing dashboard data.
 *
 * Admin-only. Aggregates the five metrics modules:
 *   - MRR (current + 6-month trend)
 *   - ARPU (revenue / paying users this month)
 *   - Conversion funnel (4 stages, derived from audit + subscriptions)
 *   - Provider mix (Stripe / PayOS / VietQR share of paid invoices)
 *   - Dunning queue (subs with payment_failed_count > 0)
 *
 * Each underlying call is independently try/caught inside the metrics
 * library, so a single failing query doesn't take down the whole
 * dashboard — the caller still gets a 200 with empty/zero buckets.
 */
export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const metrics = await getAdminBillingMetrics();
    // Memo is 60s in src/lib/admin-billing-metrics.ts. Mirror that
    // lifetime in Cache-Control so the browser doesn't re-fetch
    // before the server would return a fresh result anyway.
    return NextResponse.json(metrics, {
      headers: { 'Cache-Control': 'private, max-age=60' },
    });
  } catch (err) {
    console.error('[api/admin/billing/metrics] aggregation failed', err);
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
