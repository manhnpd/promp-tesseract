/**
 * Cron: automated dunning email run
 *
 * POST /api/cron/dunning-run
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev
 *   (no CRON_SECRET configured) the call is allowed through so a
 *   developer can trigger it manually with
 *   `curl -X POST http://localhost:3000/api/cron/dunning-run`.
 *
 * Phase D (D3): automates the dunning email flow that previously
 * required an admin to click "Send reminder" on the dashboard. Every
 * 12 hours we walk the dunning queue and send a payment-failure email
 * to each user that hasn't been reminded in the last 24h. The email
 * itself is the same `paymentFailedEmail` template the admin's manual
 * nudge uses — the only difference is who triggers the send.
 *
 * Escalation ladder (the failureCount decides copy):
 *   1 → "your card was declined, please update"
 *   2 → same + "(lần thứ 2 liên tiếp)" inline
 *   3+ → same + warning that the account will downgrade on the next
 *        scheduled retry. We do NOT auto-downgrade here — that's an
 *        irreversible action reserved for the gateway's smart-retry
 *        exhaustion event, surfaced via the admin dashboard.
 *
 * Debounce: writes `dunning_auto_sent` to audit_log keyed by userId so
 * the same user doesn't get a fresh email on every 12h tick. The
 * dedupe window is 24h, so a user who keeps failing payments for a
 * week receives ~7 emails — one per day — instead of 14 (every 12h).
 *
 * Returns `{ ok, scanned, sent, debounced, errors }` for the Vercel
 * cron monitor + PostHog.
 *
 * Schedule: every 12 hours (offset to avoid the :00 stampede).
 */

import { NextResponse, type NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users as usersTable,
  subscriptions as subscriptionsTable,
} from '@/lib/drizzle/schema.sqlite';
import { sql } from 'drizzle-orm';
import { sendEmail, paymentFailedEmail } from '@/lib/email';
import { logAudit, listAuditPaginated } from '@/lib/repos/audit';
import { captureServer } from '@/lib/observability.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DEDUPE_WINDOW_HOURS = 24;
const MAX_FAILURE_COUNT = 99; // safety: cap to avoid template weirdness

interface DunningUserRow {
  user_id: number;
  email: string | null;
  plan: string | null;
  payment_failed_count: number | null;
  last_payment_failed_at: string | null;
}

export async function GET(_req: NextRequest) {
  // 405 — Vercel Cron uses POST here. Returning a hint keeps accidental
  // GETs from "succeeding" silently with an empty body.
  return NextResponse.json(
    {
      error: 'method_not_allowed',
      hint: 'POST with Authorization: Bearer <CRON_SECRET>',
    },
    { status: 405 },
  );
}

export async function POST(req: NextRequest) {
  // 1. Bearer auth (same pattern as the other cron routes).
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied = auth.startsWith('Bearer ')
      ? auth.slice('Bearer '.length)
      : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  // 2. Pull the dunning queue directly from the DB (don't go through
  // `getDunningQueue` since its 60s memo would mask cron freshness).
  let queue: DunningUserRow[] = [];
  try {
    const dbClient = getSqliteClient();
    const rows = await dbClient
      .select({
        user_id: usersTable.id,
        email: usersTable.email,
        plan: subscriptionsTable.plan,
        payment_failed_count: subscriptionsTable.paymentFailedCount,
        last_payment_failed_at: subscriptionsTable.lastPaymentFailedAt,
      })
      .from(subscriptionsTable)
      .innerJoin(usersTable, eq(usersTable.id, subscriptionsTable.userId))
      .where(sql`COALESCE(${subscriptionsTable.paymentFailedCount}, 0) > 0`)
      .orderBy(sql`${subscriptionsTable.paymentFailedCount} DESC`);
    queue = rows as unknown as DunningUserRow[];
  } catch (err) {
    console.error('[cron/dunning-run] queue query failed', err);
    return NextResponse.json(
      { ok: false, error: 'queue_query_failed' },
      { status: 500 },
    );
  }

  if (queue.length === 0) {
    console.log('[cron/dunning-run] queue empty — nothing to do');
    return NextResponse.json({
      ok: true,
      scanned: 0,
      sent: 0,
      debounced: 0,
      errors: [],
    });
  }

  // 3. Build the dedupe set: which user IDs already got a dunning email
  // inside the dedupe window? One query, in memory — cheap relative to
  // the per-user email work that follows.
  const sinceIso = new Date(
    Date.now() - DEDUPE_WINDOW_HOURS * 60 * 60_000,
  ).toISOString();
  const alreadySent = new Set<number>();
  try {
    const page = await listAuditPaginated({
      action: 'dunning_auto_sent',
      since: sinceIso,
      limit: 500,
    });
    for (const entry of page.entries) {
      const meta = entry.metadata as { user_id?: number } | null;
      if (typeof meta?.user_id === 'number') {
        alreadySent.add(meta.user_id);
      }
    }
  } catch (err) {
    // Don't block the run on a failed dedupe query — fall back to "send
    // to everyone", which the dedupe-window itself bounds. Better to
    // over-send than miss a real failure.
    console.error('[cron/dunning-run] audit_log query failed', err);
  }

  // 4. Walk the queue. Skip users without an email address (no way to
  // contact them) and users already reminded inside the window.
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  let sent = 0;
  let debounced = 0;
  const errors: string[] = [];
  const sentUserIds: number[] = [];

  for (const row of queue) {
    if (!row.email) continue;
    if (alreadySent.has(Number(row.user_id))) {
      debounced += 1;
      continue;
    }
    const failureCount = Math.min(
      Math.max(Number(row.payment_failed_count ?? 1), 1),
      MAX_FAILURE_COUNT,
    );
    const plan = (row.plan === 'team' ? 'team' : 'pro') as 'pro' | 'team';

    const template = paymentFailedEmail({
      name: null,
      plan,
      failureCount,
      appUrl,
    });

    try {
      const result = await sendEmail({
        to: row.email,
        subject: template.subject,
        html: template.html,
        text: template.text,
      });
      if (result.sent) {
        sent += 1;
        sentUserIds.push(Number(row.user_id));
      } else {
        errors.push(`user ${row.user_id}: send_failed`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(
        `[cron/dunning-run] email to user ${row.user_id} (${row.email}) failed:`,
        err,
      );
      errors.push(`user ${row.user_id}: ${message}`);
    }
  }

  // 5. Emit a single analytics event for the batch so dashboards can
  // show "dunning sent today" without per-user noise.
  captureServer('dunning_run_completed', {
    window: `${DEDUPE_WINDOW_HOURS}h` as const,
    scanned: queue.length,
    sent,
    debounced,
    error_count: errors.length,
  });

  // 6. Per-user audit rows so subsequent ticks dedupe correctly.
  // We log AFTER sending so a per-user failure doesn't poison the
  // debounce state for the next run.
  for (const userId of sentUserIds) {
    try {
      await logAudit({
        action: 'dunning_auto_sent',
        targetType: 'user',
        targetId: String(userId),
        metadata: {
          user_id: userId,
          sent_at: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error(
        `[cron/dunning-run] logAudit failed for user ${userId}:`,
        err,
      );
    }
  }

  console.log(
    `[cron/dunning-run] scanned=${queue.length} sent=${sent} debounced=${debounced} errors=${errors.length}`,
  );

  return NextResponse.json({
    ok: true,
    scanned: queue.length,
    sent,
    debounced,
    errors,
  });
}
