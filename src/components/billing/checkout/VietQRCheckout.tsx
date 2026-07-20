'use client';

/**
 * VietQRCheckout — wraps the existing <VietQrContent /> for use inside the
 * unified /billing/checkout shell.
 *
 * The wrapper just sets up the page chrome (Header/Footer, page-level
 * Suspense for `useSearchParams`) and delegates the actual QR fetch flow
 * to the original content component, which is already battle-tested.
 *
 * URL contract: reads ?plan= and ?session_id= from useSearchParams() so
 * the redirect wrapper at /billing/vietqr-pay can pass those params
 * through unchanged.
 */

import { Suspense } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { VietQrContent } from '@/app/billing/vietqr-pay/VietQrContent';

function VietQRCheckoutInner() {
  return (
    <>
      <Header />
      <VietQrContent />
      <Footer />
    </>
  );
}

export function VietQRCheckout() {
  return (
    <Suspense fallback={null}>
      <VietQRCheckoutInner />
    </Suspense>
  );
}
