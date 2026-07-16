import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { TemplatesBrowser } from '@/components/templates/TemplatesBrowser';
import { CategoryGrid } from '@/components/templates/CategoryGrid';
import { TEMPLATE_CATEGORIES, SUB_CATEGORIES } from '@/data/templates';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export const metadata = {
  title: 'Templates · Prompt mẫu có sẵn',
  description:
    '50+ prompt template được tuyển chọn cho marketing, content, engineering, sales, support, research. Một click đùng, tự động tối ưu theo framework.',
};

function asString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

const VALID_CATEGORIES = TEMPLATE_CATEGORIES.map((c) => c.id) as readonly string[];

/**
 * Three-level /templates UX:
 *   - /templates                        → grouped sub-category grid
 *   - /templates?cat=marketing          → category detail: sub-categories
 *                                         + prefiltered template list
 *   - /templates?sub=email-marketing    → directly into sub-category
 */
export default async function TemplatesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const cat = asString(sp.cat);
  const sub = asString(sp.sub);

  const validCat = VALID_CATEGORIES.includes(cat)
    ? (cat as (typeof TEMPLATE_CATEGORIES)[number]['id'])
    : null;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">Templates</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Bộ sưu tập prompt mẫu có sẵn — một click đùng, tự động tối ưu theo framework.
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
          {sub ? (
            <CategoryDetail sub={sub} cat={validCat ?? ''} />
          ) : validCat ? (
            <CategoryDetail cat={validCat} />
          ) : (
            <CategoryGrid />
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}

function CategoryDetail({
  cat,
  sub,
}: {
  cat: string;
  sub?: string;
}) {
  const meta = TEMPLATE_CATEGORIES.find((c) => c.id === cat);

  // Sub-category: skip the sub-grid, go straight to the templates
  // list prefiltered to that sub. Header still shows the sub name.
  if (sub) {
    const subMeta = SUB_CATEGORIES.find((s) => s.id === sub);
    return (
      <div>
        <Link
          href={`/templates?cat=${cat}`}
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" />
          {meta?.name ?? cat}
        </Link>
        <header className="mt-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {meta?.icon} {meta?.name ?? cat} · {subMeta?.label ?? sub}
          </p>
          <h2 className="mt-1 font-serif text-3xl font-light tracking-tight text-foreground sm:text-4xl">
            {subMeta?.label ?? sub}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">{subMeta?.blurb}</p>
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
            <TemplatesBrowser
              initialCategory={cat}
              initialSubCategory={sub}
            />
          </Suspense>
        </div>
      </div>
    );
  }

  // Category detail: show the 3 sub-categories of this parent
  // + the prefiltered template list.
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
          Tất cả template thuộc {meta?.name ?? cat}. Bấm vào card sub-category
          để lọc, hoặc scroll xuống xem toàn bộ.
        </p>
      </header>

      {/* Sub-category grid for this parent only */}
      <div className="mt-8">
        <CategoryGrid parent={meta?.id} />
      </div>

      <h3 className="mt-10 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
        Templates
      </h3>
      <div className="mt-3">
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
