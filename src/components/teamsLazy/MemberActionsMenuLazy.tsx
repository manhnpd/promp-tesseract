'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the per-member actions menu.
 *
 * MemberActionsMenu is 199 lines with a popover menu (role switcher +
 * remove member / leave team), useT, useRouter, useToast, and three
 * lucide-react icons. On /teams/[id] it renders once per member row,
 * so a team with 30 members still only loads *one* chunk (the menu is
 * React-shared), but it stays out of the page's initial bundle so the
 * team chrome and member names render immediately.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`.
 */
const MemberActionsMenu = nextDynamic(
  () =>
    import('@/components/teams/MemberActionsMenu').then(
      (m) => m.MemberActionsMenu,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-7 w-7 animate-pulse rounded-full bg-secondary/40" />
    ),
  },
);

type Props = ComponentProps<typeof MemberActionsMenu>;

export function MemberActionsMenuLazy(props: Props) {
  return <MemberActionsMenu {...props} />;
}
