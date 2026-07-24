'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the gallery LikeButton.
 *
 * LikeButton is a 71-line client component that imports `useT()` + `useToast()`
 * + `cn()` + `csrf` + the `Heart` icon. /gallery and /gallery/[id] both
 * render it next to a much larger result detail (DiffView, ExplainPanel,
 * QualityScore radar, TestButton, CommentSection). Lifting just the
 * LikeButton out means the like counter still SSRs the inline layout and
 * the heart icon hydrates later in a separate chunk.
 *
 * The wrapping page has no `export const dynamic`. Aliasing the import
 * as `nextDynamic` is defensive — if future refactors add route config,
 * we won't re-trigger the route-config-vs-import shadow trap.
 */
const LikeButton = nextDynamic(
  () =>
    import('@/components/community/LikeButton').then((m) => m.LikeButton),
  {
    ssr: false,
    loading: () => (
      <div className="inline-flex h-7 w-12 animate-pulse rounded-full border border-border bg-card" />
    ),
  },
);

interface Props {
  promptId: ComponentProps<typeof LikeButton>['promptId'];
  initialCount: ComponentProps<typeof LikeButton>['initialCount'];
  initialLiked?: ComponentProps<typeof LikeButton>['initialLiked'];
  size?: ComponentProps<typeof LikeButton>['size'];
}

export function LikeButtonLazy(props: Props) {
  return <LikeButton {...props} />;
}
