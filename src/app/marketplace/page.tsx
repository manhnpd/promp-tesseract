import Link from 'next/link';
import { Store, Sparkles } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataListPublishedListings } from '@/lib/marketplace/queries';
import { ListingCardLazy } from '@/components/marketplace/ListingCardLazy';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('marketplace.title', locale)} · PrompTesseract`,
    description: serverT('marketplace.metaDescription', locale),
  };
}

export const dynamic = 'force-dynamic';

interface SearchParams {
  searchParams: Promise<{ category?: string; q?: string; sort?: string }>;
}

const CATEGORIES = [
  { id: 'all', name: 'Tất cả', icon: '✨' },
  { id: 'marketing', name: 'Marketing', icon: '📣' },
  { id: 'content', name: 'Content', icon: '✍️' },
  { id: 'engineering', name: 'Engineering', icon: '⚙️' },
  { id: 'sales', name: 'Sales', icon: '💼' },
  { id: 'research', name: 'Research', icon: '🔍' },
];

export default async function MarketplacePage({ searchParams }: SearchParams) {
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const params = await searchParams;
  const category = params.category ?? 'all';
  const sort = (params.sort ?? 'newest') as 'newest' | 'popular' | 'price_asc' | 'price_desc';
  const search = params.q ?? '';

  const listings = await dataListPublishedListings({
    category: category !== 'all' ? category : undefined,
    search: search || undefined,
    sort,
    limit: 60,
  });

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold sm:text-4xl">
              <Store className="h-7 w-7 text-primary" />
              Marketplace
            </h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Mua prompt chất lượng cao từ cộng đồng — seller nhận 70% doanh thu.
            </p>
          </div>
          <Link
            href="/seller"
            className="inline-flex items-center gap-2 rounded-lg bg-primary/10 px-4 py-2 text-sm font-medium text-primary hover:bg-primary/20"
          >
            <Sparkles className="h-4 w-4" />
            Trở thành seller
          </Link>
        </div>

        {/* Category pills */}
        <div className="mt-6 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => {
            const isActive = category === c.id;
            const href = c.id === 'all' ? '/marketplace' : `/marketplace?category=${c.id}`;
            return (
              <Link
                key={c.id}
                href={href}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                  isActive
                    ? 'border-primary/50 bg-primary/15 text-primary'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
              >
                <span>{c.icon}</span>
                <span className="font-medium">{c.name}</span>
              </Link>
            );
          })}
        </div>

        {/* Search + Sort */}
        <form action="/marketplace" method="get" className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          {category !== 'all' ? <input type="hidden" name="category" value={category} /> : null}
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder="Tìm prompt theo tên, mô tả, tag…"
            className="h-10 w-full rounded-lg border border-border bg-secondary/40 px-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-72"
          />
          <select
            name="sort"
            defaultValue={sort}
            className="h-10 rounded-lg border border-border bg-secondary/40 px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="newest">Mới nhất</option>
            <option value="popular">Phổ biến</option>
            <option value="price_asc">Giá ↑</option>
            <option value="price_desc">Giá ↓</option>
          </select>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            Áp dụng
          </button>
        </form>

        {/* Results */}
        {listings.length === 0 ? (
          <div className="mt-12 rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
            <p className="text-muted-foreground">
              {t('marketplace.emptyState')}
            </p>
          </div>
        ) : (
          <>
            <p className="mt-6 text-xs text-muted-foreground">
              {listings.length} kết quả
            </p>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {listings.map((l) => (
                <ListingCardLazy key={l.id} listing={l} />
              ))}
            </div>
          </>
        )}
      </main>
      <LandingFooter />
    </>
  );
}