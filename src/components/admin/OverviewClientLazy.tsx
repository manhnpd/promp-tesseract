'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the admin overview. Lives in its
 * own 'use client' file so the server-component page can import it
 * without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. Aliasing the import as `nextDynamic` is
 * defensive — the route currently has no `export const dynamic`,
 * but if a future refactor adds one we won't re-trigger the
 * route-config-vs-import shadow trap.
 *
 * OverviewClient is 253 lines of stat cards + tables; lifting it out
 * of the admin chunk keeps the AdminShell + sidebar responsive while
 * the overview chunk fetches.
 */
const OverviewClient = nextDynamic(
  () =>
    import('@/components/admin/OverviewClient').then((m) => m.OverviewClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-lg bg-secondary/40" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

interface Props {
  stats: ComponentProps<typeof OverviewClient>['stats'];
}

export function OverviewClientLazy(props: Props) {
  return <OverviewClient {...props} />;
}