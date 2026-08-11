import { NextResponse, type NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { eq } from 'drizzle-orm';
import { hashPassword } from '@/lib/auth-utils';
import { db } from '@/lib/db';
import { getSqliteClient } from '@/lib/drizzle';
import { users } from '@/lib/drizzle/schema.sqlite';
import { exchangeCodeForUser, stateCookieName, type OAuthProvider } from '@/lib/oauth';
import { ensureLocalSession } from '@/lib/auth';
import { logAudit } from '@/lib/repos/audit';
import { sendEmail, welcomeEmail } from '@/lib/email';

export const runtime = 'nodejs';

const VALID_PROVIDERS: OAuthProvider[] = ['google', 'github'];

/**
 * GET /api/auth/oauth/[provider]/callback
 * Handles the OAuth redirect: validates state, exchanges code, finds or
 * creates the user, signs them in, redirects to /dashboard (or `next`).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params;
  if (!VALID_PROVIDERS.includes(provider as OAuthProvider)) {
    return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });
  }
  const typedProvider = provider as OAuthProvider;

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const errorParam = url.searchParams.get('error');

  // Provider returned an error (user denied, etc.)
  if (errorParam) {
    logAudit({
      action: 'oauth_failed',
      targetType: 'system',
      metadata: { provider: typedProvider, error: errorParam },
    });
    return NextResponse.redirect(
      `${appUrl}/login?error=oauth_${encodeURIComponent(errorParam)}`,
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_missing_params`);
  }

  // Validate state (CSRF protection)
  const cookieStore = await cookies();
  const stateCookie = cookieStore.get(stateCookieName())?.value;
  if (!stateCookie || stateCookie !== state) {
    logAudit({ action: 'oauth_state_mismatch', targetType: 'system', metadata: { provider: typedProvider } });
    return NextResponse.redirect(`${appUrl}/login?error=oauth_state_mismatch`);
  }

  // Exchange code for user info. Note: keep the state cookie until the
  // exchange succeeds so a transient failure (network blip, gateway
  // rate limit) leaves the user able to retry without restarting the
  // entire OAuth flow from /login.
  let userInfo;
  let exchangeOk = false;
  try {
    userInfo = await exchangeCodeForUser(typedProvider, code, appUrl);
    exchangeOk = true;
  } catch (err) {
    console.error('[OAUTH] exchange failed', err);
    return NextResponse.redirect(`${appUrl}/login?error=oauth_exchange_failed`);
  }

  // Clear state cookie now that the exchange succeeded.
  if (exchangeOk) {
    cookieStore.delete(stateCookieName());
  }

  if (!userInfo.email) {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_no_email`);
  }

  // Find or create user
  await db.ready();
  const dbClient = getSqliteClient();
  const existing = await dbClient
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.email, userInfo.email))
    .limit(1);
  let userRow = existing[0] ?? null;

  if (!userRow) {
    // Create new user with random password (OAuth users don't need one)
    const randomPw = crypto.randomUUID() + crypto.randomUUID();
    const pwHash = await hashPassword(randomPw);
    const inserted = await dbClient
      .insert(users)
      .values({ email: userInfo.email, name: userInfo.name ?? null, passwordHash: pwHash })
      .returning({ id: users.id, email: users.email, name: users.name });
    const newId = inserted[0].id;
    userRow = { id: newId, email: inserted[0].email, name: inserted[0].name };
    logAudit({
      action: 'oauth_signup',
      targetType: 'user',
      targetId: newId,
      metadata: { provider: typedProvider, providerId: userInfo.providerId, email: userInfo.email },
    });
    // M2: send welcome email for OAuth signups, mirroring the email/password
    // path in /api/auth/signup. Fire-and-forget — never block the OAuth
    // redirect on SMTP. A failure is logged but does not interrupt login.
    void sendEmail({
      to: userInfo.email,
      ...welcomeEmail(userInfo.name ?? '', 'vi'),
    }).catch((err) => {
      console.error('[oauth/callback] Welcome email failed (non-blocking):', err);
    });
  } else {
    logAudit({
      action: 'oauth_login',
      targetType: 'user',
      targetId: userRow.id,
      metadata: { provider: typedProvider, providerId: userInfo.providerId },
    });
  }

  // Sign in via existing iron-session helper. This will fail if the
  // `sessions` table doesn't exist yet (the S3A migration hasn't run
  // on this deploy). Catch and redirect with a clear error rather
  // than returning a 500 to the user.
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await ensureLocalSession(userInfo.email, userInfo.name ?? undefined, {
      ip,
      userAgent: req.headers.get('user-agent'),
    });
  } catch (err) {
    console.error('[OAUTH] ensureLocalSession failed', err);
    return NextResponse.redirect(
      `${appUrl}/login?error=oauth_session_failed`,
    );
  }

  // Redirect to next or dashboard. M1 (onboarding): for newly-created
  // users (not pre-existing), attach ?onboard=1 so the OnboardingTour
  // fires on the first home-page visit. Returning OAuth users skip it.
  const nextParam = url.searchParams.get('next');
  const safeNext =
    nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
      ? nextParam
      : '/dashboard';
  const isFreshSignup = !url.searchParams.get('next') && safeNext === '/dashboard';
  const finalDest = isFreshSignup && !userRow
    ? `${safeNext}?onboard=1`
    : safeNext;
  return NextResponse.redirect(`${appUrl}${finalDest}`);
}