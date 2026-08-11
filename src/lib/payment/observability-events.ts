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

import type { Plan } from '@/lib/repos/subscriptions';

export type PaymentGateway =
  | 'payos'
  | 'vietqr'
  | 'momo'
  | 'vnpay'
  | 'sepay'
  | 'casso'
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
  provider_state?: string;
  local_state?: string;
}

/**
 * Phase A (sub-task #5): meta-alert emitted by the webhook-fail-rate cron
 * when any payment gateway's failure ratio in the last hour crosses the
 * configured threshold. NOT part of the `PaymentEvent` union because it's
 * not a funnel event — it's an observability signal that drives admin
 * notification. PostHog dashboards can layer their own threshold alert
 * on top of this event name for redundant detection.
 */
export interface WebhookFailRateAlertProps {
  window: '1h';
  /** Per-gateway breakdown of the breached window. */
  per_gateway: Array<{
    gateway: PaymentGateway;
    total: number;
    failed: number;
    rate_pct: number;
  }>;
  /** Sum across all gateways in the window. */
  total: number;
  failed: number;
  /** Weighted average failure rate across all gateways. */
  rate_pct: number;
  /** Threshold + volume floor that were configured when the alert fired. */
  thresholds: {
    rate_pct: number;
    min_volume: number;
  };
  /** True when the alert email was actually delivered to at least one admin. */
  emailed_admins: number;
}

export type PaymentEventProps =
  | PricingVisitProps
  | PaymentCompletedProps
  | PaymentFailedProps
  | PaymentExpiredProps
  | PaymentRefundedProps
  | SubscriptionCanceledProps
  | SubscriptionReconciledProps;
