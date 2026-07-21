'use client';

/**
 * CheckoutShell — the unified entry for /billing/checkout.
 *
 * Reads ?provider= from the URL and dispatches to the matching provider
 * client. If provider is missing or invalid, redirects to /pricing via a
 * client-side navigation (must run inside a useEffect to avoid SSR loops).
 *
 * Provider routing:
 *   ?provider=stripe  → <StripeCheckout />  (Stripe Checkout Session)
 *   ?provider=payos   → <PayOSCheckout />   (PayOS redirect-to-checkoutUrl)
 *   ?provider=vietqr  → <VietQRCheckout />  (renders <VietQrContent />)
 *
 * The provider client reads whatever extra params it needs (session_id,
 * status, orderCode) directly from useSearchParams — the shell doesn't
 * have to forward them. All query strings are preserved by Next's router
 * when the user lands here.
 *
 * Each provider client is lazy-imported so the unused 2/3 of the
 * checkout bundle never ship to the chosen provider's flow. (Stripe and
 * PayOS both pull in heavy SDK-shaped helpers; VietQR is tiny but
 * loads qrcode + VietQrContent which itself reaches for `next/image`.)
 */

import { Suspense, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';

// Per-provider lazy chunks. The shell doesn't statically import any of
// them — they're each their own dynamic() boundary, so the static
// analyzer can split them into separate chunks and the matching one
// arrives only after the URL provider is resolved.
const StripeCheckout = dynamic(
  () => import('./StripeCheckout').then((m) => m.StripeCheckout),
  { ssr: false, loading: () => null },
);
const PayOSCheckout = dynamic(
  () => import('./PayOSCheckout').then((m) => m.PayOSCheckout),
  { ssr: false, loading: () => null },
);
const VietQRCheckout = dynamic(
  () => import('./VietQRCheckout').then((m) => m.VietQRCheckout),
  { ssr: false, loading: () => null },
);

type Provider = 'stripe' | 'payos' | 'vietqr';

function isProvider(v: string | null): v is Provider {
  return v === 'stripe' || v === 'payos' || v === 'vietqr';
}

function CheckoutShellInner() {
  const router = useRouter();
  const search = useSearchParams();
  const provider = search.get('provider');
  const planParam = search.get('plan');

  // Validate plan: only 'pro' and 'team' are checkout-able.
  const plan: 'pro' | 'team' = planParam === 'team' ? 'team' : 'pro';

  useEffect(() => {
    if (!isProvider(provider)) {
      router.replace('/pricing');
    }
  }, [provider, router]);

  if (!isProvider(provider)) {
    // Render nothing while the redirect effect runs. The Suspense
    // boundary above will hide the flicker on first paint.
    return null;
  }

  if (provider === 'stripe') {
    return <StripeCheckout plan={plan} />;
  }
  if (provider === 'payos') {
    // PayOSCheckout reads `status` from useSearchParams itself, so the
    // shell doesn't need to forward anything.
    return <PayOSCheckout />;
  }
  return <VietQRCheckout />;
}

export function CheckoutShell() {
  return (
    <Suspense fallback={null}>
      <CheckoutShellInner />
    </Suspense>
  );
}
