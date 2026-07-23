'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the audit log table. Lives in its
 * own 'use client' file so the server-component page can import it
 * without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. Aliasing the import as `nextDynamic` is
 * defensive — none of the audit-related routes use `export const
 * dynamic`, but if a future refactor adds one we won't re-trigger
 * the route-config-vs-import shadow trap.
 *
 * AuditClient is 323 lines of filter/pagination logic + clipboard
 * copy + toast feedback; lifting it out of the admin chunk keeps the
 * AdminShell + sidebar responsive while the table chunk fetches.
 */
const AuditClient = nextDynamic(
  () =>
    import('@/components/admin/AuditClient').then((m) => m.AuditClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

interface Props {
  entries: ComponentProps<typeof AuditClient>['entries'];
  total: ComponentProps<typeof AuditClient>['total'];
  actionTypes: ComponentProps<typeof AuditClient>['actionTypes'];
}

export function AuditClientLazy(props: Props) {
  return <AuditClient {...props} />;
}