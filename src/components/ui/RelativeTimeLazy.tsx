'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the relative-time label.
 *
 * RelativeTime is a 71-line client component that uses `useEffect` +
 * `setInterval` to keep "5 phút trước" / "vừa xong" etc. fresh, plus
 * `useT()` for the i18n hook. Blog index + every blog post page renders
 * 1+ of these. Lifting it out keeps the static prose inlined and only
 * pulls the timer when the label scrolls into view.
 *
 * `export const revalidate = 3600` is the route config on /blog and
 * /blog/[slug] — revalidate is a *route segment* config too, but it's
 * not `dynamic`, so `next/dynamic` doesn't collide. Aliasing the
 * import as `nextDynamic` is defensive in case future refactors
 * switch to `export const dynamic`.
 */
const RelativeTime = nextDynamic(
  () =>
    import('@/components/ui/RelativeTime').then((m) => m.RelativeTime),
  {
    ssr: false,
    loading: () => (
      <span className="inline-block h-3 w-20 animate-pulse rounded bg-secondary/40" />
    ),
  },
);

interface Props {
  from: ComponentProps<typeof RelativeTime>['from'];
  intervalMs?: ComponentProps<typeof RelativeTime>['intervalMs'];
  className?: ComponentProps<typeof RelativeTime>['className'];
  showAbsoluteTitle?: ComponentProps<typeof RelativeTime>['showAbsoluteTitle'];
}

export function RelativeTimeLazy(props: Props) {
  return <RelativeTime {...props} />;
}
