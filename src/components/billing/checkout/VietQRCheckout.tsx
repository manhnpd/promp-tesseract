'use client';

/**
 * VietQRCheckout — wraps the existing <VietQrContent /> for use inside the
 * unified /billing/checkout shell.
 *
 * Page chrome (Header/Footer) is added by the page-level checkout/page.tsx
 * Server Component, NOT here — Header imports `next/headers` and cannot
 * cross the 'use client' boundary. VietQRCheckout is purely the QR flow.
 *
 * URL contract: reads ?plan= and ?session_id= from useSearchParams() so
 * the redirect wrapper at /billing/vietqr-pay can pass those params
 * through unchanged.
 */

import { Suspense } from 'react';
import { VietQrContent } from '@/app/billing/vietqr-pay/VietQrContent';

function VietQRCheckoutInner() {
  return <VietQrContent />;
}

export function VietQRCheckout() {
  return (
    <Suspense fallback={null}>
      <VietQRCheckoutInner />
    </Suspense>
  );
}
