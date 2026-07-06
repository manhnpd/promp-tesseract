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
import { db } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/subscriptions';
import { sendEmail, isResendConfigured } from '@/lib/email';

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

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function renderEmail(args: {
  name: string | null;
  used: number;
  quota: number;
  daysUntilReset: number;
  resetAt: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const { name, used, quota, daysUntilReset } = args;
  const pct = Math.round((used / quota) * 100);
  const remaining = Math.max(0, quota - used);
  const greeting = name ? `Xin chào ${name},` : 'Xin chào bạn,';
  const upgradeUrl = `${args.appUrl}/pricing`;
  const dashboardUrl = `${args.appUrl}/settings`;

  const subject = 'Bạn đã dùng 85% token AI tháng này';

  const html = `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#fff;">
    <h1 style="color:#7c3aed;">Cảnh báo sử dụng token AI</h1>
    <p>${greeting}</p>
    <p>Bạn đã dùng <strong>${fmt(used)} / ${fmt(quota)}</strong> token (khoảng <strong>${pct}%</strong>) của gói tháng này, và còn <strong>${fmt(remaining)}</strong> token cho đến khi hết hạn.</p>
    <p>Quota của bạn sẽ được reset sau <strong>${daysUntilReset} ngày</strong>.</p>
    <p>Nếu bạn thấy mình sắp hết quota, hãy cân nhắc nâng cấp gói để có nhiều token hơn và trải nghiệm mượt hơn.</p>
    <p style="margin:28px 0 12px 0;">
      <a href="${upgradeUrl}" style="display:inline-block;padding:12px 24px;background:#7c3aed;color:#fff;border-radius:8px;text-decoration:none;margin-right:8px;">Nâng cấp gói</a>
      <a href="${dashboardUrl}" style="display:inline-block;padding:12px 24px;background:#f3f4f6;color:#111;border-radius:8px;text-decoration:none;">Mở Dashboard</a>
    </p>
    <hr style="margin:32px 0;border:none;border-top:1px solid #eee;">
    <p style="color:#666;font-size:12px;">Email tự động từ Prompt Optimizer. Bạn nhận được thông báo này vì đang sử dụng tài khoản trên hệ thống của chúng tôi.</p>
  </div>`;

  const text =
    `${greeting}\n\n` +
    `Bạn đã dùng ${fmt(used)} / ${fmt(quota)} token (khoảng ${pct}%) trong tháng này, còn ${fmt(remaining)} token cho đến khi reset.\n\n` +
    `Quota của bạn sẽ reset sau ${daysUntilReset} ngày.\n\n` +
    `Nếu sắp hết quota, hãy nâng cấp: ${upgradeUrl}\n` +
    `Dashboard: ${dashboardUrl}\n\n— Prompt Optimizer`;

  return { subject, html, text };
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

  const users = await db.queryAll<UserRow>(
    `SELECT id, email, name, tokens_used, tokens_quota, tokens_reset_at
       FROM users
      WHERE tokens_quota > 0
        AND tokens_quota < 10000000 -- skip "team / unlimited" rows
        AND tokens_used >= CAST(tokens_quota * ? AS INTEGER)
        AND tokens_used <  tokens_quota`,
    [WARNING_THRESHOLD],
  );

  const dryRun = !isResendConfigured();
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') || 'http://localhost:3000';

  let sent = 0;
  const wouldHave: Array<{ to: string; used: number; quota: number }> = [];

  // 3. Email each user.
  for (const u of users) {
    const { subject, html, text } = renderEmail({
      name: u.name,
      used: u.tokens_used,
      quota: u.tokens_quota,
      daysUntilReset: daysUntil(u.tokens_reset_at),
      resetAt: u.tokens_reset_at,
      appUrl,
    });

    if (dryRun) {
      wouldHave.push({ to: u.email, used: u.tokens_used, quota: u.tokens_quota });
      console.log(
        `[cron/quota-warning][dry-run] -> ${u.email}: used=${u.tokens_used}/${u.tokens_quota}`,
      );
      continue;
    }

    const result = await sendEmail({ to: u.email, subject, html, text });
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
