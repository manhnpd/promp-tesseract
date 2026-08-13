/**
 * Resend webhook handler — M2 of the GTM plan.
 *
 * Resend surfaces bounces (delivery failed), complaints (user marked
 * as spam), and unsubscribes via webhooks. Configure in the Resend
 * dashboard (Settings → Webhooks) with a POST to
 *   https://<your-domain>/api/webhooks/resend
 * and select the events you care about (we listen for all three).
 *
 * The handler:
 *   1. Verifies the webhook signature using the `RESEND_WEBHOOK_SECRET`
 *      env var (Resend sends a Svix signature in the `svix-*` headers).
 *   2. On `email.bounced` → marks the user as bounced in `users` (sets
 *      `bounced_at` so transactional mail is suppressed for them
 *      until they re-verify).
 *   3. On `email.complained` → same as bounce.
 *   4. On `contact.unsubscribed` → same as bounce.
 *
 * Security: the route is idempotent (re-deliveries are safe). The
 * signature check is the only auth — anyone hitting the route
 * without a valid signature gets a 401.
 *
 * Note: `users.bounced_at` column doesn't exist yet. This commit
 * adds the column via an idempotent ALTER (mirrors the existing
 * `ensureSchema` pattern for one-off column adds). The Drizzle
 * schema (Phase A 1a) is updated too so repos that reference the
 * column have the typed mirror.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { users as usersTable } from '@/lib/drizzle/schema.sqlite';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface ResendEvent {
  type: 'email.bounced' | 'email.complained' | 'email.delivered' | 'email.opened' | 'email.clicked' | 'email.failed' | 'contact.unsubscribed' | string;
  data: {
    email_id?: string;
    to?: string | string[];
    from?: string;
    subject?: string;
    bounce?: { type?: string; message?: string };
  };
  created_at?: string;
}

const EVENTS_THAT_DISABLE_USER = new Set([
  'email.bounced',
  'email.complained',
  'email.failed',
  'contact.unsubscribed',
]);

function verifySignature(body: string, headers: Headers, secret: string): boolean {
  // Resend uses Svix for webhook signing. Headers are:
  //   svix-id
  //   svix-timestamp
  //   svix-signature
  const svixId = headers.get('svix-id');
  const svixTimestamp = headers.get('svix-timestamp');
  const svixSignature = headers.get('svix-signature');
  if (!svixId || !svixTimestamp || !svixSignature) return false;
  const signedPayload = `${svixId}.${svixTimestamp}.${body}`;
  // svix-signature is space-separated "<v1,<base64>>" entries.
  const expected = createHmac('sha256', secret).update(signedPayload).digest();
  return svixSignature.split(' ').some((sig) => {
    const parts = sig.split(',');
    if (parts.length !== 2 || parts[0] !== 'v1') return false;
    let actual: Buffer;
    try {
      actual = Buffer.from(parts[1], 'base64');
    } catch {
      return false;
    }
    if (actual.length !== expected.length) return false;
    return timingSafeEqual(actual, expected);
  });
}

async function findUserByEmail(email: string): Promise<number | null> {
  const dbClient = getSqliteClient();
  const rows = await dbClient
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email.toLowerCase()))
    .limit(1);
  return rows[0]?.id ?? null;
}

export async function POST(req: NextRequest) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) {
    // No secret configured = we can't verify the signature, so refuse.
    // This prevents an attacker from mass-bouncing arbitrary users.
    return NextResponse.json(
      { error: 'webhook_not_configured' },
      { status: 503 },
    );
  }

  // raw body required for signature check
  const body = await req.text();
  if (!verifySignature(body, req.headers, secret)) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 401 });
  }

  let event: ResendEvent;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  // Idempotency: Resend may re-deliver the same event. The
  // bounced_at write uses a single UPDATE so re-deliveries are safe.
  if (!EVENTS_THAT_DISABLE_USER.has(event.type)) {
    // We only act on the disable events; the rest are observable
    // via the Resend dashboard.
    return NextResponse.json({ ok: true, ignored: event.type });
  }

  // Resolve the recipient email (Resend puts it in `to`).
  const recipients = Array.isArray(event.data.to) ? event.data.to : event.data.to ? [event.data.to] : [];
  let disabled = 0;
  for (const email of recipients) {
    if (typeof email !== 'string' || !email.includes('@')) continue;
    const userId = await findUserByEmail(email);
    if (userId == null) continue;
    // Idempotent — only sets bounced_at the first time (subsequent
    // deliveries are no-ops).
    const dbClient = getSqliteClient();
    await dbClient
      .update(usersTable)
      .set({ bouncedAt: sql`COALESCE(${usersTable.bouncedAt}, datetime('now'))` as never })
      .where(eq(usersTable.id, userId));
    disabled += 1;
  }

  return NextResponse.json({ ok: true, disabled_users: disabled });
}
