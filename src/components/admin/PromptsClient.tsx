'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Eye,
  Trash2,
  EyeOff,
  Loader2,
  ExternalLink,
} from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { useToast } from '@/components/ui/Toast';
import type { AdminPromptRow } from '@/lib/admin-queries';

interface Props {
  prompts: AdminPromptRow[];
}

type Filter = 'all' | 'public' | 'private';

export function PromptsClient({ prompts: initial }: Props) {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [prompts, setPrompts] = useState(initial);
  const [busyId, setBusyId] = useState<number | null>(null);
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

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
              <tr>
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
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Không tìm thấy.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="border-t border-border/40 hover:bg-secondary/30">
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
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
