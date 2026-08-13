import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  FileText,
  GitPullRequest,
  Mail,
  Phone,
  type LucideIcon,
} from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { TemplatesBrowser } from '@/components/templates/TemplatesBrowser';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { CategoryGrid } from '@/components/templates/CategoryGrid';
import {
  TEMPLATE_CATEGORIES,
  SUB_CATEGORIES,
  TEMPLATES,
  type Template,
} from '@/data/templates';
import {
  COLLECTIONS,
  type TemplateCollection,
} from '@/data/templates-collections';
import { dataGetUser, type UserMe } from '@/lib/data';
import { getFavoritedByUser } from '@/lib/repos/templates-analytics';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('templates.title', locale)} · PrompTesseract`,
    description: serverT('templates.metaDescription', locale),
  };
}

type TemplateWithMetadata = Template;

const COLLECTION_ICONS: Record<string, LucideIcon> = {
  mail: Mail,
  phone: Phone,
  'book-open': BookOpen,
  'file-text': FileText,
  'git-pull-request': GitPullRequest,
};

function asString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

const VALID_CATEGORIES = TEMPLATE_CATEGORIES.map((c) => c.id) as readonly string[];
const CATALOG = TEMPLATES;

function popularityOf(template: TemplateWithMetadata): number {
  return template.popularity;
}

function updatedAtOf(template: TemplateWithMetadata): number {
  const timestamp = Date.parse(template.lastUpdated);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function topPicks(limit: number): TemplateWithMetadata[] {
  return CATALOG
    .map((template, index) => ({ template, index }))
    .sort(
      (a, b) =>
        popularityOf(b.template) - popularityOf(a.template) || a.index - b.index,
    )
    .slice(0, limit)
    .map(({ template }) => template);
}

function newestTemplates(limit: number): TemplateWithMetadata[] {
  return CATALOG
    .map((template, index) => ({ template, index }))
    .sort(
      (a, b) =>
        updatedAtOf(b.template) - updatedAtOf(a.template) || a.index - b.index,
    )
    .slice(0, limit)
    .map(({ template }) => template);
}

/**
 * Favorites are optional until the server-side favorites table is available
 * on an existing deployment. A missing table should never make the public
 * templates landing page fail, so this read is deliberately best-effort.
 */
async function getFavoriteTemplates(user: UserMe): Promise<TemplateWithMetadata[]> {
  if (!user) return [];

  const userId = Number(user.id);
  if (!Number.isInteger(userId)) return [];

  try {
    const favoriteIds = new Set(await getFavoritedByUser(userId));
    return CATALOG
      .filter((template) => favoriteIds.has(template.id))
      .sort(
        (a, b) => popularityOf(b) - popularityOf(a) || updatedAtOf(b) - updatedAtOf(a),
      )
      .slice(0, 4);
  } catch {
    // A missing optional table should never turn the public landing page into
    // a 500 on an older deployment.
    return [];
  }
}

export default async function TemplatesPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const cat = asString(sp.cat);
  const sub = asString(sp.sub);

  const validCat = VALID_CATEGORIES.includes(cat)
    ? (cat as (typeof TEMPLATE_CATEGORIES)[number]['id'])
    : null;
  const isLanding = !sub && !validCat;
  const user = isLanding ? await dataGetUser() : null;
  const favorites = user ? await getFavoriteTemplates(user) : [];

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
              Prompt library / 01
            </p>
            <h1 className="mt-2 font-serif text-4xl font-light tracking-tight text-foreground sm:text-5xl">
              Templates
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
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

        {isLanding ? (
          <LandingSections favorites={favorites} />
        ) : (
          <div className="mt-10">
            {sub ? (
              <CategoryDetail sub={sub} cat={validCat ?? ''} />
            ) : (
              <CategoryDetail cat={validCat ?? ''} />
            )}
          </div>
        )}
      </main>
      <LandingFooter />
    </>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  id,
}: {
  eyebrow: string;
  title: string;
  description: string;
  id?: string;
}) {
  return (
    <header>
      <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
        {eyebrow}
      </p>
      <h2 id={id} className="mt-2 font-serif text-3xl font-light tracking-tight text-foreground sm:text-4xl">
        {title}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
    </header>
  );
}

function TemplateRail({ templates }: { templates: TemplateWithMetadata[] }) {
  return (
    <div className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-5">
      {templates.map((template) => (
        <div key={template.id} className="min-w-[min(82vw,19rem)] snap-start sm:min-w-0">
          <TemplateCard template={template} />
        </div>
      ))}
    </div>
  );
}

function collectionIcon(name: string): LucideIcon {
  return COLLECTION_ICONS[name] ?? BookOpen;
}

function CollectionCards({ collections }: { collections: TemplateCollection[] }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {collections.map((collection) => {
        const Icon = collectionIcon(collection.icon);
        return (
          <Link
            key={collection.id}
            href={`/templates/collections/${collection.id}`}
            className="group relative flex min-h-48 flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950/60 p-5 transition duration-300 hover:-translate-y-0.5 hover:border-white/30 hover:bg-slate-900/80"
          >
            <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-cyan-300/70 via-violet-300/40 to-transparent opacity-70 transition group-hover:opacity-100" />
            <div className="flex items-start justify-between gap-4">
              <div className="grid h-10 w-10 place-items-center rounded-lg border border-white/10 bg-white/5 text-cyan-200">
                <Icon className="h-4 w-4" />
              </div>
              <ArrowUpRight className="h-4 w-4 text-white/30 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/80" />
            </div>
            <h3 className="mt-8 font-serif text-xl font-light text-white">{collection.name}</h3>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-white/55">{collection.blurb}</p>
            <p className="mt-5 font-mono text-[10px] uppercase tracking-widest text-white/35">
              {collection.templateIds.length} templates · Xem collection
            </p>
          </Link>
        );
      })}
    </div>
  );
}

function LandingSections({ favorites }: { favorites: TemplateWithMetadata[] }) {
  return (
    <div className="mt-14 space-y-16">
      <section aria-labelledby="top-picks-heading">
        <SectionHeading
          id="top-picks-heading"
          eyebrow="Curated signal"
          title="Top picks for you"
          description="Những prompt đang được chọn nhiều nhất — bắt đầu nhanh với các use case đã được kiểm chứng."
        />
        <div className="mt-7">
          <TemplateRail templates={topPicks(5)} />
        </div>
      </section>

      <section className="border-t border-white/10 pt-14" aria-labelledby="new-templates-heading">
        <SectionHeading
          id="new-templates-heading"
          eyebrow="Fresh from the studio"
          title="New this month"
          description="Các template được cập nhật gần đây để bạn luôn làm việc với phiên bản mới nhất."
        />
        <div className="mt-7">
          <TemplateRail templates={newestTemplates(5)} />
        </div>
      </section>

      {favorites.length > 0 ? (
        <section className="border-t border-white/10 pt-14" aria-labelledby="favorites-heading">
          <SectionHeading
            id="favorites-heading"
            eyebrow="Your shelf"
            title="Favorites"
            description="Bốn prompt bạn lưu, sẵn sàng để mở lại và dùng tiếp."
          />
          <div className="mt-7">
            <TemplateRail templates={favorites} />
          </div>
        </section>
      ) : null}

      <section className="border-t border-white/10 pt-14" aria-label="Browse by category">
        <CategoryGrid />
      </section>

      <section className="border-t border-white/10 pt-14" aria-labelledby="collections-heading">
        <SectionHeading
          id="collections-heading"
          eyebrow="Ready-made paths"
          title="Templates by collection"
          description="Các bộ prompt nhỏ, có chủ đích, để bạn đi từ câu hỏi đầu tiên đến output cuối cùng."
        />
        <div className="mt-7">
          <CollectionCards collections={COLLECTIONS.slice(0, 3)} />
        </div>
      </section>
    </div>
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
