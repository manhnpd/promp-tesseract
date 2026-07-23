import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Plus, ArrowLeft, Store, Pencil, ExternalLink } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import { dataListSellerListings, dataSellerEarnings } from '@/lib/marketplace/queries';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Quản lý Listings · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

function formatPrice(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function SellerListingsPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/listings');

  const [listings, earnings] = await Promise.all([
    dataListSellerListings(Number(user.id)),
    dataSellerEarnings(Number(user.id)),
  ]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <Link href="/seller" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Dashboard
        </Link>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold">
              <Store className="h-7 w-7 text-primary" />
              Listings của tôi
            </h1>
            <p className="mt-2 text-muted-foreground">
              {listings.length} listings · {formatPrice(earnings.totalRevenueCents)} doanh thu gộp ·{' '}
              {formatPrice(earnings.pendingPayoutsCents)} sẽ payout
            </p>
          </div>
          <Link
            href="/seller/listings/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" />
            Tạo listing
          </Link>
        </div>

        {listings.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
            <p className="text-muted-foreground">Chưa có listing nào. Tạo listing đầu tiên.</p>
          </div>
        ) : (
          <div className="mt-8 space-y-3">
            {listings.map((l) => (
              <div
                key={l.id}
                className="flex flex-col gap-2 rounded-2xl border border-border bg-card/60 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/marketplace/${l.id}`}
                    className="line-clamp-1 text-base font-semibold hover:text-primary"
                  >
                    {l.title}
                  </Link>
                  <p className="line-clamp-1 text-sm text-muted-foreground">{l.description}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>👁 {l.view_count}</span>
                    <span>·</span>
                    <span>🛒 {l.purchase_count}</span>
                    <span>·</span>
                    <span>{l.category}</span>
                    {l.tags.length > 0 ? (
                      <>
                        <span>·</span>
                        <span>{l.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}</span>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:justify-end">
                    {l.status === 'published' ? (
                      <a
                        href={`/marketplace/${l.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 hover:bg-secondary"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Xem
                      </a>
                    ) : null}
                    <Link
                      href={`/seller/listings/${l.id}/edit`}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 hover:bg-secondary"
                    >
                      <Pencil className="h-3 w-3" />
                      Chỉnh sửa
                    </Link>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        l.status === 'published'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : l.status === 'draft'
                            ? 'bg-secondary text-muted-foreground'
                            : l.status === 'unlisted'
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-red-500/15 text-red-700 dark:text-red-300'
                      }`}
                    >
                      {l.status}
                    </span>
                    <span className="text-lg font-bold tabular-nums text-primary">
                      {formatPrice(l.price_cents)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <LandingFooter />
    </>
  );
}