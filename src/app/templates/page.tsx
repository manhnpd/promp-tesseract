import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { TemplatesBrowser } from '@/components/templates/TemplatesBrowser';
import { CategoryGrid } from '@/components/templates/CategoryGrid';
import { TEMPLATE_CATEGORIES } from '@/data/templates';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const metadata = {
  title: 'Templates · Prompt mẫu có sẵn',
  description:
    '50+ prompt template được tuyển chọn cho marketing, content, engineering, sales, support, research. Một click để dùng.',
};

function asString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

/**
 * Two-level /templates UX:
 *   - /templates                → category grid (entry point)
 *   - /templates?cat=marketing  → category detail (prefiltered list)
 *
 * The category view is the existing TemplatesBrowser with the category
 * pill locked to the chosen one; a back link returns to the grid.
 */
export default async function TemplatesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const cat = asString(sp.cat) as
    | 'marketing'
    | 'content'
    | 'engineering'
    | 'sales'
    | 'support'
    | 'research'
    | '';
  const validCat = TEMPLATE_CATEGORIES.find((c) => c.id === cat);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">Templates</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Bộ sưu tập prompt mẫu có sẵn — một click để dùng, tự động tối ưu theo framework.
              Bạn có thể tuỳ chỉnh lại sau.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            + Tạo prompt mới
          </Link>
        </div>

        <div className="mt-10">
          {validCat ? (
            <CategoryDetail cat={validCat.id} />
          ) : (
            <CategoryGrid />
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

function CategoryDetail({ cat }: { cat: string }) {
  const meta = TEMPLATE_CATEGORIES.find((c) => c.id === cat);
  return (
    <div>
      <Link
        href="/templates"
        className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition hover:text-foreground"
      >
        <ArrowLeft className="h-3 w-3" />
        Tất cả categories
      </Link>
      <header className="mt-3">
        <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
          {meta?.icon} {meta?.name ?? cat}
        </p>
        <h2 className="mt-1 font-serif text-3xl font-light tracking-tight text-foreground sm:text-4xl">
          {meta?.name ?? cat}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Tất cả template thuộc {meta?.name ?? cat}. Bấm vào card để xem chi tiết.
        </p>
      </header>
      <div className="mt-8">
        <Suspense
          fallback={
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-48 animate-pulse rounded-2xl border border-border bg-card/30"
                />
              ))}
            </div>
          }
        >
          <TemplatesBrowser initialCategory={cat} />
        </Suspense>
      </div>
    </div>
  );
}
