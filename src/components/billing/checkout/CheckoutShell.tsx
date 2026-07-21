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
 */

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { StripeCheckout } from './StripeCheckout';
import { PayOSCheckout } from './PayOSCheckout';
import { VietQRCheckout } from './VietQRCheckout';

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
