/**
 * Cron: quota warning email
 *
 * POST /api/cron/quota-warning
 *   Protected by CRON_SECRET (Authorization: Bearer <secret>). In dev (no
 *   CRON_SECRET configured) the call is allowed through so a developer can
 *   trigger it manually with `curl -X POST http://localhost:3000/api/cron/quota-warning`.
 *
 * Finds every user whose `tokens_used >= tokens_quota * 0.85` but who have
 * NOT yet hit 100% of their quota, and emails them a heads-up about the
 * remaining balance + the upcoming monthly reset.
 *
 * Scheduled at 09:00 UTC on the 1st of each month — see vercel.json. The day
 * after reset is the moment users start to burn toward their ceiling again.
 */

import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { getSqliteClient } from '@/lib/drizzle';
import { ensureBillingSchema } from '@/lib/subscriptions';
import { sendEmail, isResendConfigured, quotaWarningEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const WARNING_THRESHOLD = 0.85;

interface UserRow {
  id: number;
  email: string;
  name: string | null;
  tokens_used: number;
  tokens_quota: number;
  tokens_reset_at: string;
}

function daysUntil(resetAtIso: string): number {
  const ms = new Date(resetAtIso).getTime() - Date.now();
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.ceil(ms / 86_400_000));
}

export async function POST(req: NextRequest) {
  // 1. Auth: require Bearer <CRON_SECRET> when secret is configured.
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied =
      auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : auth;
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  // 2. Load users in the warning band: >= 85% but < 100% of quota.
  await db.ready();
  await ensureBillingSchema();

  // Phase A (1f): migrated from raw queryAll to Drizzle raw SQL
  // via the shared client. Same query shape; parameterized threshold.
  const client = getSqliteClient();
  const result = await client.run(sql`
    SELECT id, email, name, tokens_used, tokens_quota, tokens_reset_at
       FROM users
      WHERE tokens_quota > 0
        AND tokens_quota < 10000000
        AND tokens_used >= CAST(tokens_quota * ${WARNING_THRESHOLD} AS INTEGER)
        AND tokens_used <  tokens_quota
  `).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const users = (result.rows ?? []).map((r) => ({
    id: Number(r.id),
    email: String(r.email),
    name: r.name == null ? null : String(r.name),
    tokens_used: Number(r.tokens_used),
    tokens_quota: Number(r.tokens_quota),
    tokens_reset_at: String(r.tokens_reset_at ?? ''),
  }));

  const dryRun = !isResendConfigured();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';

  let sent = 0;
  const wouldHave: Array<{ to: string; used: number; quota: number }> = [];

  // 3. Email each user.
  for (const u of users) {
    const tpl = quotaWarningEmail({
      name: u.name,
      used: u.tokens_used,
      quota: u.tokens_quota,
      daysUntilReset: daysUntil(u.tokens_reset_at),
      appUrl,
    });

    if (dryRun) {
      wouldHave.push({ to: u.email, used: u.tokens_used, quota: u.tokens_quota });
      console.log(
        `[cron/quota-warning][dry-run] -> ${u.email}: used=${u.tokens_used}/${u.tokens_quota}`,
      );
      continue;
    }

    const result = await sendEmail({ to: u.email, ...tpl });
    if (result.sent) sent += 1;
  }

  if (dryRun) {
    return NextResponse.json({
      processed: users.length,
      sent: 0,
      dryRun: true,
      wouldHave,
    });
  }

  return NextResponse.json({ processed: users.length, sent });
}

// Vercel Cron sends GET on some configs and a GET-based health probe is
// useful. Returns 405 so a stale caller knows to use POST.
export async function GET() {
  return NextResponse.json(
    { error: 'method_not_allowed', hint: 'POST with Authorization: Bearer <CRON_SECRET>' },
    { status: 405 },
  );
}
