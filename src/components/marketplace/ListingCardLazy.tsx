'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the marketplace ListingCard.
 *
 * ListingCard is a 71-line client component that imports `useT()` (i18n
 * hook with localStorage + langchange listener) and several `lucide-react`
 * icons. On heavy listing pages (e.g. /marketplace with 60 cards) it
 * bloated the initial page chunk by pulling all of that into the same
 * server-rendered entry. Lifting it here means the listing card grid
 * still SSRs layout, but the actual `Link`/`useT`/icons ship in a
 * separate chunk that downloads alongside the listings JSON.
 *
 * The page's `export const dynamic = 'force-dynamic'` lives on the
 * server-component page — there's no collision here because we only
 * `import nextDynamic` (not `export const dynamic`), but we still
 * alias the import defensively in case future refactors move the
 * route config into this client island.
 */
const ListingCard = nextDynamic(
  () =>
    import('@/components/marketplace/ListingCard').then((m) => m.ListingCard),
  {
    ssr: false,
    loading: () => (
      <div className="aspect-[16/9] w-full animate-pulse rounded-2xl border border-border bg-card/30" />
    ),
  },
);

interface Props {
  listing: ComponentProps<typeof ListingCard>['listing'];
}

export function ListingCardLazy(props: Props) {
  return <ListingCard {...props} />;
}
