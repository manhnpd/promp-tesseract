'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Clock,
  Search,
  X,
  ArrowUpDown,
  Inbox,
  Sparkles,
} from 'lucide-react';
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
import { cn } from '@/lib/utils';

type SortOrder = 'default' | 'title-asc';

const SORT_OPTIONS: Array<{ value: SortOrder; label: string }> = [
  { value: 'default', label: 'Mặc định' },
  { value: 'title-asc', label: 'A → Z' },
];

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
  // Input value is what the user sees; the debounced value is what
  // actually drives the filter (so we don't re-filter on every keystroke).
  const [q, setQ] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [sort, setSort] = useState<SortOrder>('default');
  const [recentIds, setRecentIds] = useState<string[]>([]);

  // Read tag from query string on mount + when URL changes — allows
  // `?tag=email` from the detail page to filter this list.
  const urlTag = search.get('tag') ?? '';
  const urlPreview = search.get('preview') ?? '';

  // Debounce search input: 180ms after the last keystroke before
  // re-running the filter memo. The visible input updates instantly
  // (so the user sees what they typed) — only the filter result
  // is delayed.
  useEffect(() => {
    const id = setTimeout(() => setQDebounced(q), 180);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    setRecentIds(getRecentlyUsedIds());
  }, []);

  const filtered = useMemo(() => {
    let list = cat === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);
    if (initialSubCategory) {
      list = list.filter((t) => t.subCategory === initialSubCategory);
    }
    if (urlTag) {
      list = list.filter((t) => t.tags.includes(urlTag));
    }
    if (qDebounced.trim()) {
      const needle = qDebounced.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(needle) ||
          t.blurb.toLowerCase().includes(needle) ||
          t.tags.some((tag) => tag.toLowerCase().includes(needle)),
      );
    }
    if (sort === 'title-asc') {
      list = [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [cat, qDebounced, urlTag, sort, initialSubCategory]);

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

  // Tag chips that appear in the current filtered set (max 8).
  // Clicking a tag toggles it as the `?tag=` filter.
  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const t of filtered) for (const tag of t.tags) set.add(tag);
    return Array.from(set).sort().slice(0, 8);
  }, [filtered]);

  // Heuristic suggestions for the empty state: top 3 most popular
  // tags from the unfiltered (cat) pool, plus recent categories.
  const emptySuggestions = useMemo(() => {
    const seen = new Set<string>();
    const out: Array<{ label: string; href: string }> = [];
    const base = cat === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);
    for (const t of base) {
      for (const tag of t.tags) {
        if (seen.has(tag)) continue;
        seen.add(tag);
        out.push({ label: `#${tag}`, href: `/templates?tag=${tag}` });
        if (out.length >= 6) break;
      }
      if (out.length >= 6) break;
    }
    return out;
  }, [cat]);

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

      {/* Tag-filter active? show a "filtered by tag" chip + clear */}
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

      {/* Filter bar — category filter hidden when a parent page
          already narrowed the list. Search is debounced. */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm template theo tên, tag…"
              className="h-10 w-full rounded-lg border border-border bg-secondary/40 pl-9 pr-9 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {q ? (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label="Xoá tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
          {initialCategory ? null : (
            <CategoryFilter active={cat} onChange={setCat} counts={counts} />
          )}
        </div>
        <div className="flex items-center gap-2 text-xs">
          <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOrder)}
            className="h-9 rounded-lg border border-border bg-secondary/40 px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Tag filter chips for the current filtered set. Only show
          chips that are in the filtered set, so the user can't apply
          a filter that would result in 0 results. */}
      {availableTags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span className="font-mono uppercase tracking-widest">Tags:</span>
          {availableTags.map((tag) => {
            const isActive = urlTag === tag;
            const href = isActive
              ? (initialCategory
                  ? `/templates?cat=${initialCategory}${initialSubCategory ? `&sub=${initialSubCategory}` : ''}`
                  : '/templates')
              : (initialCategory
                  ? `/templates?cat=${initialCategory}${initialSubCategory ? `&sub=${initialSubCategory}` : ''}&tag=${tag}`
                  : `/templates?tag=${tag}`);
            return (
              <Link
                key={tag}
                href={href}
                className={cn(
                  'rounded-full border px-2 py-0.5 transition',
                  isActive
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border bg-secondary/40 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                #{tag}
              </Link>
            );
          })}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <EmptyState q={q} urlTag={urlTag} suggestions={emptySuggestions} />
      ) : (
        <>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Hiển thị {filtered.length} template{qDebounced.trim() ? ` khớp "${qDebounced}"` : ''}
            {urlTag ? ` với tag #${urlTag}` : ''}
            {initialSubCategory ? ` trong sub-category` : ''}
            {cat !== 'all' ? ` · ${cat}` : ''}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((t) => (
              <TemplateCard key={t.id} template={t} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * Better empty state with suggestions when search / tag / filter
 * returns no templates. Replaces the old generic "không tìm thấy"
 * message with actionable next steps.
 */
function EmptyState({
  q,
  urlTag,
  suggestions,
}: {
  q: string;
  urlTag: string;
  suggestions: Array<{ label: string; href: string }>;
}) {
  const hasFilter = Boolean(q.trim() || urlTag);
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/30 p-10 text-center">
      <Inbox className="mx-auto h-10 w-10 text-muted-foreground/60" />
      <p className="mt-3 text-sm font-semibold text-foreground">
        Không tìm thấy template nào
        {hasFilter ? ' khớp với filter hiện tại' : ''}
      </p>
      {q.trim() ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Với từ khoá "{q.trim()}"
        </p>
      ) : null}
      {urlTag ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Với tag <span className="font-mono">#{urlTag}</span>
        </p>
      ) : null}
      {suggestions.length > 0 ? (
        <div className="mt-5">
          <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
            Thử filter khác
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {suggestions.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="rounded-full border border-border bg-secondary/40 px-3 py-1 text-xs text-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
              >
                {s.label}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <Link
          href="/templates"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
        >
          <Sparkles className="h-3 w-3" />
          Xoá filter
        </Link>
      </div>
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
