'use client';

import dynamic from 'next/dynamic';
import type { ComponentType } from 'react';

/**
 * Lazy-mounted interactive header pieces. The Header itself is a Server
 * Component that renders the static chrome (logo, nav links) immediately
 * and then renders this client wrapper for the user-specific bits.
 *
 * Original concern: AccountMenu (300 lines + 14 icons), MobileMenu (497
 * lines — swipe, ripple, search) and TokenUsageBadge were each imported
 * eagerly from the layout chain, dragging ~12 kB of client JS into every
 * page request even on the marketing pages where the user is anonymous.
 *
 * Each component lives in its own chunk now; the account badge never
 * fetches /api/auth/me until the component actually mounts.
 */

const noLoading = () => null;

const AccountMenu = dynamic(
  () => import('@/components/auth/AccountMenu').then((m) => ({ default: m.AccountMenu })),
  { ssr: false, loading: noLoading },
) as ComponentType<Record<string, never>>;

const TokenUsageBadge = dynamic(
  () => import('@/components/billing/TokenUsageBadge').then((m) => ({
    default: m.TokenUsageBadge,
  })),
  { ssr: false, loading: noLoading },
) as ComponentType<Record<string, never>>;

const MobileMenu = dynamic(
  () => import('@/components/ui/MobileMenu').then((m) => ({ default: m.MobileMenu })),
  { ssr: false, loading: noLoading },
) as ComponentType<{
  user: { id: string; email: string; name: string | null } | null;
}>;

interface HeaderChromeProps {
  user: { id: string; email: string; name: string | null } | null;
}

export function HeaderChrome({ user }: HeaderChromeProps) {
  return (
    <>
      <div className="hidden md:block">
        <TokenUsageBadge />
      </div>
      <div className="hidden md:block">
        <AccountMenu />
      </div>
      <MobileMenu user={user} />
    </>
  );
}
