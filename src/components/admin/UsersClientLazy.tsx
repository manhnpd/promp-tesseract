'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the admin users table. Lives in its
 * own 'use client' file so the server-component page can import it
 * without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. Aliasing the import as `nextDynamic` is
 * defensive — the route currently has no `export const dynamic`,
 * but if a future refactor adds one we won't re-trigger the
 * route-config-vs-import shadow trap.
 *
 * UsersClient is 267 lines of role/plan filter, debounced search,
 * inline edit; lifting it out of the admin chunk keeps the AdminShell
 * + sidebar responsive while the table chunk fetches.
 */
const UsersClient = nextDynamic(
  () =>
    import('@/components/admin/UsersClient').then((m) => m.UsersClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-96 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

interface Props {
  users: ComponentProps<typeof UsersClient>['users'];
}

export function UsersClientLazy(props: Props) {
  return <UsersClient {...props} />;
}