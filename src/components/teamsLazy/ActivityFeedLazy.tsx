'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the team activity timeline.
 *
 * ActivityFeed is 97 lines with useT + RelativeTime + 4 lucide-react
 * icons. It renders below the fold on /teams/[id]; cold visitors that
 * only want the member list / invite list shouldn't pay for it on
 * first paint.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`.
 */
const ActivityFeed = nextDynamic(
  () => import('@/components/teams/ActivityFeed').then((m) => m.ActivityFeed),
  {
    ssr: false,
    loading: () => (
      <ol className="space-y-3" aria-label="loading activity">
        {Array.from({ length: 3 }).map((_, i) => (
          <li
            key={i}
            className="h-16 animate-pulse rounded-lg border border-border/60 bg-card/40"
          />
        ))}
      </ol>
    ),
  },
);

type Props = ComponentProps<typeof ActivityFeed>;

export function ActivityFeedLazy(props: Props) {
  return <ActivityFeed {...props} />;
}
