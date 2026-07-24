'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the marketplace checkout client.
 *
 * CheckoutClient is 252 lines of provider picker + T&C checkbox +
 * fetch-handling for the three VN payment gateways (VNPay/MoMo/SePay),
 * plus deps on `csrf`, `useT()`, `useToast()`, and the entire
 * `CheckoutProviderCard` subcomponent. None of that is needed until
 * the user actually clicks "Pay" — so we let it ship in a separate
 * chunk that downloads lazily while the static summary card paints.
 *
 * The wrapping page declares `export const dynamic = 'force-dynamic'`.
 * This file is a 'use client' island (no such export), so the
 * `next/dynamic` import doesn't collide with the route config —
 * we still alias the import as `nextDynamic` defensively.
 */
const CheckoutClient = nextDynamic(
  () =>
    import('@/components/checkout/CheckoutClient').then((m) => m.CheckoutClient),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-6">
        <div className="h-32 animate-pulse rounded-2xl border border-border bg-card/40" />
        <div className="h-32 animate-pulse rounded-2xl border border-border bg-card/40" />
        <div className="h-16 animate-pulse rounded-2xl border border-primary/40 bg-primary/5" />
      </div>
    ),
  },
);

interface Props {
  listing: ComponentProps<typeof CheckoutClient>['listing'];
  isLoggedIn: ComponentProps<typeof CheckoutClient>['isLoggedIn'];
}

export function CheckoutClientLazy(props: Props) {
  return <CheckoutClient {...props} />;
}
