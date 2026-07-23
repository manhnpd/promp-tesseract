'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the admin beta/feedback page. Lives
 * in its own 'use client' file so the server-component page can
 * import it without tripping Next.js 16's "ssr: false not allowed in
 * Server Component" check. Aliasing the import as `nextDynamic` is
 * defensive — the route currently has no `export const dynamic`,
 * but if a future refactor adds one we won't re-trigger the
 * route-config-vs-import shadow trap.
 *
 * BetaAdminClient is 242 lines of tab logic + CSV export; lifting it
 * out of the admin chunk keeps the AdminShell + sidebar responsive
 * while the table chunk fetches.
 */
const BetaAdminClient = nextDynamic(
  () =>
    import('@/components/admin/BetaAdminClient').then((m) => m.BetaAdminClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-10 w-48 animate-pulse rounded bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

interface Props {
  initialTab: ComponentProps<typeof BetaAdminClient>['initialTab'];
  signups: ComponentProps<typeof BetaAdminClient>['signups'];
  feedback: ComponentProps<typeof BetaAdminClient>['feedback'];
  stats: ComponentProps<typeof BetaAdminClient>['stats'];
}

export function BetaAdminClientLazy(props: Props) {
  return <BetaAdminClient {...props} />;
}