'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the admin prompts table. Lives in
 * its own 'use client' file so the server-component page can import
 * it without tripping Next.js 16's "ssr: false not allowed in Server
 * Component" check. Aliasing the import as `nextDynamic` is
 * defensive — the route currently has no `export const dynamic`,
 * but if a future refactor adds one we won't re-trigger the
 * route-config-vs-import shadow trap.
 *
 * PromptsClient is 363 lines of bulk-edit/delete UI with checkboxes
 * + toast feedback; lifting it out of the admin chunk keeps the
 * AdminShell + sidebar responsive while the table chunk fetches.
 */
const PromptsClient = nextDynamic(
  () =>
    import('@/components/admin/PromptsClient').then((m) => m.PromptsClient),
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
  prompts: ComponentProps<typeof PromptsClient>['prompts'];
}

export function PromptsClientLazy(props: Props) {
  return <PromptsClient {...props} />;
}