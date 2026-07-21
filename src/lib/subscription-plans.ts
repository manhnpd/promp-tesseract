export type Plan = 'free' | 'pro' | 'team';

/** Public plan prices shared by server billing code and client pricing UI. */
export const PLAN_PRICES_VND: Record<Plan, { monthly: number; yearly: number }> = {
  free: { monthly: 0, yearly: 0 },
  pro: { monthly: 225_000, yearly: 2_160_000 }, // 225k × 12 × 0.8
  team: { monthly: 725_000, yearly: 6_960_000 }, // 725k × 12 × 0.8
};

export const PLAN_PRICES_USD: Record<Plan, { monthly: number; yearly: number }> = {
  free: { monthly: 0, yearly: 0 },
  pro: { monthly: 9, yearly: 86 },
  team: { monthly: 29, yearly: 278 },
};

export const PLAN_LABELS: Record<Plan, string> = {
  free: 'Free',
  pro: 'Pro',
  team: 'Team',
};
