/**
 * Cron: webhook fail-rate alert
 *
 * POST /api/cron/webhook-fail-rate
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev
 *   (no CRON_SECRET configured) the call is allowed through so a
 *   developer can trigger it manually with
 *   `curl -X POST http://localhost:3000/api/cron/webhook-fail-rate`.
 *
 * Detects when any payment gateway's webhook failure ratio in the last
 * 1 hour crosses a threshold, then:
 *
 *   1. Emits a `webhook_failure_rate_high` analytics event via
 *      `captureServer(...)` on every tick where any gateway breaches.
 *      PostHog dashboards can layer their own threshold alert on top
 *      for redundant detection.
 *   2. Emails every admin in `ADMIN_EMAILS` (best-effort) — but ONLY
 *      for gateways that haven't already been alerted in the current
 *      breach window. Debounce state lives in `audit_log` keyed by
 *      `action='webhook_fail_rate_alerted'` with `metadata.gateway`.
 *      When a gateway's rate recovers (drops below threshold) the
 *      audit row ages out, so the next breach re-fires.
 *
 * Defaults (env-tunable):
 *   - WEBHOOK_FAIL_RATE_THRESHOLD_PCT  default 1 (%)
 *   - WEBHOOK_FAIL_RATE_MIN_VOLUME     default 50 (requests/hour, to
 *                                        avoid alerting on a single
 *                                        failure in a quiet hour)
 *
 * Returns `{ ok, scanned, breaches, emailed_admins, errors }` for the
 * Vercel cron monitor + PostHog / logs.
 *
 * Schedule: hourly, offset to `7 * * * *` to avoid the :00 stampede.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { processedEvents } from '@/lib/drizzle/schema.sqlite';
import { ensureBillingSchema } from '@/lib/repos/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { sendEmail, webhookFailRateAlertEmail } from '@/lib/email';
import { getAdminEmails } from '@/lib/admin';
import { logAudit, listAuditPaginated } from '@/lib/repos/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface GatewayStatRow {
  gateway: string;
  total: number;
  failed: number;
}

interface GatewayBreach {
  gateway: string;
  total: number;
  failed: number;
  rate_pct: number;
}

const DEFAULT_THRESHOLD_PCT = 1;
const DEFAULT_MIN_VOLUME = 50;
const WINDOW_HOURS = 1;

function loadThresholds(): { ratePct: number; minVolume: number } {
  const pct = Number(process.env.WEBHOOK_FAIL_RATE_THRESHOLD_PCT);
  const vol = Number(process.env.WEBHOOK_FAIL_RATE_MIN_VOLUME);
  return {
    ratePct:
      Number.isFinite(pct) && pct > 0 && pct <= 100 ? pct : DEFAULT_THRESHOLD_PCT,
    minVolume:
      Number.isFinite(vol) && vol > 0 ? vol : DEFAULT_MIN_VOLUME,
  };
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
  // 1. Bearer auth (same pattern as usage-alert).
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  const thresholds = loadThresholds();
  const cutoff = new Date(Date.now() - WINDOW_HOURS * 60 * 60_000).toISOString();

  // 2. Per-gateway stats from `processed_events`. Outcome is encoded in
  //    `type` — the same row that webhook handlers write for dedup. The
  //    LIKE patterns cover: '.failed', '.amount_mismatch', '.expired'.
  let rows: GatewayStatRow[] = [];
  try {
    const dbClient = getSqliteClient();
    const grouped = await dbClient
      .select({
        gateway: processedEvents.gateway,
        total: sql<number>`COUNT(*)`.as('total'),
        failed: sql<number>`SUM(CASE WHEN ${processedEvents.type} LIKE '%failed%' OR ${processedEvents.type} LIKE '%amount_mismatch%' OR ${processedEvents.type} LIKE '%expired%' THEN 1 ELSE 0 END)`.as('failed'),
      })
      .from(processedEvents)
      .where(sql`${processedEvents.processedAt} >= ${cutoff}`)
      .groupBy(processedEvents.gateway);
    rows = grouped.map((g) => ({
      gateway: g.gateway ?? '',
      total: Number(g.total),
      failed: Number(g.failed ?? 0),
    }));
  } catch (err) {
    console.error('[cron/webhook-fail-rate] processed_events query failed', err);
    return NextResponse.json(
      { ok: false, error: 'processed_events_query_failed' },
      { status: 500 },
    );
  }

  // 3. Compute breach list — gateways that cross BOTH rate and volume
  //    thresholds. Volume floor prevents alerting on 1/1 in a quiet hour.
  const breaches: GatewayBreach[] = [];
  for (const r of rows) {
    const total = Number(r.total ?? 0);
    const failed = Number(r.failed ?? 0);
    if (total < thresholds.minVolume) continue;
    const ratePct = total > 0 ? (failed / total) * 100 : 0;
    if (ratePct >= thresholds.ratePct) {
      breaches.push({
        gateway: r.gateway,
        total,
        failed,
        rate_pct: Number(ratePct.toFixed(2)),
      });
    }
  }

  // 4. If no breaches, log a one-liner for cron-monitor visibility and
  //    return early. No email, no analytics event.
  if (breaches.length === 0) {
    console.log(
      `[cron/webhook-fail-rate] scanned=${rows.length} gateways, no breaches (threshold=${thresholds.ratePct}%, min_volume=${thresholds.minVolume})`,
    );
    return NextResponse.json({
      ok: true,
      scanned: rows.length,
      breaches: [],
      emailed_admins: 0,
      thresholds: { rate_pct: thresholds.ratePct, min_volume: thresholds.minVolume },
      window: `${WINDOW_HOURS}h`,
      errors: [],
    });
  }

  // 5. Always emit the analytics event so PostHog / Sentry capture the
  //    signal even if no admin email goes out (no admins configured,
  //    Resend missing, etc.). `captureServer` never throws.
  const totalAll = rows.reduce((acc, r) => acc + Number(r.total ?? 0), 0);
  const failedAll = rows.reduce((acc, r) => acc + Number(r.failed ?? 0), 0);
  const ratePctAll = totalAll > 0 ? Number(((failedAll / totalAll) * 100).toFixed(2)) : 0;

  captureServer('webhook_failure_rate_high', {
    window: `${WINDOW_HOURS}h` as const,
    per_gateway: breaches,
    total: totalAll,
    failed: failedAll,
    rate_pct: ratePctAll,
    thresholds: {
      rate_pct: thresholds.ratePct,
      min_volume: thresholds.minVolume,
    },
    // Filled in below after we know the email count.
    emailed_admins: 0,
  });

  // 6. Debounce: only email if no prior `webhook_fail_rate_alerted` audit
  //    entry for this gateway in the current breach window. When the
  //    gateway's rate drops below the threshold, the entry ages out and
  //    the next breach re-fires.
  const sinceIso = cutoff;
  const priorAlerts: Set<string> = new Set();
  try {
    const page = await listAuditPaginated({
      action: 'webhook_fail_rate_alerted',
      since: sinceIso,
      limit: 200,
    });
    for (const entry of page.entries) {
      const meta = entry.metadata as { gateway?: string } | null;
      if (meta?.gateway) priorAlerts.add(meta.gateway);
    }
  } catch (err) {
    // If audit read fails, fall through to alerting everyone — better
    // to over-alert than miss a real outage.
    console.error('[cron/webhook-fail-rate] audit_log query failed', err);
  }

  const newBreaches = breaches.filter((b) => !priorAlerts.has(b.gateway));
  const adminEmails = Array.from(getAdminEmails());
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  let emailedAdmins = 0;
  const errors: string[] = [];

  if (newBreaches.length === 0) {
    console.log(
      `[cron/webhook-fail-rate] breaches=${breaches.length} but all already alerted in window (${Array.from(priorAlerts).join(',')})`,
    );
  } else if (adminEmails.length === 0) {
    // No admin recipients — record the audit row anyway so subsequent
    // ticks in the same window are debounced, but skip the email send.
    console.log(
      `[cron/webhook-fail-rate] new breaches=${newBreaches.length} but no ADMIN_EMAILS configured; recording audit only`,
    );
  } else {
    const template = webhookFailRateAlertEmail({
      breaches: newBreaches,
      thresholds: { rate_pct: thresholds.ratePct, min_volume: thresholds.minVolume },
      appUrl,
    });

    for (const adminEmail of adminEmails) {
      try {
        const result = await sendEmail({
          to: adminEmail,
          subject: template.subject,
          html: template.html,
          text: template.text,
        });
        if (result.sent) emailedAdmins += 1;
        else errors.push(`email to ${adminEmail}: send_failed`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `[cron/webhook-fail-rate] email to ${adminEmail} failed:`,
          err,
        );
        errors.push(`email to ${adminEmail}: ${message}`);
      }
    }
  }

  // 7. Record debounce state — one audit row per new breach, so the
  //    next tick within the same hour can detect "already alerted".
  for (const b of newBreaches) {
    try {
      await logAudit({
        action: 'webhook_fail_rate_alerted',
        targetType: 'system',
        targetId: b.gateway,
        metadata: {
          gateway: b.gateway,
          total: b.total,
          failed: b.failed,
          rate_pct: b.rate_pct,
          window: `${WINDOW_HOURS}h`,
        },
      });
    } catch (err) {
      console.error(
        `[cron/webhook-fail-rate] logAudit failed for ${b.gateway}:`,
        err,
      );
    }
  }

  console.log(
    `[cron/webhook-fail-rate] scanned=${rows.length} breaches=${breaches.length} new=${newBreaches.length} emailed_admins=${emailedAdmins}`,
  );

  return NextResponse.json({
    ok: true,
    scanned: rows.length,
    breaches,
    new_breaches: newBreaches.map((b) => b.gateway),
    emailed_admins: emailedAdmins,
    thresholds: { rate_pct: thresholds.ratePct, min_volume: thresholds.minVolume },
    window: `${WINDOW_HOURS}h`,
    errors,
  });
}
