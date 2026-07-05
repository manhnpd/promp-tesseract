import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { commitPasswordReset } from '@/lib/auth-recovery';
import { getClientId, rateLimit } from '@/lib/ratelimit';

export const runtime = 'nodejs';

const ResetSchema = z.object({
  token: z.string().min(10, 'Token không hợp lệ'),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự').max(128),
});

export async function POST(req: NextRequest) {
  const clientId = getClientId(req.headers);
  const rl = await rateLimit({
    identifier: `reset:${clientId}`,
    limit: 10,
    windowSec: 86_400,
  });
  if (!rl.success) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = ResetSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: 'validation', message: first?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }

  const result = await commitPasswordReset(parsed.data.token, parsed.data.password);
  if (!result.ok) {
    return NextResponse.json(
      { error: 'reset_failed', message: result.error ?? 'Đặt lại mật khẩu thất bại' },
      { status: 400 },
    );
  }

  return NextResponse.json({ success: true });
}
