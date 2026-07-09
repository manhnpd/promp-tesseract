'use client';

import { useState, useMemo } from 'react';
import { TemplateCard } from './TemplateCard';
import { CategoryFilter } from './CategoryFilter';
import { TEMPLATES, type TemplateCategory } from '@/data/templates';

export function TemplatesBrowser() {
  const [cat, setCat] = useState<TemplateCategory | 'all'>('all');
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    let list = cat === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === cat);
    if (q.trim()) {
      const needle = q.toLowerCase();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(needle) ||
          t.blurb.toLowerCase().includes(needle) ||
          t.tags.some((tag) => tag.toLowerCase().includes(needle)),
      );
    }
    return list;
  }, [cat, q]);

  // Counts per category (computed once)
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: TEMPLATES.length };
    for (const t of TEMPLATES) c[t.category] = (c[t.category] ?? 0) + 1;
    return c;
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CategoryFilter active={cat} onChange={setCat} counts={counts} />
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