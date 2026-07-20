/**
 * Typed observability event contracts — Phase 2.
 *
 * Centralizes the payload shape of every payment-related funnel event so
 * the dashboard side has a stable schema. Adding a new gateway requires
 * extending the gateway union and (optionally) extending `PlanForEvent`.
 *
 * Match `CLAUDE.md` → "subscriptions.ts `processed_events`" pattern:
 * single source of truth for what's emitted, no scattered magic strings.
 */

import type { Plan } from '@/lib/subscriptions';

export type PaymentGateway =
  | 'stripe'
  | 'payos'
  | 'vietqr'
  | 'mp_stripe' // marketplace Stripe — separate funnel bucket
  | 'momo'
  | 'vnpay'
  | 'sepay'
  | 'admin'; // manual admin confirm (VietQR fallback)

export type PaymentEvent =
  | 'pricing_visit'
  | 'payment_completed'
  | 'payment_failed'
  | 'payment_expired'
  | 'payment_refunded'
  | 'subscription_canceled'
  | 'subscription_reconciled';

export interface PricingVisitProps {
  source: 'pricing_page';
}

export interface PaymentCompletedProps {
  gateway: PaymentGateway;
  plan: Plan;
  amount_minor: number;
  currency: string;
  user_id: number;
  order_code?: string;
  failure_count?: number;
}

export interface PaymentFailedProps {
  gateway: PaymentGateway;
  plan?: Plan;
  reason: string;
  user_id?: number;
  order_code?: string;
  failure_count?: number;
}

export interface PaymentExpiredProps {
  gateway: PaymentGateway;
  order_code: string;
  user_id: number;
  age_minutes: number;
}

export interface PaymentRefundedProps {
  gateway: PaymentGateway;
  amount_minor: number;
  currency: string;
  user_id: number;
  refund_id: string;
}

export interface SubscriptionCanceledProps {
  gateway: PaymentGateway;
  user_id: number;
  reason: 'user' | 'system' | 'reconciliation';
}

export interface SubscriptionReconciledProps {
  gateway: PaymentGateway;
  user_id: number;
  drift: 'plan_mismatch' | 'status_mismatch';
  stripe_state?: string;
  local_state?: string;
}

export type PaymentEventProps =
  | PricingVisitProps
  | PaymentCompletedProps
  | PaymentFailedProps
  | PaymentExpiredProps
  | PaymentRefundedProps
  | SubscriptionCanceledProps
  | SubscriptionReconciledProps;
