import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { notFound } from 'next/navigation';
import { ArrowLeft, Store, ShieldCheck, ShoppingCart, ChevronRight } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetListing } from '@/lib/marketplace/queries';
import { dataGetUser } from '@/lib/data';
import { PaymentReturnBannerLazy } from '@/components/marketplace/PaymentReturnBannerLazy';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function formatPrice(cents: number, currency: string): string {
  const amount = cents / 100;
  if (currency === 'vnd') return `${amount.toLocaleString('vi-VN')}₫`;
  return `$${amount.toFixed(2)}`;
}

export default async function ListingDetailPage({ params, searchParams }: PageProps) {
  const user = await dataGetUser();
  const listingId = Number((await params).id);
  if (!Number.isFinite(listingId)) notFound();

  // Anyone can see published listings; owners see their own regardless of status
  const listing = await dataGetListing(listingId, user ? Number(user.id) : 0);
  if (!listing) notFound();

  const isOwner = user ? listing.seller_id === Number(user.id) : false;

  // Re-serialized to plain values for the client island boundary.
  const sp = await searchParams;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <Link href="/marketplace" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" />
          Marketplace
        </Link>

        <PaymentReturnBannerLazy searchParams={sp} />

        <article className="mt-4">
          <header className="rounded-2xl border border-border bg-card/60 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1">
                <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                  {listing.category}
                </span>
                <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{listing.title}</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Bởi {listing.seller_name ?? listing.seller_email}
                </p>
              </div>
              <div className="text-right">
                <div className="text-3xl font-bold text-primary tabular-nums">
                  {formatPrice(listing.price_cents, listing.currency)}
                </div>
                <div className="text-xs text-muted-foreground">một lần</div>
              </div>
            </div>

            <p className="mt-4 text-base text-foreground/90">{listing.description}</p>

            {listing.tags.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {listing.tags.map((t) => (
                  <span key={t} className="rounded-full bg-secondary px-2.5 py-0.5 text-xs text-muted-foreground">
                    #{t}
                  </span>
                ))}
              </div>
            ) : null}
          </header>

          {/* Preview */}
          <section className="mt-6">
            <h2 className="text-sm font-semibold text-muted-foreground">Preview prompt ({listing.preview_lines} dòng đầu)</h2>
            <pre className="mt-2 max-h-96 overflow-auto rounded-2xl border border-border bg-secondary/30 p-4 text-sm leading-relaxed whitespace-pre-wrap">
              {listing.prompt_body.split('\n').slice(0, listing.preview_lines).join('\n')}
              {listing.prompt_body.split('\n').length > listing.preview_lines ? '\n\n… (ẩn, mua để xem toàn bộ)' : ''}
            </pre>
          </section>

          {/* Purchase CTA — single CTA → /checkout/[id] */}
          {!isOwner ? (
            <div className="mt-6 rounded-2xl border border-primary/40 bg-primary/5 p-6">
              <p className="text-center text-sm text-muted-foreground">
                Mua prompt này để nhận toàn bộ nội dung + quyền sử dụng vĩnh viễn cho mục đích cá nhân & thương mại.
              </p>
              <Link
                href={`/checkout/${listing.id}`}
                className="mt-4 inline-flex h-14 w-full items-center justify-center gap-3 rounded-xl bg-primary px-6 text-lg font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 sm:w-auto"
              >
                <ShoppingCart className="h-5 w-5" />
                Mua ngay · {formatPrice(listing.price_cents, listing.currency)}
                <ChevronRight className="h-4 w-4" />
              </Link>
              <p className="mt-3 text-center text-xs text-muted-foreground">
                <ShieldCheck className="mr-1 inline h-3 w-3" />
                Thanh toán an toàn qua VNPay/MoMo/SePay (ngân hàng/ví VN). Seller nhận 70%.
              </p>
            </div>
          ) : (
            <div className="mt-6 rounded-2xl border border-border bg-card/60 p-6 text-center text-sm text-muted-foreground">
              <Store className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2">Đây là listing của bạn. <Link href="/seller/listings" className="text-primary hover:underline">Quản lý →</Link></p>
            </div>
          )}
        </article>
      </main>
      <LandingFooter />
    </>
  );
}