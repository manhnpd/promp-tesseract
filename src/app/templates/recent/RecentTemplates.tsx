'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, Trash2, ArrowRight } from 'lucide-react';
import {
  findTemplate,
  type Template,
} from '@/data/templates';
import {
  getRecentlyUsedIds,
  clearRecentlyUsed,
} from '@/app/templates/[id]/recently-used';
import { TemplateCard } from '@/components/templates/TemplateCard';

export default function RecentTemplates() {
  const [ids, setIds] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setIds(getRecentlyUsedIds());
    setMounted(true);
  }, []);

  const templates = ids
    .map((id) => findTemplate(id))
    .filter((t): t is Template => Boolean(t));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Lịch sử
          </p>
          <h2 className="mt-1 font-serif text-3xl font-light tracking-tight text-foreground sm:text-4xl">
            Recently used
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Tất cả template bạn đã mở gần đây — ưu tiên cái mới nhất.
            Lưu trong localStorage; xoá bất kỳ lúc nào.
          </p>
        </div>
        {templates.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              clearRecentlyUsed();
              setIds([]);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs font-medium text-muted-foreground transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Xoá toàn bộ
          </button>
        ) : null}
      </header>

      {!mounted ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-2xl border border-border bg-card/30"
            />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/30 p-12 text-center">
          <Clock className="mx-auto h-10 w-10 text-muted-foreground/50" />
          <p className="mt-3 text-sm font-semibold text-foreground">
            Chưa có template nào được dùng gần đây
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Mở một template bất kỳ ở{' '}
            <Link
              href="/templates"
              className="font-mono text-primary hover:underline"
            >
              /templates
            </Link>{' '}
            — nó sẽ xuất hiện ở đây.
          </p>
          <Link
            href="/templates"
            className="group mt-5 inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/40 px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
          >
            Browse templates
            <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      ) : (
        <>
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            {templates.length} template
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((t) => (
              <TemplateCard key={t.id} template={t} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
