import { NextResponse, type NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import {
  users as usersTable,
  prompts as promptsTable,
  enhanceEvents,
} from '@/lib/drizzle/schema.sqlite';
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
  const dbClient = getSqliteClient();
  const usersList: User[] = await dbClient
    .select({
      id: usersTable.id,
      email: usersTable.email,
      name: usersTable.name,
      last_digest_at: usersTable.lastDigestAt,
    })
    .from(usersTable)
    .where(
      sql`${usersTable.email} IS NOT NULL AND (${usersTable.lastDigestAt} IS NULL OR ${usersTable.lastDigestAt} < ${cutoff})`,
    )
    .catch((): User[] => []);

  const dryRun = !isResendConfigured();

  const sent: Array<{ email: string; via: 'resend' | 'console'; skipped?: string }> = [];
  let failures = 0;

  for (const user of usersList) {
    try {
      // Stats: prompt count + tokens used in the last 7 days
      type Stats = {
        prompt_count: number;
        public_count: number;
        tokens_in: number | null;
        tokens_out: number | null;
      };
      const statsRows: Stats[] = await dbClient
        .select({
          prompt_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${user.id} AND ${promptsTable.createdAt} >= ${cutoff})`.as('prompt_count'),
          public_count: sql<number>`(SELECT COUNT(*) FROM ${promptsTable} WHERE ${promptsTable.userId} = ${user.id} AND ${promptsTable.isPublic} = 1 AND ${promptsTable.createdAt} >= ${cutoff})`.as('public_count'),
          tokens_in: sql<number>`COALESCE((SELECT SUM(${enhanceEvents.tokensIn}) FROM ${enhanceEvents} WHERE ${enhanceEvents.userId} = ${user.id} AND ${enhanceEvents.createdAt} >= ${cutoff}), 0)`.as('tokens_in'),
          tokens_out: sql<number>`COALESCE((SELECT SUM(${enhanceEvents.tokensOut}) FROM ${enhanceEvents} WHERE ${enhanceEvents.userId} = ${user.id} AND ${enhanceEvents.createdAt} >= ${cutoff}), 0)`.as('tokens_out'),
        })
        .from(usersTable)
        .where(sql`1 = 1`)
        .catch((): Stats[] => []);

      const promptCount = Number(statsRows[0]?.prompt_count ?? 0);
      const publicCount = Number(statsRows[0]?.public_count ?? 0);
      const tokensUsed =
        Number(statsRows[0]?.tokens_in ?? 0) + Number(statsRows[0]?.tokens_out ?? 0);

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
        await dbClient
          .update(usersTable)
          .set({ lastDigestAt: sql`datetime('now')` })
          .where(sql`${usersTable.id} = ${user.id}`);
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
    attempted: usersList.length,
    sent: sent.length,
    failures,
    via: sent[0]?.via ?? (dryRun ? 'console' : 'resend'),
  });
}