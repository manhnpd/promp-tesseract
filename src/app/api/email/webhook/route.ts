import { NextResponse, type NextRequest } from 'next/server';
import { handleEmailBounce } from '@/lib/email';

export const runtime = 'nodejs';

type ResendWebhookPayload = {
  type?: unknown;
  data?: {
    email_id?: unknown;
    id?: unknown;
    bounce?: { message?: unknown; type?: unknown };
    complaint?: { message?: unknown };
  };
};

export async function POST(req: NextRequest) {
  if (!req.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return NextResponse.json({ error: 'unsupported_media_type' }, { status: 415 });
  }

  let payload: ResendWebhookPayload;
  try {
    payload = (await req.json()) as ResendWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const eventType = typeof payload.type === 'string' ? payload.type : '';
  const bounceType = eventType === 'email.bounced'
    ? 'bounce'
    : eventType === 'email.complained'
      ? 'complaint'
      : null;

  if (bounceType) {
    const rawMessageId = payload.data?.email_id ?? payload.data?.id;
    const messageId = typeof rawMessageId === 'string' ? rawMessageId : 'unknown';
    const rawReason = bounceType === 'bounce'
      ? payload.data?.bounce?.message ?? payload.data?.bounce?.type
      : payload.data?.complaint?.message;
    const reason = typeof rawReason === 'string' ? rawReason : undefined;

    await handleEmailBounce(messageId, bounceType, reason);
  }

  return NextResponse.json({ ok: true });
}
