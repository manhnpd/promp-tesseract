/**
 * GET /api/billing/plans
 *
 * Public catalog of subscription plans. Used by the pricing page, the
 * embedded `<UpgradeButton>` components, and any external widget that
 * wants to render the current plan list without re-implementing the
 * price logic.
 *
 * Caching: plans change rarely. We expose a long shared cache TTL
 * (1h) plus a 24h SWR window so a single miss revalidates in the
 * background while the rest of the world keeps serving the cached
 * list. The body is identical for every user so `public` is safe.
 *
 * Note: payment-gateway availability (VietQR / PayOS) is intentionally
 * NOT exposed here — the price list is product copy, not config.
 * Gateways flip on/off via env vars and gettheir own public endpoint.
 */

import { NextResponse } from 'next/server';
import {
  PLAN_PRICES_VND,
  PLAN_PRICES_USD,
  PLAN_LABELS,
} from '@/lib/subscription-plans';

export const runtime = 'nodejs';
export const dynamic = 'force-static';

interface PlanFeature {
  label: string;
  highlight?: boolean;
}

interface PlanView {
  id: 'free' | 'pro' | 'team';
  label: string;
  price: {
    vnd: { monthly: number; yearly: number };
    usd: { monthly: number; yearly: number };
  };
  features: PlanFeature[];
  highlight: boolean;
}

const FEATURES: Record<PlanView['id'], PlanFeature[]> = {
  free: [
    { label: '50.000 token AI / tháng' },
    { label: '15 lượt enhance / ngày' },
    { label: 'Hỗ trợ Gemini 2.5 Flash' },
    { label: 'Quality Score + Diff + Explanation' },
    { label: 'Magic Refine' },
    { label: 'Public Gallery' },
    { label: 'Lưu tối đa 100 prompts' },
    { label: 'PWA install' },
  ],
  pro: [
    { label: '1.000.000 token AI / tháng', highlight: true },
    { label: '300 lượt enhance / ngày', highlight: true },
    { label: 'Tất cả LLM (Claude, GPT-4o, Gemini Pro)' },
    { label: 'BYOK — dùng API key riêng của bạn' },
    { label: 'Export batch (CSV/JSON)' },
    { label: 'Prompt Chaining không giới hạn' },
    { label: 'Priority email support' },
    { label: 'Không quảng cáo' },
  ],
  team: [
    { label: 'Token không giới hạn', highlight: true },
    { label: '2000 lượt enhance / ngày' },
    { label: 'Tất cả Pro features' },
    { label: 'Shared workspace' },
    { label: 'Audit log' },
    { label: 'Admin dashboard nâng cao' },
    { label: 'SSO (SAML, OIDC)' },
    { label: 'Custom branding' },
    { label: 'SLA 99.9% uptime' },
  ],
};

const PLANS: PlanView[] = (
  ['free', 'pro', 'team'] as const
).map((id) => ({
  id,
  label: PLAN_LABELS[id],
  price: {
    vnd: PLAN_PRICES_VND[id],
    usd: PLAN_PRICES_USD[id],
  },
  features: FEATURES[id],
  highlight: id === 'pro',
}));

export function GET() {
  return NextResponse.json(
    { plans: PLANS },
    {
      headers: {
        // Plans change rarely (price updates happen a few times a year).
        // 1h shared cache + 24h SWR means a single deploy invalidates
        // for the next user, and everyone else keeps serving the
        // cached list for up to 24h while it refreshes in the background.
        'Cache-Control':
          'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
      },
    },
  );
}
