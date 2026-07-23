'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the billing dashboard. Lives in its
 * own 'use client' file so the server-component page can import it
 * without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. Aliasing the import as `nextDynamic` is just
 * defensive — the route's `export const dynamic = 'force-dynamic'`
 * lives on the page, but if a future refactor ever moves it here the
 * alias prevents the route-config-vs-import shadow trap.
 *
 * The dashboard itself internally lazy-loads its four sub-charts
 * (MrrChart / ProviderMixChart / ConversionFunnelChart /
 * DunningQueueTable) so recharts (~400KB) doesn't ship here. This
 * wrapper adds another boundary that pulls the dashboard's own 120
 * lines + Card primitive out of the /admin/billing First Load JS.
 */
const BillingDashboardClient = nextDynamic(
  () =>
    import('./BillingDashboardClient').then(
      (m) => m.BillingDashboardClient,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6 animate-fade-in">
        <div className="h-8 w-48 animate-pulse rounded bg-secondary/40" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-secondary/40" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="h-56 animate-pulse rounded-lg bg-secondary/30" />
          <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
        </div>
      </div>
    ),
  },
);

interface Props {
  metrics: ComponentProps<typeof BillingDashboardClient>['metrics'];
}

export function BillingDashboardLazy(props: Props) {
  return <BillingDashboardClient {...props} />;
}