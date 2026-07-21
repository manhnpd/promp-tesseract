import { Suspense } from 'react';
import { CheckoutShell } from '@/components/billing/checkout/CheckoutShell';

export const dynamic = 'force-dynamic';

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutShell />
    </Suspense>
  );
}
