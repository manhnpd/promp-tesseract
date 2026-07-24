'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the cancel-invite icon button.
 *
 * CancelInviteButton is 51 lines — small, but pulls useT + useRouter
 * + useToast and a lucide-react icon. It renders once per pending
 * invite on /teams/[id]; deferring the *interactive* version to its
 * own chunk keeps the static rows in the initial HTML and only loads
 * the click handler on demand.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`.
 */
const CancelInviteButton = nextDynamic(
  () =>
    import('@/components/teams/CancelInviteButton').then(
      (m) => m.CancelInviteButton,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-7 w-7 animate-pulse rounded bg-secondary/40" />
    ),
  },
);

type Props = ComponentProps<typeof CancelInviteButton>;

export function CancelInviteButtonLazy(props: Props) {
  return <CancelInviteButton {...props} />;
}
