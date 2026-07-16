'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Clock } from 'lucide-react';
import { TemplateCard } from './TemplateCard';
import { CategoryFilter } from './CategoryFilter';
import {
  TEMPLATES,
  TEMPLATE_CATEGORIES,
  findTemplate,
  type Template,
  type TemplateCategory,
} from '@/data/templates';
import {
  getRecentlyUsedIds,
  clearRecentlyUsed,
} from '@/app/templates/[id]/recently-used';

export function TemplatesBrowser({
  initialCategory,
  initialSubCategory,
}: {
  initialCategory?: string;
  initialSubCategory?: string;
} = {}) {
  const router = useRouter();
  const search = useSearchParams();
  const isValidCategory = (v: string): v is TemplateCategory =>
    TEMPLATE_CATEGORIES.some((c) => c.id === v);
  const initialCat: TemplateCategory | 'all' =
    initialCategory && isValidCategory(initialCategory) ? initialCategory : 'all';
  const [cat, setCat] = useState<TemplateCategory | 'all'>(initialCat);
  const [q, setQ] = useState('');
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // Read tag from query string on mount + when URL changes — allows
  // `?tag=email` from the detail page to filter this list.
  const urlTag = search.get('tag') ?? '';
  const urlPreview = search.get('preview') ?? '';

  useEffect(() => {
    setRecentIds(getRecentlyUsedIds());
  }, []);

  const filtered = useMemo(() => {
    let list = cat === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);
    if (initialSubCategory) {
      list = list.filter((t) => t.subCategory === initialSubCategory);
    }
    if (q.trim()) {
      const needle = q.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(needle) ||
          t.blurb.toLowerCase().includes(needle) ||
          t.tags.some((tag) => tag.toLowerCase().includes(needle)),
      );
    }
    if (urlTag) {
      list = list.filter((t) => t.tags.includes(urlTag));
    }
    return list;
  }, [cat, q, urlTag]);

  // Recently used templates (resolved from id list, deduped vs the
  // current filter so the section never duplicates what's below).
  const recents: Template[] = useMemo(() => {
    return recentIds
      .map((id) => findTemplate(id))
      .filter((t): t is Template => Boolean(t))
      .slice(0, 5);
  }, [recentIds]);

  // Counts per category (computed once)
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: TEMPLATES.length };
    for (const t of TEMPLATES) c[t.category] = (c[t.category] ?? 0) + 1;
    return c;
  }, []);

  return (
    <div className="space-y-6">
      {/* Recently used (hidden when empty AND when on a category detail
          page — the parent page already filters by category, no need
          to also show "you used this before" clutter) */}
      {recents.length > 0 && !initialCategory ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              <Clock className="h-3.5 w-3.5" />
              Recently used
            </h2>
            <button
              type="button"
              onClick={() => {
                clearRecentlyUsed();
                setRecentIds([]);
              }}
              className="text-[11px] text-muted-foreground hover:text-foreground"
            >
              Xoá lịch sử
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {recents.map((t) => (
              <RecentCard key={t.id} template={t} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Tag-filter active? show a "filtered by tag" chip */}
      {urlTag ? (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <span className="text-muted-foreground">Lọc theo tag:</span>
          <span className="rounded-full bg-primary/15 px-2 py-0.5 font-mono text-xs text-primary">
            #{urlTag}
          </span>
          <button
            type="button"
            onClick={() => router.replace('/templates', { scroll: false })}
            className="ml-auto text-xs text-muted-foreground hover:text-foreground"
          >
            Bỏ lọc
          </button>
        </div>
      ) : null}

      {/* Tag-filtered preview coming from /templates/[id]?preview=<id> */}
      {urlPreview ? (
        <PreviewHighlight templateId={urlPreview} />
      ) : null}

      {/* Filter bar — category filter is hidden when the parent page
          already narrowed the list (e.g. /templates?cat=marketing).
          A single search box is enough on a category detail page. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        {initialCategory ? null : (
          <CategoryFilter active={cat} onChange={setCat} counts={counts} />
        )}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm template theo tên, tag…"
          className="h-10 w-full rounded-lg border border-border bg-secondary/40 px-3 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:w-64"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center text-sm text-muted-foreground">
          Không tìm thấy template nào phù hợp. Thử từ khoá khác hoặc đổi category.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((t) => (
            <TemplateCard key={t.id} template={t} />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Compact "recently used" card — just a title + blurb + framework
 * tag, links to the detail page. Smaller than the full TemplateCard
 * so 5 fit on a single desktop row.
 */
function RecentCard({ template }: { template: Template }) {
  return (
    <a
      href={`/templates/${template.id}`}
      className="group flex flex-col gap-1 rounded-lg border border-border bg-card/60 p-3 transition hover:border-primary/40 hover:bg-card"
    >
      <div className="flex items-start justify-between gap-1">
        <span className="line-clamp-2 text-sm font-medium leading-snug group-hover:text-primary">
          {template.title}
        </span>
        {template.framework ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-primary">
            {template.framework}
          </span>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs text-muted-foreground">{template.blurb}</p>
    </a>
  );
}

function PreviewHighlight({ templateId }: { templateId: string }) {
  const t = findTemplate(templateId);
  if (!t) return null;
  return (
    <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">
        Đang xem trước
      </p>
      <h3 className="mt-1 text-lg font-bold">{t.title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{t.blurb}</p>
      <a
        href={`/templates/${t.id}`}
        className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        Mở trang chi tiết →
      </a>
    </div>
  );
}
