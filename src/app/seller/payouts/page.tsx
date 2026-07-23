import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, Wallet, Clock, TrendingUp } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { dataListSalesForSeller, dataSellerEarnings } from '@/lib/marketplace/queries';
import { RelativeTime } from '@/components/ui/RelativeTime';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Payouts · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function PayoutsPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/payouts');

  const [sales, earnings] = await Promise.all([
    dataListSalesForSeller(Number(user.id)),
    dataSellerEarnings(Number(user.id)),
  ]);

  const recentSales = sales.slice(0, 20);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <Link href="/seller" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>

        <h1 className="mt-3 flex items-center gap-2 text-3xl font-bold">
          <Wallet className="h-7 w-7 text-primary" />
          Payouts
        </h1>
        <p className="mt-2 text-muted-foreground">
          Số dư được admin xử lý payout thủ công theo lịch đã cấu hình (thường hàng tuần).
        </p>

        {/* Summary */}
        <section className="mt-8 grid gap-3 sm:grid-cols-3">
          <Stat icon={<TrendingUp className="h-4 w-4 text-emerald-500" />} label="Tổng sales" value={earnings.totalSales.toString()} />
          <Stat icon={<Wallet className="h-4 w-4 text-amber-500" />} label="Sẽ payout (70%)" value={formatPrice(earnings.pendingPayoutsCents)} />
          <Stat icon={<Wallet className="h-4 w-4 text-muted-foreground" />} label="Phí nền tảng (30%)" value={formatPrice(earnings.totalPlatformFeeCents)} />
        </section>

        {/* Recent sales */}
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
            Sales gần đây ({recentSales.length})
          </h2>
          {recentSales.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center text-sm text-muted-foreground">
              Chưa có sales nào. Chia sẻ listings của bạn để bắt đầu kiếm tiền.
            </div>
          ) : (
            <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card/60">
              {recentSales.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="text-xs text-muted-foreground">#{s.id}</span>
                    <span className="font-mono text-xs">listing {s.listing_id}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        s.status === 'succeeded'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : s.status === 'pending'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : s.status === 'refunded'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatPrice(s.amount_cents)}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    (net {formatPrice(s.amount_cents - s.platform_fee_cents)})
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    <Clock className="mr-1 inline h-3 w-3" />
                    <RelativeTime from={s.created_at} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}