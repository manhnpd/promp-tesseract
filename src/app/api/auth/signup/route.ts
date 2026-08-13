import { NextResponse, type NextRequest } from 'next/server';
import { SignupSchema } from '@/lib/schemas';
import { dataSignUp, isSupabaseConfigured } from '@/lib/data';
import { ensureLocalSession } from '@/lib/auth';
import { sendEmail, welcomeEmail } from '@/lib/email';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = SignupSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: 'validation', message: first?.message ?? 'Invalid input', field: first?.path?.[0] },
      { status: 400 },
    );
  }

  const { email, password, name } = parsed.data;
  const { user, error } = await dataSignUp({ email, password, name });
  if (error || !user) {
    const isEmailTaken =
      !!error && (error.includes('already') || error.includes('đã được sử dụng'));
    return NextResponse.json(
      {
        error: isEmailTaken ? 'email_taken' : 'signup_failed',
        message: error ?? 'Đăng ký thất bại',
      },
      { status: isEmailTaken ? 409 : 400 },
    );
  }

  // Phase 2: beta program — if the user passed the BETA_SIGNUP_CODE
  // (e.g. via ?beta=KEY in the URL) and it matches the env var, auto-
  // upgrade them to the Pro plan. The /beta page links to /signup?beta=KEY
  // and only the 50 invited users get the code.
  const betaCode = (() => {
    try {
      const url = new URL(req.url);
      return url.searchParams.get('beta') ?? '';
    } catch {
      return '';
    }
  })();
  if (
    betaCode &&
    process.env.BETA_SIGNUP_CODE &&
    betaCode === process.env.BETA_SIGNUP_CODE
  ) {
    try {
      const { setUserPlan } = await import('@/lib/repos/subscriptions');
      await setUserPlan(Number(user.id), 'pro', { resetUsage: true });
    } catch (err) {
      // Log but don't fail the signup — the user can still use Free.
      console.error('[signup] beta auto-upgrade failed', err);
    }
  }

  // For SQLite path, also start a local session
  if (!isSupabaseConfigured()) {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await ensureLocalSession(user.email, name, { ip, userAgent: req.headers.get('user-agent') });
  }

  // Send welcome email (fire-and-forget — never block signup on email failure).
  // We don't await so the response goes out as soon as the user row is created.
  void sendEmail({
    to: user.email,
    ...welcomeEmail(user.name ?? '', 'vi'),
  }).catch((err) => {
    console.error('[signup] Welcome email failed (non-blocking):', err);
  });

  // S5 (analytics): signup event for the funnel. The client-side
  // OnboardingTour also fires its own event, but this is the canonical
  // server-side signup — used for cohort analysis.
  void import('@/lib/observability').then(({ capture }) =>
    capture('user_signed_up', { provider: 'email', user_id: user.id }),
  );

  return NextResponse.json({ user });
}
