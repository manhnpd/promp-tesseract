import { redirect } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount } from '@/lib/marketplace/queries';
import nextDynamic from 'next/dynamic';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// NewListingForm is 718 lines — form state + tag chip input + draft
// autosave + markdown editor. Lazy so the new-listing page chrome and
// any pending-listings table render immediately. Alias avoids
// shadowing the page's `export const dynamic = 'force-dynamic'`.
const NewListingForm = nextDynamic(
  () => import('@/components/marketplace/NewListingForm').then((m) => m.NewListingForm),
  {
    loading: () => (
      <div className="space-y-4">
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-24 animate-pulse rounded-lg bg-secondary/30" />
        <div className="h-64 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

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