/**
 * Cron: AI cost budget alert
 *
 * POST /api/cron/ai-cost-alert
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev
 *   (no CRON_SECRET configured) the call is allowed through so a
 *   developer can trigger it manually with
 *   `curl -X POST http://localhost:3000/api/cron/ai-cost-alert`.
 *
 * Phase B (B3): emails the admin team when today's estimated LLM cost
 * crosses the daily budget threshold. Uses the same pricing model as
 * `getAiCostSummary` (src/lib/admin-billing-metrics.ts) so the alert
 * matches what the admin sees on the dashboard.
 *
 * Defaults (env-tunable):
 *   - LLM_DAILY_COST_ALERT_USD  default 5 (USD)
 *
 * Debounce: writes a `ai_cost_budget_alerted` row to `audit_log` keyed
 * by the bucket date so the same breach doesn't fire repeatedly within
 * the same day. The row ages out after 36h so a new breach the next
 * day re-fires automatically.
 *
 * Returns `{ ok, todayUsd, thresholdUsd, breached, emailed_admins }`
 * for the Vercel cron monitor + PostHog.
 *
 * Schedule: every 4 hours. See vercel.json for the cron expression.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { getAiCostSummary } from '@/lib/admin-billing-metrics';
import { captureServer } from '@/lib/observability.server';
import { sendEmail } from '@/lib/email';
import { getAdminEmails } from '@/lib/admin';
import { logAudit, listAuditPaginated } from '@/lib/repos/audit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DEFAULT_DAILY_BUDGET_USD = 5;
const DEBOUNCE_LOOKBACK_HOURS = 36;

function loadDailyBudgetUsd(): number {
  const v = Number(process.env.LLM_DAILY_COST_ALERT_USD);
  return Number.isFinite(v) && v > 0 ? v : DEFAULT_DAILY_BUDGET_USD;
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

  const thresholdUsd = loadDailyBudgetUsd();
  let summary;
  try {
    summary = await getAiCostSummary();
  } catch (err) {
    console.error('[cron/ai-cost-alert] getAiCostSummary failed', err);
    return NextResponse.json(
      { ok: false, error: 'cost_query_failed' },
      { status: 500 },
    );
  }

  const today = summary.today;
  const todayUsd = today.estimatedCostUsd;
  const breached = todayUsd >= thresholdUsd;

  if (!breached) {
    console.log(
      `[cron/ai-cost-alert] today=$${todayUsd.toFixed(4)} under budget=$${thresholdUsd}`,
    );
    return NextResponse.json({
      ok: true,
      today_usd: todayUsd,
      threshold_usd: thresholdUsd,
      breached: false,
      emailed_admins: 0,
    });
  }

  // 2. Debounce: don't re-alert within DEBOUNCE_LOOKBACK_HOURS for the
  // same calendar date. The bucket value is the YYYY-MM-DD key.
  const sinceIso = new Date(
    Date.now() - DEBOUNCE_LOOKBACK_HOURS * 60 * 60_000,
  ).toISOString();
  let priorAlertedForToday = false;
  try {
    const page = await listAuditPaginated({
      action: 'ai_cost_budget_alerted',
      since: sinceIso,
      limit: 50,
    });
    priorAlertedForToday = page.entries.some(
      (e) => (e.metadata as { bucket?: string } | null)?.bucket === today.bucket,
    );
  } catch (err) {
    console.error('[cron/ai-cost-alert] audit_log query failed', err);
  }

  // 3. Always emit the analytics event so PostHog / Sentry capture the
  // signal even when no admin email goes out (no ADMIN_EMAILS configured,
  // Resend missing, debounced, etc.).
  captureServer('ai_cost_budget_exceeded', {
    window: 'daily' as const,
    today_usd: todayUsd,
    threshold_usd: thresholdUsd,
    total_tokens: today.totalTokens,
    request_count: today.requestCount,
    bucket: today.bucket,
    emailed_admins: 0,
  });

  let emailedAdmins = 0;
  const errors: string[] = [];
  const adminEmails = Array.from(getAdminEmails());

  if (priorAlertedForToday) {
    console.log(
      `[cron/ai-cost-alert] bucket=${today.bucket} already alerted in last ${DEBOUNCE_LOOKBACK_HOURS}h — skipping email`,
    );
  } else if (adminEmails.length === 0) {
    console.log(
      '[cron/ai-cost-alert] breach detected but no ADMIN_EMAILS configured; recording audit only',
    );
  } else {
    const subject = `[PrompTesseract] AI cost budget exceeded — $${todayUsd.toFixed(2)} today`;
    const text = [
      `Today's estimated LLM cost has crossed the daily budget.`,
      ``,
      `  Today (${today.bucket}): $${todayUsd.toFixed(4)} USD`,
      `  Threshold:                $${thresholdUsd.toFixed(2)} USD`,
      `  Requests:                 ${today.requestCount}`,
      `  Tokens (in/out):          ${today.totalTokensIn.toLocaleString()} / ${today.totalTokensOut.toLocaleString()}`,
      ``,
      `Per-model breakdown (last 30 days):`,
      ...summary.byModelLast30.map(
        (m) =>
          `  - ${m.model.padEnd(14)} $${m.estimatedCostUsd.toFixed(4)} (${m.requestCount} requests)`,
      ),
    ].join('\n');

    const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#0f172a;">
<p><strong>Today's estimated LLM cost has crossed the daily budget.</strong></p>
<table style="border-collapse:collapse;margin:16px 0;">
  <tr><td style="padding:4px 12px;color:#475569;">Today (${today.bucket})</td><td style="padding:4px 12px;font-weight:600;">$${todayUsd.toFixed(4)} USD</td></tr>
  <tr><td style="padding:4px 12px;color:#475569;">Threshold</td><td style="padding:4px 12px;">$${thresholdUsd.toFixed(2)} USD</td></tr>
  <tr><td style="padding:4px 12px;color:#475569;">Requests</td><td style="padding:4px 12px;">${today.requestCount.toLocaleString()}</td></tr>
  <tr><td style="padding:4px 12px;color:#475569;">Tokens (in / out)</td><td style="padding:4px 12px;">${today.totalTokensIn.toLocaleString()} / ${today.totalTokensOut.toLocaleString()}</td></tr>
</table>
<p style="margin:0 0 8px 0;font-weight:600;">Per-model breakdown (last 30 days)</p>
<ul style="margin:0;padding-left:20px;color:#475569;">
${summary.byModelLast30.map((m) => `<li><code>${m.model}</code> — $${m.estimatedCostUsd.toFixed(4)} (${m.requestCount} requests)</li>`).join('')}
</ul>
<p style="color:#666;font-size:12px;margin-top:24px;">Email tự động từ PrompTesseract · <code>/api/cron/ai-cost-alert</code></p>
</body></html>`;

    for (const adminEmail of adminEmails) {
      try {
        const result = await sendEmail({
          to: adminEmail,
          subject,
          text,
          html,
        });
        if (result.sent) emailedAdmins += 1;
        else errors.push(`email to ${adminEmail}: send_failed`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `[cron/ai-cost-alert] email to ${adminEmail} failed:`,
          err,
        );
        errors.push(`email to ${adminEmail}: ${message}`);
      }
    }
  }

  // 4. Record debounce state so subsequent ticks in the same day don't
  // re-fire. The audit row carries the bucket so a fresh day re-alerts.
  try {
    await logAudit({
      action: 'ai_cost_budget_alerted',
      targetType: 'system',
      targetId: 'llm_budget',
      metadata: {
        bucket: today.bucket,
        today_usd: Number(todayUsd.toFixed(4)),
        threshold_usd: thresholdUsd,
        request_count: today.requestCount,
        total_tokens: today.totalTokens,
        emailed_admins: emailedAdmins,
      },
    });
  } catch (err) {
    console.error('[cron/ai-cost-alert] logAudit failed', err);
  }

  console.log(
    `[cron/ai-cost-alert] bucket=${today.bucket} today=$${todayUsd.toFixed(4)} threshold=$${thresholdUsd} emailed_admins=${emailedAdmins}`,
  );

  return NextResponse.json({
    ok: true,
    today_usd: todayUsd,
    threshold_usd: thresholdUsd,
    breached: true,
    emailed_admins: emailedAdmins,
    errors,
  });
}
