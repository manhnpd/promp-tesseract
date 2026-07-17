import { redirect } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import Link from 'next/link';
import { CheckCircle2, RefreshCw } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount } from '@/lib/marketplace/queries';

export const dynamic = 'force-dynamic';

export default async function OnboardingReturnPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/onboarding/return');

  const account = await dataGetConnectAccount(Number(user.id));
  const ready = !!account?.charges_enabled;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-md px-4 py-16 text-center">
        {ready ? (
          <>
            <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-500" />
            <h1 className="mt-4 text-2xl font-bold">Hoàn tất onboarding!</h1>
            <p className="mt-2 text-muted-foreground">
              Tài khoản Stripe Connect của bạn đã được bật charges. Bạn có thể bắt đầu bán prompt ngay.
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link
                href="/seller/listings/new"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Tạo listing
              </Link>
              <Link
                href="/seller"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-card px-6 text-sm font-medium hover:bg-secondary"
              >
                Về dashboard
              </Link>
            </div>
          </>
        ) : (
          <>
            <RefreshCw className="mx-auto h-16 w-16 text-amber-500" />
            <h1 className="mt-4 text-2xl font-bold">Đang chờ Stripe review</h1>
            <p className="mt-2 text-muted-foreground">
              Bạn đã hoàn tất KYC nhưng Stripe cần vài phút để review và bật charges.
              Refresh trang sau vài phút.
            </p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <a
                href="/seller/onboarding/return"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh
              </a>
              <Link
                href="/seller"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-card px-6 text-sm font-medium hover:bg-secondary"
              >
                Về dashboard
              </Link>
            </div>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}