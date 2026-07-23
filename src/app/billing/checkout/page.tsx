import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { CheckoutShell } from '@/components/billing/checkout/CheckoutShell';

export const dynamic = 'force-dynamic';

export default async function CheckoutPage() {
  // Auth gate: /billing/checkout requires a logged-in user. Redirect to
  // /login (with next-param) so the post-login bounce returns to the
  // same checkout URL. Without this, the checkout flow surfaces a 401
  // error which is poor UX.
  const user = await dataGetUser();
  if (!user) {
    redirect('/login?next=/billing/checkout');
  }

  return (
    <>
      <Header />
      <Suspense fallback={null}>
        <CheckoutShell />
      </Suspense>
      <LandingFooter />
    </>
  );
}
