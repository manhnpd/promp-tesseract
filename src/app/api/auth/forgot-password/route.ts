import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { createResetToken } from '@/lib/auth-recovery';
import { getClientId, rateLimit } from '@/lib/ratelimit';
import { sendEmail, passwordResetEmail } from '@/lib/email';

export const runtime = 'nodejs';

const ForgotSchema = z.object({
  email: z.string().trim().toLowerCase().email('Email không hợp lệ'),
});

export async function POST(req: NextRequest) {
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `forgot:${clientId}`,
    limit: 5,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json(
      { error: 'rate_limited', message: 'Bạn đã yêu cầu quá nhiều lần. Thử lại sau 24h.' },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = ForgotSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: 'validation', message: first?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }

  const result = await createResetToken(parsed.data.email);

  // Privacy-safe: always return success
  if (!result.ok) {
    return NextResponse.json({ success: true });
  }

  const resetUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/reset-password?token=${result.token}`;

  // Send email via Resend (or log to console in dev)
  await sendEmail({
    to: parsed.data.email,
    ...passwordResetEmail(resetUrl, 'vi'),
  });

  // Dev mode: include the link inline so users without Resend can still recover
  if (process.env.NODE_ENV !== 'production' || !process.env.RESEND_API_KEY) {
    return NextResponse.json({
      success: true,
      devResetUrl: resetUrl,
      emailSent: !!process.env.RESEND_API_KEY,
    });
  }

  return NextResponse.json({ success: true, emailSent: true });
}
