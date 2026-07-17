/**
 * POST /api/feedback
 *
 * Stores a piece of in-app feedback from the floating widget. Public
 * endpoint (rate-limited by IP via middleware). user_id is set if the
 * sender is logged in, otherwise null — anonymous feedback is
 * allowed because the widget fires for everyone.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { db, queryRun } from '@/lib/db';
import { dataGetUser } from '@/lib/data';

export const runtime = 'nodejs';

interface FeedbackBody {
  category?: unknown;
  message?: unknown;
  page?: unknown;
}

const CATEGORIES = new Set(['bug', 'idea', 'praise', 'general']);

export async function POST(req: NextRequest) {
  let body: FeedbackBody;
  try {
    body = (await req.json()) as FeedbackBody;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (message.length < 3) {
    return NextResponse.json(
      { error: 'message_too_short', message: 'Vui lòng nhập ít nhất 3 ký tự.' },
      { status: 400 },
    );
  }
  if (message.length > 5000) {
    return NextResponse.json(
      { error: 'message_too_long', message: 'Tối đa 5000 ký tự.' },
      { status: 400 },
    );
  }
  const rawCategory = typeof body.category === 'string' ? body.category : 'general';
  const category = CATEGORIES.has(rawCategory) ? rawCategory : 'general';
  const page = typeof body.page === 'string' ? body.page.slice(0, 500) : null;
  const userAgent = req.headers.get('user-agent')?.slice(0, 500) ?? null;

  let userId: number | null = null;
  try {
    const user = await dataGetUser();
    if (user?.id) userId = Number(user.id);
  } catch {
    /* anon feedback is fine */
  }

  try {
    await queryRun(
      `INSERT INTO feedback (user_id, category, message, page, user_agent)
       VALUES (?, ?, ?, ?, ?)`,
      [userId, category, message, page, userAgent],
    );
  } catch (err) {
    console.error('[feedback] insert failed', err);
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }

  // S5: feedback event for the funnel + admin dashboard.
  void import('@/lib/observability').then(({ capture }) =>
    capture('feedback_submitted', { category, user_id: userId }),
  );

  return NextResponse.json({ ok: true });
}
