'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the team "Invite member" modal.
 *
 * InviteDialog is 219 lines of modal state + role picker + copy-to-
 * clipboard + mailto: link generation + toast. It only mounts after
 * the user clicks "Mời thành viên", so deferring it to its own chunk
 * keeps /teams/[id] focused on the member + share list shell.
 *
 * Uses Modal + useT + useRouter + useToast + the csrf helper. Pulling
 * this out of the page chunk saves the Modal portal + clipboard +
 * lucide-react icons from being on the critical path.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`.
 */
const InviteDialog = nextDynamic(
  () =>
    import('@/components/teams/InviteDialog').then((m) => m.InviteDialog),
  {
    ssr: false,
    loading: () => (
      <div className="h-9 w-32 animate-pulse rounded-lg bg-primary/40" />
    ),
  },
);

type Props = ComponentProps<typeof InviteDialog>;

export function InviteDialogLazy(props: Props) {
  return <InviteDialog {...props} />;
}
