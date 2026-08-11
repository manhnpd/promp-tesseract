/**
 * Cron: cleanup-payment-tables
 *
 * POST /api/cron/cleanup-payment-tables
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev (no
 *   CRON_SECRET configured) the call is allowed through so a developer can
 *   trigger it manually with `curl -X POST http://localhost:3000/api/cron/cleanup-payment-tables`.
 *
 * Sweeps three tables that would otherwise grow unbounded:
 *
 *   1. `vietqr_payments` rows with `status='pending'` past `expires_at + 1h`
 *      → flipped to `status='expired'` (admin list then hides them; they
 *      won't be processed by future webhooks).
 *
 *   2. `processed_events` rows older than 90 days → DELETED. Webhook dedup
 *      keys are replay-window-only; we don't need 6-month-old entries and
 *      a stale dedup table can mask a real replay bug.
 *
 *   3. `daily_call_counter` rows older than 7 days → DELETED. Daily limits
 *      reset on the day roll so anything older is stale.
 *
 * Returns counts so the cron monitor can plot the trend.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { and, eq, lt } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  vietqrPayments,
  processedEvents,
  dailyCallCounter,
} from '@/lib/drizzle/schema.sqlite';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ONE_HOUR_MS = 60 * 60_000;
const NINETY_DAYS_MS = 90 * 24 * 60 * 60_000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60_000;

export async function POST(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied =
      auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  const dbClient = getSqliteClient();

  const nowIso = new Date().toISOString();
  const expireCutoffIso = new Date(Date.now() - ONE_HOUR_MS).toISOString();
  const eventsCutoffIso = new Date(Date.now() - NINETY_DAYS_MS).toISOString();
  const dailyCutoffIso = new Date(Date.now() - SEVEN_DAYS_MS).toISOString();

  // 1. Expire stale pending VietQR rows. Only flip status='pending' rows
  //    — 'succeeded' / 'confirmed' / 'failed' / 'refunded' are immutable
  //    historical states that admin should still see.
  let expiredVietqr = 0;
  try {
    const result = await dbClient
      .update(vietqrPayments)
      .set({ status: 'expired' })
      .where(
        and(
          eq(vietqrPayments.status, 'pending'),
          lt(vietqrPayments.expiresAt, expireCutoffIso),
        ),
      );
    expiredVietqr = (result as unknown as { changes?: number }).changes ?? 0;
  } catch (err) {
    console.error('[cron/cleanup-payment-tables] vietqr expire failed', err);
  }

  // 2. Prune processed_events older than 90 days.
  let prunedEvents = 0;
  try {
    const result = await dbClient
      .delete(processedEvents)
      .where(lt(processedEvents.processedAt, eventsCutoffIso));
    prunedEvents = (result as unknown as { changes?: number }).changes ?? 0;
  } catch (err) {
    console.error('[cron/cleanup-payment-tables] processed_events prune failed', err);
  }

  // 3. Prune daily_call_counter rows older than 7 days. The `day` column
  //    is text 'YYYY-MM-DD' UTC so string comparison is correct.
  let prunedDaily = 0;
  try {
    const result = await dbClient
      .delete(dailyCallCounter)
      .where(lt(dailyCallCounter.day, dailyCutoffIso.slice(0, 10)));
    prunedDaily = (result as unknown as { changes?: number }).changes ?? 0;
  } catch (err) {
    console.error('[cron/cleanup-payment-tables] daily_call_counter prune failed', err);
  }

  // Quick sanity log
  console.info('[cron/cleanup-payment-tables]', {
    now: nowIso,
    expiredVietqr,
    prunedEvents,
    prunedDaily,
  });

  return NextResponse.json({
    ok: true,
    now: nowIso,
    expiredVietqr,
    prunedEvents,
    prunedDaily,
  });
}

/** GET returns the same shape — useful for a monitoring smoke check. */
export async function GET(req: NextRequest) {
  return POST(req);
}
