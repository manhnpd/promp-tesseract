'use client';

/**
 * BillingCycleToggle — "Tháng | Năm" pill toggle for the pricing card grid.
 *
 * State persistence strategy mirrors CurrencyToggle:
 *   - URL query param `?cycle=monthly|yearly` is the source of truth on
 *     the server-rendered pricing page (drives the displayed price).
 *   - On click, push a new URL with the same path but a different
 *     `cycle` param. Other query params are preserved.
 *   - The choice is mirrored to `localStorage['pt_billing_cycle']`.
 *
 * When yearly is active, a small "Tiết kiệm 20%" badge sits next to the
 * yearly pill so the discount is visible at a glance.
 */

import { useEffect, useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

export type Cycle = 'monthly' | 'yearly';

const STORAGE_KEY = 'pt_billing_cycle';

function isCycle(v: string | null): v is Cycle {
  return v === 'monthly' || v === 'yearly';
}

export function BillingCycleToggle() {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const urlCycle = search.get('cycle');
  const [active, setActive] = useState<Cycle>(isCycle(urlCycle) ? urlCycle : 'monthly');

  // Hydrate from localStorage on first mount (URL wins if it has a value).
  useEffect(() => {
    if (isCycle(urlCycle)) return;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isCycle(stored)) {
        const next = new URLSearchParams(search.toString());
        next.set('cycle', stored);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        setActive(stored);
      }
    } catch {
      /* localStorage may be unavailable */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(next: Cycle) {
    setActive(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    const params = new URLSearchParams(search.toString());
    params.set('cycle', next);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="inline-flex items-center gap-2">
      <div className="inline-flex items-center rounded-full border border-border bg-card/60 p-1 text-sm shadow-sm">
        <Pill active={active === 'monthly'} onClick={() => pick('monthly')}>
          {t('pricing.cycle.monthly')}
        </Pill>
        <Pill active={active === 'yearly'} onClick={() => pick('yearly')}>
          {t('pricing.cycle.yearly')}
        </Pill>
      </div>
      {active === 'yearly' ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <Sparkles className="h-3 w-3" />
          {t('pricing.cycle.saveYearly')}
        </span>
      ) : null}
    </div>
  );
}

function Pill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full px-4 py-1.5 font-medium transition',
        active
          ? 'bg-primary text-primary-foreground shadow'
          : 'text-muted-foreground hover:text-foreground',
      )}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}
