import { Suspense } from 'react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { CheckoutShell } from '@/components/billing/checkout/CheckoutShell';

export const dynamic = 'force-dynamic';

export default function CheckoutPage() {
  return (
    <>
      <Header />
      <Suspense fallback={null}>
        <CheckoutShell />
      </Suspense>
      <Footer />
    </>
  );
}
