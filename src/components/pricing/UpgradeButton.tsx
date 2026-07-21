'use client';

/**
 * UpgradeButton — the CTA inside each pricing card.
 *
 * Behavior:
 *   - `plan === 'free'`  → links to `/` (or the supplied href).
 *   - `plan === 'team'`  → links to sales contact (or the supplied href).
 *   - otherwise          → navigates to /billing/checkout?provider=<provider>&plan=<plan>.
 *     The provider prop tells the unified checkout shell which gateway to
 *     use (Stripe / PayOS / VietQR). The pricing page computes the best
 *     provider server-side based on env availability; if none is configured
 *     the button is disabled and the label flips to "Liên hệ sales".
 *
 * Optional `currency` + `cycle` props display the right price label inside
 * the button so users see "$9/tháng" vs "216.000 ₫/năm" before they click.
 */

import { useT } from '@/lib/i18n';
import { Sparkles, Crown, Building } from 'lucide-react';
import Link from 'next/link';
import {
  PLAN_PRICES_VND,
  PLAN_PRICES_USD,
  type Plan,
} from '@/lib/subscription-plans';
import { cn } from '@/lib/utils';

export type UpgradeProvider = 'stripe' | 'payos' | 'vietqr';
export type UpgradeCurrency = 'usd' | 'vnd';
export type UpgradeCycle = 'monthly' | 'yearly';

interface Props {
  plan: Plan;
  label: string;
  icon: 'sparkles' | 'crown' | 'building';
  href?: string;
  className?: string;
  feature?: boolean;
  /** Which gateway to use. Defaults to `vietqr` for backwards compat. */
  provider?: UpgradeProvider;
  /** If true, button is disabled with the "Liên hệ sales" copy. */
  disabled?: boolean;
  /** Currency for the in-button price label (optional). */
  currency?: UpgradeCurrency;
  /** Billing cycle for the in-button price label (optional). */
  cycle?: UpgradeCycle;
}

const vndFormatter = new Intl.NumberFormat('vi-VN');

function formatVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

function priceLabel(plan: Plan, currency: UpgradeCurrency, cycle: UpgradeCycle): string {
  if (currency === 'usd') {
    const usd = cycle === 'yearly'
      ? PLAN_PRICES_USD[plan].yearly
      : PLAN_PRICES_USD[plan].monthly;
    return `$${usd} ${cycle === 'yearly' ? '/năm' : '/tháng'}`;
  }
  const vnd = cycle === 'yearly'
    ? PLAN_PRICES_VND[plan].yearly
    : PLAN_PRICES_VND[plan].monthly;
  return `${formatVnd(vnd)} ${cycle === 'yearly' ? '/năm' : '/tháng'}`;
}

export function UpgradeButton({
  plan,
  label,
  icon,
  href,
  className,
  feature,
  provider = 'vietqr',
  disabled = false,
  currency,
  cycle,
}: Props) {
  const { t } = useT();

  const Icon =
    icon === 'sparkles'
      ? Sparkles
      : icon === 'crown'
        ? Crown
        : Building;

  const priceSuffix = currency && cycle ? (
    <span className="ml-1 text-xs font-normal opacity-80">
      {priceLabel(plan, currency, cycle)}
    </span>
  ) : null;

  // Free = just go home
  if (plan === 'free') {
    return (
      <Link
        href={href ?? '/'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium border border-border bg-card hover:bg-secondary ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
        {priceSuffix}
      </Link>
    );
  }

  // Team = sales contact (no self-serve)
  if (plan === 'team') {
    return (
      <Link
        href={href ?? 'mailto:sales@promp-tesseract.app?subject=Team%20plan%20inquiry'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium border border-border bg-card hover:bg-secondary ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
        {priceSuffix}
      </Link>
    );
  }

  // Pro (and any paid non-team plan): navigate to /billing/checkout.
  // The pricing page is responsible for picking the best provider based
  // on env availability; if none is configured, it disables us.
  return (
    <Link
      href={disabled ? '#' : `/billing/checkout?provider=${provider}&plan=${plan}`}
      aria-disabled={disabled}
      className={cn(
        'inline-flex h-11 w-full items-center justify-center rounded-lg font-medium transition',
        disabled
          ? 'pointer-events-none cursor-not-allowed border border-border bg-secondary text-muted-foreground opacity-80'
          : feature
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border border-border bg-card hover:bg-secondary',
        className,
      )}
    >
      <Icon className="mr-2 h-4 w-4" />
      {disabled ? t('pricing.contactSales') : label}
      {priceSuffix}
    </Link>
  );
}
