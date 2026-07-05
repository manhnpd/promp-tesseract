/**
 * Stripe subscription helpers (server-side).
 * Wired to the standard Stripe flow; payments live behind env vars.
 * Falls back to a no-op when STRIPE_SECRET_KEY is missing so dev still works.
 */

import { db, queryOne } from '@/lib/db';

export interface Subscription {
  user_id: number;
  plan: 'free' | 'pro' | 'team';
  status: 'active' | 'canceled' | 'past_due' | 'incomplete';
  current_period_end: number | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
}

export async function ensureSubscriptionsTable(): Promise<void> {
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

export async function getSubscription(userId: number): Promise<Subscription | null> {
  await ensureSubscriptionsTable();
  return (await queryOne<Subscription>(
    'SELECT * FROM subscriptions WHERE user_id = ?',
    [userId],
  )) as Subscription | null;
}

export function hasStripe(): boolean {
  return !!process.env.STRIPE_SECRET_KEY;
}

export function getStripe() {
  if (!hasStripe()) return null;
  const Stripe = require('stripe');
  return new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2025-04-30.basil',
  });
}

/** Current rate limits for a user (per day) */
export function dailyLimit(plan: 'free' | 'pro' | 'team'): number {
  if (plan === 'team') return 2000;
  if (plan === 'pro') return 300;
  return 15;
}

export async function getUserPlan(userId: number): Promise<'free' | 'pro' | 'team'> {
  const sub = await getSubscription(userId);
  if (!sub) return 'free';
  if (sub.status === 'active' && (sub.plan === 'pro' || sub.plan === 'team')) return sub.plan;
  return 'free';
}
