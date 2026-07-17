import { NextResponse, type NextRequest } from 'next/server';
import { LoginSchema } from '@/lib/schemas';
import { dataSignIn, isSupabaseConfigured } from '@/lib/data';
import { ensureLocalSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const parsed = LoginSchema.safeParse(body);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json(
      { error: 'validation', message: first?.message ?? 'Invalid input', field: first?.path?.[0] },
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;
  const { user, error } = await dataSignIn({ email, password });
  if (error || !user) {
    return NextResponse.json(
      { error: 'invalid_credentials', message: error ?? 'Đăng nhập thất bại' },
      { status: 401 },
    );
  }

  if (!isSupabaseConfigured()) {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    await ensureLocalSession(user.email, undefined, { ip, userAgent: req.headers.get('user-agent') });
  }

  return NextResponse.json({ user });
}
