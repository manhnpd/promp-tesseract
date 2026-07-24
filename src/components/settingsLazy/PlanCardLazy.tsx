'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the Plan / subscription card.
 *
 * PlanCard is 90 lines — uses useT, the Card primitive, and three
 * lucide-react icons. It ships in the "Gói" tab on /settings. Most
 * visitors land in the "Hồ sơ" (profile) tab on first paint, so the
 * plan card doesn't need to be in the initial chunk.
 *
 * The wrapping page renders SettingsTabs via `nextDynamic` — both
 * using the same alias keeps the bundle consistent. This is a
 * `'use client'` file, so there's no shadow trap.
 */
const PlanCard = nextDynamic(
  () => import('@/components/settings/PlanCard').then((m) => m.PlanCard),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-3 p-6">
        <div className="h-10 w-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-6 w-32 animate-pulse rounded bg-secondary/40" />
        <div className="h-4 w-full animate-pulse rounded bg-secondary/30" />
      </div>
    ),
  },
);

type Props = ComponentProps<typeof PlanCard>;

export function PlanCardLazy(props: Props) {
  return <PlanCard {...props} />;
}
