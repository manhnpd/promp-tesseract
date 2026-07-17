'use client';

import { useState, useMemo } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import {
  Search,
  Trash2,
  EyeOff,
  Loader2,
  ExternalLink,
  CheckSquare,
  Square,
} from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import type { AdminPromptRow } from '@/lib/admin-queries';

interface Props {
  prompts: AdminPromptRow[];
}

type Filter = 'all' | 'public' | 'private';

export function PromptsClient({ prompts: initial }: Props) {
  const { t } = useT();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [prompts, setPrompts] = useState(initial);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const toast = useToast();

  const filtered = useMemo(() => {
    let r = prompts;
    if (filter === 'public') r = r.filter((p) => p.is_public);
    if (filter === 'private') r = r.filter((p) => !p.is_public);
    if (search) {
      const s = search.toLowerCase();
      r = r.filter(
        (p) =>
          p.original.toLowerCase().includes(s) ||
          p.enhanced.toLowerCase().includes(s) ||
          p.email.toLowerCase().includes(s),
      );
    }
    return r;
  }, [prompts, filter, search]);

  // Selection state is reset when the underlying list changes (e.g. after
  // filtering drops already-selected rows from view).
  const visibleSelectedCount = useMemo(() => {
    const visibleIds = new Set(filtered.map((p) => p.id));
    let n = 0;
    for (const id of selectedIds) if (visibleIds.has(id)) n++;
    return n;
  }, [filtered, selectedIds]);

  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedCount === filtered.length;
  const someVisibleSelected = visibleSelectedCount > 0 && !allVisibleSelected;

  function toggleOne(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((p) => p.id)));
    }
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function action(promptId: number, act: 'unpublish' | 'delete') {
    if (act === 'delete' && !window.confirm(`Xoá prompt #${promptId}? Hành động KHÔNG thể hoàn tác.`)) return;
    setBusyId(promptId);
    try {
      const res = await fetch(`/api/admin/prompts/${promptId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: act, promptId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.error);
      if (act === 'delete') {
        setPrompts(prompts.filter((p) => p.id !== promptId));
        toast.success('Đã xoá prompt');
      } else {
        setPrompts(prompts.map((p) => (p.id === promptId ? { ...p, is_public: false } : p)));
        toast.success('Đã ẩn khỏi Gallery');
      }
      router.refresh();
    } catch (err) {
      toast.error('Lỗi', err instanceof Error ? err.message : 'Không xác định');
    } finally {
      setBusyId(null);
    }
  }

  async function bulkAction(act: 'unpublish' | 'delete') {
    const ids = Array.from(selectedIds).filter((id) => prompts.some((p) => p.id === id));
    if (ids.length === 0) return;
    if (act === 'delete') {
      const ok = window.confirm(
        `Xoá ${ids.length} prompts đã chọn? Hành động KHÔNG thể hoàn tác và sẽ ghi log cho từng prompt.`,
      );
      if (!ok) return;
    }
    setBulkBusy(true);
    try {
      const res = await fetch('/api/admin/prompts/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, action: act }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        action?: string;
        deleted?: number[];
        updated?: number[];
        failed?: Array<{ id: number; error: string }>;
        message?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(body.message || body.error || `HTTP ${res.status}`);

      if (act === 'delete') {
        const deleted = new Set(body.deleted ?? []);
        setPrompts(prompts.filter((p) => !deleted.has(p.id)));
        toast.success(`Đã xoá ${deleted.size} prompts`);
      } else {
        const updated = new Set(body.updated ?? []);
        setPrompts(
          prompts.map((p) => (updated.has(p.id) ? { ...p, is_public: false } : p)),
        );
        toast.success(`Đã ẩn ${updated.size} prompts`);
      }
      if (body.failed && body.failed.length > 0) {
        toast.warning(
          `${body.failed.length} prompts lỗi`,
          'Một vài row không xử lý được — xem devtools/audit log.',
        );
      }
      clearSelection();
      router.refresh();
    } catch (err) {
      toast.error('Lỗi bulk', err instanceof Error ? err.message : 'Không xác định');
    } finally {
      setBulkBusy(false);
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo nội dung hoặc email user..."
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border p-1 text-sm">
          {(['all', 'public', 'private'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-md px-3 py-1 transition ${
                filter === f
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {f === 'all' ? 'Tất cả' : f === 'public' ? 'Public' : 'Private'}
            </button>
          ))}
        </div>
        <span className="text-sm text-muted-foreground">
          {filtered.length} / {prompts.length}
        </span>
      </div>

      {/* Bulk action toolbar (only shows when something is selected) */}
      {visibleSelectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-sm">
          <span className="font-medium">Đã chọn {visibleSelectedCount}</span>
          <span className="text-xs text-muted-foreground">
            (trong {filtered.length} đang hiển thị)
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => bulkAction('unpublish')}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-3 py-1.5 text-xs hover:bg-secondary disabled:opacity-50"
            >
              {bulkBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <EyeOff className="h-3 w-3" />}
              Ẩn khỏi Gallery
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => bulkAction('delete')}
              className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-1.5 text-xs text-destructive hover:bg-destructive/20 disabled:opacity-50"
            >
              {bulkBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
              Xoá
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-secondary"
            >
              Bỏ chọn
            </button>
          </div>
        </div>
      ) : null}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="w-8 px-2 py-2">
                  <button
                    type="button"
                    onClick={toggleAllVisible}
                    className={cn(
                      'rounded p-1 hover:bg-secondary',
                      allVisibleSelected && 'text-primary',
                    )}
                    title={allVisibleSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả đang hiển thị'}
                    aria-label="Chọn tất cả"
                    disabled={filtered.length === 0}
                  >
                    {allVisibleSelected ? (
                      <CheckSquare className="h-3.5 w-3.5" />
                    ) : someVisibleSelected ? (
                      <CheckSquare className="h-3.5 w-3.5 text-primary/60" />
                    ) : (
                      <Square className="h-3.5 w-3.5" />
                    )}
                  </button>
                </th>
                <th className="px-3 py-2 text-left">ID</th>
                <th className="px-3 py-2 text-left">User</th>
                <th className="px-3 py-2 text-left">Prompt</th>
                <th className="px-3 py-2 text-left">Model</th>
                <th className="px-3 py-2 text-right">Views</th>
                <th className="px-3 py-2 text-left">Trạng thái</th>
                <th className="px-3 py-2 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Không tìm thấy.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const checked = selectedIds.has(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={cn(
                        'border-t border-border/40 hover:bg-secondary/30',
                        checked && 'bg-primary/5 hover:bg-primary/10',
                      )}
                    >
                      <td className="px-2 py-2">
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary"
                          checked={checked}
                          onChange={() => toggleOne(p.id)}
                          aria-label={`Chọn prompt #${p.id}`}
                        />
                      </td>
                      <td className="px-3 py-2 font-mono text-xs">#{p.id}</td>
                      <td className="px-3 py-2 font-mono text-xs">{p.email}</td>
                      <td className="px-3 py-2">
                        <div className="line-clamp-1 text-foreground">{p.original}</div>
                        <div className="line-clamp-1 text-xs text-muted-foreground">
                          <RelativeTime from={p.created_at} />
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs">{p.model}</td>
                      <td className="px-3 py-2 text-right">{p.view_count}</td>
                      <td className="px-3 py-2">
                        {p.is_public ? (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-700 dark:text-emerald-300">
                            Public
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-700 dark:text-amber-300">
                            Private
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {p.is_public ? (
                            <a
                              href={`/gallery/${p.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rounded-md border border-border p-1.5 hover:bg-secondary"
                              title="Mở gallery"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : null}
                          {p.is_public ? (
                            <button
                              disabled={busyId === p.id}
                              onClick={() => action(p.id, 'unpublish')}
                              className="rounded-md border border-border p-1.5 hover:bg-secondary disabled:opacity-50"
                              title="Ẩn khỏi gallery"
                            >
                              {busyId === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <EyeOff className="h-3 w-3" />}
                            </button>
                          ) : null}
                          <button
                            disabled={busyId === p.id}
                            onClick={() => action(p.id, 'delete')}
                            className="rounded-md border border-destructive/40 p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                            title="Xoá"
                          >
                            {busyId === p.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
