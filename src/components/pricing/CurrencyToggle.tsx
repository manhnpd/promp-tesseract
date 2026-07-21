'use client';

/**
 * CurrencyToggle — small pill toggle group (USD | VND) at the top of the
 * pricing card grid.
 *
 * State persistence strategy:
 *   - URL query param `?currency=usd|vnd` is the source of truth on the
 *     server-rendered pricing page (so the server can pick the right
 *     prices from the registry).
 *   - On click, push a new URL with the same path but a different
 *     `currency` param. Other query params are preserved.
 *   - We also write the choice to `localStorage['pt_currency']` so the
 *     preference survives navigations away from /pricing. On mount we
 *     hydrate from localStorage if the URL has no `currency` param.
 *
 * Active option gets a primary background; inactive sits on a soft pill.
 */

import { useEffect, useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n';

export type Currency = 'usd' | 'vnd';

const STORAGE_KEY = 'pt_currency';

function isCurrency(v: string | null): v is Currency {
  return v === 'usd' || v === 'vnd';
}

export function CurrencyToggle() {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  const urlCurrency = search.get('currency');
  const [active, setActive] = useState<Currency>(isCurrency(urlCurrency) ? urlCurrency : 'usd');

  // Hydrate from localStorage on first mount (URL wins if it has a value).
  useEffect(() => {
    if (isCurrency(urlCurrency)) return;
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (isCurrency(stored)) {
        // Push the stored value into the URL so the server picks it up.
        const next = new URLSearchParams(search.toString());
        next.set('currency', stored);
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
        setActive(stored);
      }
    } catch {
      /* localStorage may be unavailable (private mode, SSR mismatch) */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(next: Currency) {
    setActive(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    const params = new URLSearchParams(search.toString());
    params.set('currency', next);
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="inline-flex items-center rounded-full border border-border bg-card/60 p-1 text-sm shadow-sm">
      <Pill active={active === 'usd'} onClick={() => pick('usd')}>
        {t('pricing.currency.usd')}
      </Pill>
      <Pill active={active === 'vnd'} onClick={() => pick('vnd')}>
        {t('pricing.currency.vnd')}
      </Pill>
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
