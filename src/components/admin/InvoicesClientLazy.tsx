'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the admin invoices table. Lives in
 * its own 'use client' file so the server-component page can import
 * it without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. The route already declares
 * `export const dynamic = 'force-dynamic'`, so the import MUST be
 * aliased as `nextDynamic` to avoid the route-config-vs-import
 * shadow trap.
 *
 * InvoicesClient is a filter/search/pagination state machine with
 * lucide-react + date-range logic; lifting it out of the admin chunk
 * keeps the AdminShell + sidebar responsive while the table chunk
 * fetches.
 */
const InvoicesClient = nextDynamic(
  () =>
    import('@/components/admin/InvoicesClient').then((m) => m.InvoicesClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-8 w-64 animate-pulse rounded bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

interface Props {
  invoices: ComponentProps<typeof InvoicesClient>['invoices'];
  total: ComponentProps<typeof InvoicesClient>['total'];
  page: ComponentProps<typeof InvoicesClient>['page'];
  limit: ComponentProps<typeof InvoicesClient>['limit'];
  status: ComponentProps<typeof InvoicesClient>['status'];
  q: ComponentProps<typeof InvoicesClient>['q'];
  start: ComponentProps<typeof InvoicesClient>['start'];
  end: ComponentProps<typeof InvoicesClient>['end'];
}

export function InvoicesClientLazy(props: Props) {
  return <InvoicesClient {...props} />;
}