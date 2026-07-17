import { redirect } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount } from '@/lib/marketplace/queries';
import { NewListingForm } from '@/components/marketplace/NewListingForm';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Tạo listing · PrompTesseract Marketplace · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

export default async function NewListingPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/listings/new');

  const account = await dataGetConnectAccount(Number(user.id));
  if (!account?.charges_enabled) {
    redirect('/seller/onboarding');
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold">Tạo listing mới</h1>
        <p className="mt-2 text-muted-foreground">
          Mô tả prompt + paste body. Buyer sẽ thấy preview 5 dòng đầu trước khi mua.
        </p>
        <div className="mt-8">
          <NewListingForm />
        </div>
      </main>
      <Footer />
    </>
  );
}