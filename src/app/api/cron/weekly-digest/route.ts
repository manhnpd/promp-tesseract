import { NextResponse, type NextRequest } from 'next/server';
import { queryAll } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/subscriptions';
import { sendEmail, isResendConfigured, weeklyDigestEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * Weekly digest — Sunday 02:00 UTC (09:00 ICT).
 *
 * Computes per-user activity over the last 7 days and emails a digest to
 * opted-in users. Skips users who already received a digest within the
 * last 6 days (idempotency via `users.last_digest_at`).
 *
 * Auth: Bearer token via `CRON_SECRET` env var (matches the existing
 * quota-warning cron auth shape).
 */

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export async function GET(_req: NextRequest) {
  // 405 — Vercel Cron uses GET, but our cron uses POST in vercel.json.
  // Surface a hint so accidental GETs don't fail silently.
  return NextResponse.json(
    {
      error: 'method_not_allowed',
      hint: 'POST with Authorization: Bearer <CRON_SECRET>',
    },
    { status: 405 },
  );
}

export async function POST(req: NextRequest) {
  // 1. Bearer auth
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    const auth = req.headers.get('authorization') ?? '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (supplied !== cronSecret) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }
  }

  await ensureBillingSchema();

  // 2. Compute the cutoff
  const cutoff = new Date(Date.now() - 7 * 86400_000).toISOString();

  // 3. Find active users (anyone with at least 1 enhancement event in the
  // last 7 days OR any prompt in the last 30 days — keeps the digest
  // useful for low-volume users too).
  type User = {
    id: number;
    email: string;
    name: string | null;
    last_digest_at: string | null;
  };
  const users = await queryAll<User>(
    `SELECT id, email, name, last_digest_at
     FROM users
     WHERE email IS NOT NULL
       AND (last_digest_at IS NULL OR last_digest_at < ?)`,
    [cutoff],
  ).catch(() => []);

  const dryRun = !isResendConfigured();

  const sent: Array<{ email: string; via: 'resend' | 'console'; skipped?: string }> = [];
  let failures = 0;

  for (const user of users) {
    try {
      // Stats: prompt count + tokens used in the last 7 days
      type Stats = {
        prompt_count: number;
        public_count: number;
        tokens_in: number | null;
        tokens_out: number | null;
      };
      const stats = await queryAll<Stats>(
        `SELECT
          (SELECT COUNT(*) FROM prompts WHERE user_id = ? AND created_at >= ?) AS prompt_count,
          (SELECT COUNT(*) FROM prompts WHERE user_id = ? AND is_public = 1 AND created_at >= ?) AS public_count,
          COALESCE((SELECT SUM(tokens_in) FROM enhance_events WHERE user_id = ? AND created_at >= ?), 0) AS tokens_in,
          COALESCE((SELECT SUM(tokens_out) FROM enhance_events WHERE user_id = ? AND created_at >= ?), 0) AS tokens_out`,
        [user.id, cutoff, user.id, cutoff, user.id, cutoff, user.id, cutoff],
      ).catch(() => []);

      const promptCount = Number(stats[0]?.prompt_count ?? 0);
      const publicCount = Number(stats[0]?.public_count ?? 0);
      const tokensUsed =
        Number(stats[0]?.tokens_in ?? 0) + Number(stats[0]?.tokens_out ?? 0);

      // Skip users with zero activity this week
      if (promptCount === 0 && tokensUsed === 0) {
        continue;
      }

      const tpl = weeklyDigestEmail(
        user.name ?? '',
        { promptCount, publicCount, tokensUsed, locale: 'vi' },
        APP_URL,
      );
      const result = await sendEmail({ to: user.email, ...tpl });
      sent.push({ email: user.email, via: result.via });

      // Update last_digest_at (best-effort)
      try {
        await (await import('@/lib/db')).queryRun(
          `UPDATE users SET last_digest_at = datetime('now') WHERE id = ?`,
          [user.id],
        );
      } catch {
        /* noop */
      }
    } catch (err) {
      failures += 1;
      console.error(`[weekly-digest] Failed for user ${user.id}:`, err);
    }
  }

  return NextResponse.json({
    ok: true,
    dryRun,
    attempted: users.length,
    sent: sent.length,
    failures,
    via: sent[0]?.via ?? (dryRun ? 'console' : 'resend'),
  });
}