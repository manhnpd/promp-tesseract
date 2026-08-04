/**
 * Subscriptions + token quota — thin re-export shim.
 *
 * Phase A (sub-task #1e.7): the implementation now lives in
 * `src/lib/repos/subscriptions.ts` (Drizzle). This file remains so
 * existing callers (`import { ... } from '@/lib/subscriptions'` —
 * used by every AI/billing/payment route) keep working without an
 * import-path rewrite. Will be deleted in 1f when the legacy
 * `src/lib/db.ts` is removed.
 */
export {
  // Re-exports from subscription-plans
  PLAN_LABELS,
  PLAN_PRICES_USD,
  PLAN_PRICES_VND,
  // Types
  type Plan,
  type Role,
  type Subscription,
  type UserAccount,
  type UsageAlertConfig,
  type PlanInfo,
  type TokenUsage,
  type TokenConsumeResult,
  type DailyCallResult,
  // Constants
  DEFAULT_USAGE_ALERT_CONFIG,
  PLAN_FEATURES,
  PLAN_MINIMUM_VND,
  ALL_MODELS,
  MODEL_LABELS,
  // Pure helpers
  dailyLimit,
  dailyTokenCap,
  maxOutputTokens,
  isUsageAlert,
  tokenQuota,
  isUnlimited,
  getPlanInfo,
  meetsPlanMinimum,
  modelsForPlan,
  isModelAllowed,
  // DB-backed functions
  ensureBillingSchema,
  tryConsumeDailyCall,
  tryConsumeDailyTokens,
  tryConsumeTokens,
  getSubscription,
  incrementPaymentFailed,
  resetPaymentFailed,
  isWebhookEventProcessed,
  recordWebhookEvent,
  getUserPlan,
  getUserRole,
  getTokenUsage,
  setUserPlan,
  setUserRole,
  getUserAccount,
} from './repos/subscriptions';
