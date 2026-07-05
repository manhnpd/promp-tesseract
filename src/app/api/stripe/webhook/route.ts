import { NextResponse, type NextRequest } from 'next/server';
import { getStripe } from '@/lib/subscriptions';
import { db } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: 'stripe_not_configured' }, { status: 503 });
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 });
  }

  const sig = req.headers.get('stripe-signature') ?? '';
  const rawBody = await req.text();

  let event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    return NextResponse.json(
      { error: 'invalid_signature', message: err instanceof Error ? err.message : 'unknown' },
      { status: 400 },
    );
  }

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as unknown as {
        id?: string;
        customer?: string | null;
        metadata?: { userId?: string; plan?: string };
      };
      const userId = Number(session.metadata?.userId);
      const plan = session.metadata?.plan;
      if (userId && (plan === 'pro' || plan === 'team')) {
        await ensureSubsTable();
        await db.queryRun(
          `INSERT INTO subscriptions (user_id, plan, status, stripe_customer_id, stripe_subscription_id, updated_at)
           VALUES (?, ?, 'active', ?, ?, datetime('now'))
           ON CONFLICT(user_id) DO UPDATE SET
             plan = excluded.plan,
             status = 'active',
             stripe_customer_id = excluded.stripe_customer_id,
             stripe_subscription_id = excluded.stripe_subscription_id,
             updated_at = datetime('now')`,
          [userId, plan, session.customer ?? null, session.id ?? null],
        );
      }
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    return NextResponse.json(
      { error: 'handler_failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}

async function ensureSubsTable() {
  await db.ready();
  await db.queryRun(`
    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id INTEGER PRIMARY KEY,
      plan TEXT NOT NULL DEFAULT 'free',
      status TEXT NOT NULL DEFAULT 'active',
      current_period_end INTEGER,
      stripe_customer_id TEXT,
      stripe_subscription_id TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
}
