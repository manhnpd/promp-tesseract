/**
 * Cron: usage alert
 *
 * POST /api/cron/usage-alert
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev
 *   (no CRON_SECRET configured) the call is allowed through so a
 *   developer can trigger it manually with
 *   `curl -X POST http://localhost:3000/api/cron/usage-alert`.
 *
 * Detects users consuming LLM tokens at an abnormally high rate and
 * alerts the admin team. Two thresholds:
 *
 *   1. **Daily** — sum of `tokens_in + tokens_out` from `enhance_events`
 *      in the last 24h >= `LLM_DAILY_TOKEN_ALERT` (default 100k tokens
 *      ≈ $3-5 LLM cost). Catches runaway loops / abuse.
 *
 *   2. **Monthly** — `tokens_used / tokens_quota >= LLM_MONTHLY_TOKEN_ALERT_PCT`
 *      (default 80%). Catches accounts near their cap that may churn
 *      because they're about to hit the wall.
 *
 * For each user crossing a threshold we:
 *   - Emit a `usage_alert` event via `captureServer(...)` so it shows
 *     up in the analytics funnel alongside payment events.
 *   - Best-effort email every admin in `ADMIN_EMAILS`. One failed send
 *     must NOT abort the rest of the run.
 *
 * Per-user errors are caught so a single bad row can't break the cron.
 * Returns `{ ok: true, alerts_sent: N, errors: [...] }` for the Vercel
 * cron monitor + PostHog / logs.
 *
 * Schedule: every 6 hours. See vercel.json for the cron expression.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { gt, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users as usersTable, enhanceEvents } from '@/lib/drizzle/schema.sqlite';
import {
  DEFAULT_USAGE_ALERT_CONFIG,
  isUsageAlert,
  type UsageAlertConfig,
} from '@/lib/repos/subscriptions';
import { captureServer } from '@/lib/observability.server';
import { sendEmail, isResendConfigured } from '@/lib/email';
import { getAdminEmails } from '@/lib/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface UserRow {
  id: number;
  email: string;
  name: string | null;
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string | null;
}

interface DailyTokenSumRow {
  user_id: number;
  daily_tokens: number;
}

function loadConfig(): UsageAlertConfig {
  // Env-tunable; falls back to the constants in subscriptions.ts.
  // `Number(undefined) || default` gives us the right behavior for
  // empty strings, NaN, and 0 — we never want 0 to silently disable
  // the daily threshold, so we lean on `||` rather than `??`.
  const daily = Number(process.env.LLM_DAILY_TOKEN_ALERT);
  const pct = Number(process.env.LLM_MONTHLY_TOKEN_ALERT_PCT);
  return {
    dailyThreshold:
      Number.isFinite(daily) && daily > 0
        ? daily
        : DEFAULT_USAGE_ALERT_CONFIG.dailyThreshold,
    monthlyThresholdPct:
      Number.isFinite(pct) && pct > 0 && pct <= 100
        ? pct
        : DEFAULT_USAGE_ALERT_CONFIG.monthlyThresholdPct,
  };
}

function renderAlertHtml(args: {
  user: UserRow;
  dailyTokens: number;
  reasons: Array<'daily' | 'monthly'>;
  config: UsageAlertConfig;
}): string {
  const { user, dailyTokens, reasons, config } = args;
  const pct =
    user.tokens_quota > 0
      ? Math.round((user.tokens_used / user.tokens_quota) * 100)
      : 0;
  const reasonText = reasons
    .map((r) =>
      r === 'daily'
        ? 'spike in last 24h'
        : 'monthly quota near cap',
    )
    .join(' + ');
  const appUrl =
    (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#dc2626;margin:0 0 16px 0;">LLM usage alert</h1>
    <p>User <strong>${escapeHtml(user.email)}</strong> (id <code>${user.id}</code>) crossed the configured threshold.</p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;">
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Reason</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${escapeHtml(reasonText)}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Tokens this month</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${user.tokens_used.toLocaleString('en-US')} / ${user.tokens_quota.toLocaleString('en-US')} (${pct}%)</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Tokens last 24h</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">${dailyTokens.toLocaleString('en-US')}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #eee;">Daily threshold</td>
        <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;">${config.dailyThreshold.toLocaleString('en-US')}</td>
      </tr>
      <tr>
        <td style="padding:8px 0;">Monthly threshold</td>
        <td style="padding:8px 0;text-align:right;">${config.monthlyThresholdPct}%</td>
      </tr>
    </table>
    <p><a href="${appUrl}/admin/users/${user.id}" style="display:inline-block;padding:10px 18px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;">Open user</a></p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;margin:0;">Automated alert from PrompTesseract · <code>/api/cron/usage-alert</code></p>
  </div>`;
}

function renderAlertText(args: {
  user: UserRow;
  dailyTokens: number;
  reasons: Array<'daily' | 'monthly'>;
  config: UsageAlertConfig;
}): string {
  const { user, dailyTokens, reasons, config } = args;
  const pct =
    user.tokens_quota > 0
      ? Math.round((user.tokens_used / user.tokens_quota) * 100)
      : 0;
  const reasonText = reasons
    .map((r) => (r === 'daily' ? 'spike in last 24h' : 'monthly quota near cap'))
    .join(' + ');
  const appUrl =
    (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  return [
    `LLM usage alert — user ${user.email} (id=${user.id})`,
    '',
    `Reason: ${reasonText}`,
    `Tokens this month : ${user.tokens_used} / ${user.tokens_quota} (${pct}%)`,
    `Tokens last 24h   : ${dailyTokens}`,
    `Daily threshold   : ${config.dailyThreshold}`,
    `Monthly threshold : ${config.monthlyThresholdPct}%`,
    '',
    `Open user: ${appUrl}/admin/users/${user.id}`,
    '',
    '— PrompTesseract /api/cron/usage-alert',
  ].join('\n');
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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
  // 1. Bearer auth.
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  const config = loadConfig();
  const cutoff24h = new Date(Date.now() - 24 * 60 * 60_000).toISOString();

  // 2. Pull candidate users (anyone with tokens_used > 0 — the actual
  //    filter happens in `isUsageAlert` so we can unit-test the rule
  //    without touching the DB).
  const dbClient = getSqliteClient();
  const usersList: UserRow[] = await dbClient
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      tokens_used: usersTable.tokensUsed,
      tokens_quota: usersTable.tokensQuota,
      tokens_reset_at: usersTable.tokensResetAt,
    })
    .from(usersTable)
    .where(
      sql`${usersTable.tokensUsed} > 0 OR ${usersTable.id} IN (SELECT DISTINCT ${enhanceEvents.userId} FROM ${enhanceEvents} WHERE ${enhanceEvents.createdAt} >= ${cutoff24h})`,
    );

  // 3. Per-user daily token sum from the last 24h. Best-effort — a
  //    missing or empty table shouldn't break the run.
  const dailySums = new Map<number, number>();
  try {
    const rows = await dbClient
      .select({
        userId: enhanceEvents.userId,
        dailyTokens: sql<number>`COALESCE(SUM(${enhanceEvents.tokensIn} + ${enhanceEvents.tokensOut}), 0)`.as('daily_tokens'),
      })
      .from(enhanceEvents)
      .where(sql`${enhanceEvents.createdAt} >= ${cutoff24h}`)
      .groupBy(enhanceEvents.userId);
    for (const r of rows) dailySums.set(Number(r.userId), Number(r.dailyTokens ?? 0));
  } catch (err) {
    console.error('[cron/usage-alert] enhance_events query failed', err);
  }

  const users = usersList;

  // 4. Run the threshold check per user. Catching per-row errors keeps
  //    one bad row from breaking the whole run.
  const flagged: Array<{
    user: UserRow;
    dailyTokens: number;
    reasons: Array<'daily' | 'monthly'>;
  }> = [];
  const errors: string[] = [];

  for (const user of users) {
    try {
      const dailyTokens = dailySums.get(user.id) ?? 0;
      const result = isUsageAlert({
        tokensUsed: user.tokens_used,
        tokensQuota: user.tokens_quota,
        dailyTokensLast24h: dailyTokens,
        config,
      });
      if (result.flagged) {
        flagged.push({ user, dailyTokens, reasons: result.reasons });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[cron/usage-alert] check failed for user ${user.id}:`, err);
      errors.push(`user ${user.id}: ${message}`);
    }
  }

  // 5. Emit analytics events + email admins (best-effort).
  const adminEmails = Array.from(getAdminEmails());
  const emailConfigured = isResendConfigured();
  let alertsSent = 0;

  for (const { user, dailyTokens, reasons } of flagged) {
    // Analytics — always. captureServer never throws and falls back to
    // console.info when PostHog isn't configured.
    captureServer('usage_alert', {
      user_id: user.id,
      email: user.email,
      tokens_used: user.tokens_used,
      tokens_quota: user.tokens_quota,
      daily_tokens_24h: dailyTokens,
      reasons,
      thresholds: {
        daily: config.dailyThreshold,
        monthly_pct: config.monthlyThresholdPct,
      },
    });

    // Email: best-effort, one admin's failure must NOT abort the loop.
    if (adminEmails.length === 0) {
      // No admins configured — captureServer already recorded the
      // event, so count this as a successful "alert" (the data reached
      // our funnel). The Vercel log line at the end will tell the
      // operator why no email went out.
      alertsSent += 1;
      console.log(
        `[cron/usage-alert] ${user.email} flagged (reasons=${reasons.join('|')}); no ADMIN_EMAILS configured`,
      );
      continue;
    }

    if (!emailConfigured) {
      // Dry-run path: Resend isn't set up, so the email helper logs to
      // console. Count it as sent so the cron monitor doesn't keep
      // alerting that "alerts went out" — the in-memory log already
      // surfaces the alert during dev.
      alertsSent += 1;
      continue;
    }

    for (const adminEmail of adminEmails) {
      try {
        const result = await sendEmail({
          to: adminEmail,
          subject: `[PrompTesseract] Usage alert — ${user.email} crossed threshold`,
          html: renderAlertHtml({ user, dailyTokens, reasons, config }),
          text: renderAlertText({ user, dailyTokens, reasons, config }),
        });
        if (result.sent) alertsSent += 1;
        else errors.push(`email to ${adminEmail} for user ${user.id}: send_failed`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `[cron/usage-alert] email to ${adminEmail} for user ${user.id} failed:`,
          err,
        );
        errors.push(`email to ${adminEmail} for user ${user.id}: ${message}`);
      }
    }
  }

  console.log('[cron/usage-alert] alerts_sent:', alertsSent);

  return NextResponse.json({
    ok: true,
    alerts_sent: alertsSent,
    flagged_users: flagged.length,
    scanned_users: users.length,
    thresholds: {
      daily: config.dailyThreshold,
      monthly_pct: config.monthlyThresholdPct,
    },
    errors,
  });
}