'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the team-invite acceptance button.
 *
 * AcceptInviteForm is 59 lines — small, but its `useT` + `useToast` +
 * `useRouter` / csrf chain pulled into the same initial chunk as the
 * /invite/[token] page chrome. Lifting it lets the invitation detail
 * card render from the server, then the "Accept invite" button loads
 * its click handler on demand.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`;
 * since this is a `'use client'` file, there's no shadow trap.
 */
const AcceptInviteForm = nextDynamic(
  () =>
    import('@/components/teams/AcceptInviteForm').then(
      (m) => m.AcceptInviteForm,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="mt-6 h-11 w-full animate-pulse rounded-lg bg-secondary/40" />
    ),
  },
);

type Props = ComponentProps<typeof AcceptInviteForm>;

export function AcceptInviteFormLazy(props: Props) {
  return <AcceptInviteForm {...props} />;
}
