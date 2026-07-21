import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { queryOne } from '@/lib/db';
import { sendEmail, paymentFailedEmail } from '@/lib/email';
import { logAudit } from '@/lib/audit';
import { captureServer } from '@/lib/observability.server';
import { invalidateAdminMetricsCache } from '@/lib/admin-billing-metrics';

export const runtime = 'nodejs';

const Schema = z.object({
  userId: z.number().int().positive(),
});

/**
 * POST /api/admin/billing/dunning-remind
 *
 * Admin-triggered manual nudge for a user in the dunning queue. Sends
 * the same `paymentFailedEmail(...)` template the Stripe webhook fires
 * on `invoice.payment_failed`, so users see consistent copy regardless
 * of the channel that noticed the failure.
 *
 * Auth: admin-only via `requireAdmin`.
 * Body: `{ userId: number }`.
 *
 * Best-effort on email delivery — a Resend failure is logged but does
 * not 4xx the request, since the user was already going to retry
 * payment after the admin noticed the queue.
 */
export async function POST(req: NextRequest) {
  let admin;
  try {
    admin = await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', message: parsed.error.issues[0]?.message ?? 'invalid' },
      { status: 400 },
    );
  }

  const user = await queryOne<{
    email: string;
    name: string | null;
    plan: string | null;
    payment_failed_count: number | null;
  }>(
    `SELECT u.email, u.name, s.plan, s.payment_failed_count
       FROM users u
       LEFT JOIN subscriptions s ON s.user_id = u.id
      WHERE u.id = ?`,
    [parsed.data.userId],
  );
  if (!user) {
    return NextResponse.json({ error: 'user_not_found' }, { status: 404 });
  }

  // The dunning queue is filtered to users with payment_failed_count > 0,
  // so reaching here without a plan on the subscription row is an edge
  // case (e.g. the subscription was deleted mid-flight). Default to 'pro'
  // for the email copy since the failure must have happened on a paid
  // tier — Stripe's invoice.payment_failed only fires for active subs.
  const plan: 'pro' | 'team' =
    user.plan === 'team' ? 'team' : 'pro';
  const failureCount = Math.max(1, Number(user.payment_failed_count ?? 0));
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'https://promp-tesseract.app';

  const template = paymentFailedEmail({
    name: user.name,
    plan,
    failureCount,
    appUrl,
  });

  let deliverResult: { sent: boolean; via: 'resend' | 'console'; id?: string };
  try {
    deliverResult = await sendEmail({
      to: user.email,
      subject: template.subject,
      html: template.html,
      text: template.text,
    });
  } catch (err) {
    console.error('[dunning-remind] sendEmail failed', err);
    // Continue — the reminder was attempted. Audit + capture still fire
    // so the admin sees the attempt in the logs even if Resend is down.
    deliverResult = { sent: false, via: 'console' };
  }

  await logAudit({
    actorId: Number(admin.id),
    actorEmail: admin.email,
    action: 'dunning_remind_sent',
    targetType: 'user',
    targetId: String(parsed.data.userId),
    metadata: {
      email: user.email,
      failure_count: failureCount,
      plan,
      delivered: deliverResult.sent,
      via: deliverResult.via,
    },
  }).catch(() => {/* noop */});

  captureServer('payment_failed', {
    gateway: 'admin',
    plan,
    reason: 'manual_reminder',
    user_id: parsed.data.userId,
    failure_count: failureCount,
  });

  // Invalidate the admin billing dunning cache — the next dashboard
  // render should reflect that this user has been handled (the UI
  // already optimistically removes the row client-side).
  invalidateAdminMetricsCache();

  return NextResponse.json({
    success: deliverResult.sent,
    sentTo: user.email,
    failureCount,
    plan,
    via: deliverResult.via,
  });
}
