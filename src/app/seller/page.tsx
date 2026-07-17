import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Store, Plus, ListChecks, Wallet, AlertCircle } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount, dataListSellerListings, dataSellerEarnings } from '@/lib/marketplace/queries';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Seller Dashboard · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function SellerDashboard() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller');

  const account = await dataGetConnectAccount(Number(user.id));
  const listings = await dataListSellerListings(Number(user.id));
  const earnings = await dataSellerEarnings(Number(user.id));

  const ready = !!account?.charges_enabled;
  const publishedCount = listings.filter((l) => l.status === 'published').length;
  const draftCount = listings.filter((l) => l.status === 'draft').length;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold sm:text-4xl">
              <Store className="h-7 w-7 text-primary" />
              Seller Dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Bán prompt cho cộng đồng — Stripe Connect xử lý thanh toán, bạn nhận 70% doanh thu.
            </p>
          </div>
        </div>

        {/* Onboarding callout */}
        {!ready ? (
          <section className="mt-6 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
              <div className="flex-1">
                <h2 className="font-semibold text-amber-900 dark:text-amber-200">
                  Hoàn tất Stripe Connect để bắt đầu bán
                </h2>
                <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
                  Bạn cần một tài khoản Stripe Connect Express với thông tin KYC đã submit.
                  Quá trình mất khoảng 5 phút.
                </p>
                <Link
                  href="/seller/onboarding"
                  className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-amber-600 px-5 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  Bắt đầu onboarding →
                </Link>
              </div>
            </div>
          </section>
        ) : null}

        {/* Earnings summary */}
        <section className="mt-6 grid gap-3 sm:grid-cols-4">
          <StatCard icon={<ListChecks className="h-4 w-4 text-sky-500" />} label="Tổng sales" value={earnings.totalSales.toString()} />
          <StatCard
            icon={<Wallet className="h-4 w-4 text-emerald-500" />}
            label="Doanh thu gộp"
            value={formatPrice(earnings.totalRevenueCents)}
            sub={`Phí nền tảng: ${formatPrice(earnings.totalPlatformFeeCents)}`}
          />
          <StatCard
            icon={<Wallet className="h-4 w-4 text-amber-500" />}
            label="Sẽ payout (70%)"
            value={formatPrice(earnings.pendingPayoutsCents)}
            sub="Stripe auto-payout hàng tuần"
          />
          <StatCard
            icon={<Store className="h-4 w-4 text-primary" />}
            label="Listings"
            value={`${publishedCount} pub · ${draftCount} draft`}
            sub={`${listings.length} tổng`}
          />
        </section>

        {/* Listings */}
        <section className="mt-10">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-muted-foreground">Listings của bạn</h2>
            {ready ? (
              <Link
                href="/seller/listings/new"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="h-3.5 w-3.5" />
                Tạo listing
              </Link>
            ) : null}
          </div>

          {listings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
              <p className="text-muted-foreground">Chưa có listing nào.</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card/60">
              {listings.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <Link href={`/marketplace/${l.id}`} className="min-w-0 flex-1 hover:text-primary">
                    <div className="line-clamp-1 text-sm font-medium">{l.title}</div>
                    <div className="text-xs text-muted-foreground">
                      {l.category} · {l.view_count} views · {l.purchase_count} sales
                    </div>
                  </Link>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      l.status === 'published'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : l.status === 'draft'
                          ? 'bg-secondary text-muted-foreground'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {l.status}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatPrice(l.price_cents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}

function StatCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
      {sub ? <div className="text-[11px] text-muted-foreground">{sub}</div> : null}
    </div>
  );
}