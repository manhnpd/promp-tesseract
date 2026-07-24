'use client';

import nextDynamic from 'next/dynamic';

/**
 * Client-only lazy boundary for the API key manager.
 *
 * ApiKeyManager is 180 lines of fetch + state for creating / listing /
 * revoking v1 API keys. It pulls in `useT()`, `useToast()`, the
 * `Button` / `Card` primitives, and 6 lucide-react icons. The docs
 * page is mostly static API reference text — only the inline manager
 * needs this client weight, and it lives below the fold.
 *
 * `export const revalidate = 3600` is the route config on the docs
 * page — revalidate is a *route segment* config too, but it's not
 * dynamic, so `next/dynamic` doesn't collide. Aliasing the import
 * as `nextDynamic` is defensive in case future refactors switch to
 * `export const dynamic`.
 */
const ApiKeyManager = nextDynamic(
  () =>
    import('@/components/api/ApiKeyManager').then((m) => m.ApiKeyManager),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-4">
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-12 animate-pulse rounded-lg bg-secondary/30" />
        <div className="h-32 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

export function ApiKeyManagerLazy() {
  return <ApiKeyManager />;
}
