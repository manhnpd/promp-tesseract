'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the inline word-level diff view.
 *
 * DiffView is a 73-line client component that imports `useT()` + the
 * `diff` library (~16 kB minzipped) and runs `diffText()` in a useMemo.
 * On /gallery/[id] this used to ship in the initial chunk even though
 * the diff is below the fold and only relevant when the user scrolls
 * to "So sánh thay đổi". Lifting it out saves the diff library + diff
 * component for cold visits that don't scroll past the prompt header.
 *
 * The wrapping page is a server component with no `export const dynamic`.
 * Aliasing the import as `nextDynamic` is defensive. This is a 'use
 * client' file, so the `next/dynamic` import is allowed without
 * colliding with any route config.
 */
const DiffView = nextDynamic(
  () =>
    import('@/components/enhance/DiffView').then((m) => m.DiffView),
  {
    ssr: false,
    loading: () => (
      <div className="h-24 animate-pulse rounded-lg border border-border bg-secondary/40" />
    ),
  },
);

interface Props {
  original: ComponentProps<typeof DiffView>['original'];
  enhanced: ComponentProps<typeof DiffView>['enhanced'];
  animated?: ComponentProps<typeof DiffView>['animated'];
}

export function DiffViewLazy(props: Props) {
  return <DiffView {...props} />;
}
