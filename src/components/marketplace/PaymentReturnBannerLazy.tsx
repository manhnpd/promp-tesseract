'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the marketplace payment return banner.
 *
 * PaymentReturnBanner is 164 lines of `useEffect` + `router.refresh()`
 * polling + cn() + 5 lucide-react icons. It's only meaningful when
 * the buyer is returning from a payment gateway (so 99% of cold page
 * loads don't need it), but it was shipping in /marketplace/[id]'s
 * initial chunk. Lifting it here means a cold visit only fetches the
 * banner chunk if/when the URL carries `?vnpay=…` / `?momo=…` /
 * `?sepay=…`.
 *
 * The wrapping page has `export const dynamic = 'force-dynamic'` —
 * since this is a 'use client' file with no such export, there's no
 * collision with the `next/dynamic` import. We still alias the
 * import as `nextDynamic` defensively.
 */
const PaymentReturnBanner = nextDynamic(
  () =>
    import('@/app/marketplace/[id]/PaymentReturnBanner').then(
      (m) => m.PaymentReturnBanner,
    ),
  {
    ssr: false,
    loading: () => null,
  },
);

interface Props {
  searchParams: ComponentProps<typeof PaymentReturnBanner>['searchParams'];
}

export function PaymentReturnBannerLazy(props: Props) {
  return <PaymentReturnBanner {...props} />;
}
