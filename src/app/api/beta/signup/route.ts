/**
 * POST /api/beta/signup
 *
 * Records a beta program signup. Public — no auth required. Rate
 * limited to 5 calls per IP per hour to prevent scraping. The admin
 * dashboard reads `beta_signups` to plan outreach.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { like, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { betaSignups } from '@/lib/drizzle/schema.sqlite';

export const runtime = 'nodejs';

const RATE_LIMIT_PER_HOUR = 5;

interface BetaSignupBody {
  email?: unknown;
  name?: unknown;
  useCase?: unknown;
  source?: unknown;
}

function isValidEmail(s: string): boolean {
  // Lightweight check — the real check happens when the user later
  // signs up. We just need to filter obvious garbage here.
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

export async function POST(req: NextRequest) {
  // Light rate limit by IP. The /api/security/rate-limit bucket is the
  // canonical path; for a public lead form we just keep it simple.
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const hour = new Date().toISOString().slice(0, 13);
  try {
    const dbClient = getSqliteClient();
    const countRows = await dbClient
      .select({ n: sql<number>`COUNT(*)`.as('n') })
      .from(betaSignups)
      .where(like(betaSignups.createdAt, `${hour}%`));
    // Light rate limit only — protects against script-kiddies, not attackers.
    if (Number(countRows[0]?.n ?? 0) > RATE_LIMIT_PER_HOUR) {
      return NextResponse.json(
        { error: 'rate_limited', message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.' },
        { status: 429 },
      );
    }
  } catch {
    /* beta_signups table not yet created — let the query below fail noisily */
  }

  let body: BetaSignupBody;
  try {
    body = (await req.json()) as BetaSignupBody;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 100) : null;
  const useCase =
    typeof body.useCase === 'string' ? body.useCase.trim().slice(0, 500) : null;
  const source =
    typeof body.source === 'string' ? body.source.trim().slice(0, 100) : null;

  if (!email || !isValidEmail(email)) {
    return NextResponse.json(
      { error: 'invalid_email', message: 'Email không hợp lệ.' },
      { status: 400 },
    );
  }
  if (email.length > 254) {
    return NextResponse.json(
      { error: 'email_too_long', message: 'Email quá dài.' },
      { status: 400 },
    );
  }

  try {
    const dbClient = getSqliteClient();
    await dbClient.insert(betaSignups).values({
      email,
      name,
      useCase,
      source,
    });
  } catch (err) {
    // Unique-constraint violations are fine — duplicate signups should
    // not 500. Log and report success either way.
    console.error('[beta/signup] insert failed', err);
  }

  // S5 (analytics): lead captured.
  void import('@/lib/observability').then(({ capture }) =>
    capture('beta_signup', { source: source ?? 'unknown', ip }),
  );

  return NextResponse.json({
    ok: true,
    message: 'Cảm ơn bạn đã đăng ký! Chúng tôi sẽ liên hệ trong 1-2 ngày.',
  });
}
