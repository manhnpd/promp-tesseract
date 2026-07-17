'use client';

import { useState, useMemo } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import {
  Trash2,
  Globe,
  Eye,
  EyeOff,
  Copy,
  Tag,
  FolderPlus,
  Loader2,
  Search,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Share2,
} from 'lucide-react';
import Link from 'next/link';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { useToast } from '@/components/ui/Toast';
import { openCommandPalette } from '@/components/ui/CommandPalette';

interface Prompt {
  id: number;
  slug: string;
  original: string;
  enhanced: string;
  isPublic: boolean;
  viewCount: number;
  createdAt: string;
  tags?: string[];
  folder?: string | null;
}

interface Props {
  prompts: Prompt[];
}

type Sort = 'newest' | 'oldest' | 'most_viewed';

/**
 * Export filtered prompts as JSON or CSV. Triggers a client-side
 * download — no server roundtrip needed. Default file name uses
 * today's date for easy archiving.
 */
function exportPrompts(prompts: Prompt[], sort: Sort): void {
  if (typeof window === 'undefined' || prompts.length === 0) return;
  const ts = new Date().toISOString().slice(0, 10);
  // Offer JSON or CSV via a tiny confirm. Default JSON, Escape = CSV.
  const fmt = window.confirm('OK = xuất JSON, Cancel = xuất CSV')
    ? 'json'
    : 'csv';
  let blob: Blob;
  let filename: string;
  if (fmt === 'json') {
    blob = new Blob([JSON.stringify(prompts, null, 2)], { type: 'application/json' });
    filename = `prompts-${ts}.json`;
  } else {
    const header = [
      'id', 'slug', 'framework', 'language', 'isPublic',
      'viewCount', 'createdAt', 'original', 'enhanced', 'tags',
    ];
    const escape = (v: unknown) => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = prompts.map((p) => [
      p.id, p.slug, '', '', p.isPublic, p.viewCount, p.createdAt,
      p.original, p.enhanced, (p.tags ?? []).join(';'),
    ].map(escape).join(','));
    blob = new Blob([[header.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    filename = `prompts-${ts}.csv`;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Revoke after the click is handled by the browser.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DashboardList({ prompts: initial }: Props) {
  const { t } = useT();
  const [prompts, setPrompts] = useState(initial);
  const [busyId, setBusyId] = useState<number | string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'public' | 'private'>('all');
  const [sort, setSort] = useState<Sort>('newest');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const toast = useToast();
  const router = useRouter();

  // Keyboard shortcut: Cmd/Ctrl+K opens Command Palette (now global; Cmd+K
  // binding was hoisted into CommandPalette mounted in app/layout.tsx so
  // the shortcut works on every route, not just /dashboard). This dashboard
  // also keeps a single Cmd/Ctrl+K fallback in case the palette is not
  // mounted (e.g. older build). Falls back to focusing the search box.
  function onShortcutKey(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      const target = e.target as HTMLElement | null;
      // If a real input has focus, let the palette own the binding.
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA') return;
      e.preventDefault();
      openCommandPalette();
    }
  }
  if (typeof window !== 'undefined') {
    // Mount-time, run once
    const k = '_po_dashboard_k';
    // @ts-expect-error attach for idempotency
    if (!window[k]) {
      window.addEventListener('keydown', onShortcutKey);
      // @ts-expect-error attach for idempotency
      window[k] = true;
    }
  }

  const filtered = useMemo(() => {
    let r = prompts;
    if (filter === 'public') r = r.filter((p) => p.isPublic);
    if (filter === 'private') r = r.filter((p) => !p.isPublic);
    if (search) {
      const s = search.toLowerCase();
      r = r.filter(
        (p) =>
          p.original.toLowerCase().includes(s) ||
          p.enhanced.toLowerCase().includes(s) ||
          (p.tags ?? []).some((t) => t.toLowerCase().includes(s)),
      );
    }
    r = [...r].sort((a, b) => {
      if (sort === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sort === 'most_viewed') return b.viewCount - a.viewCount;
      return b.createdAt.localeCompare(a.createdAt);
    });
    return r;
  }, [prompts, search, filter, sort]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageItems = filtered.slice((page - 1) * pageSize, page * pageSize);

  async function patch(id: number | string, action: string) {
    setBusyId(id);
    try {
      const r = await fetch(`/api/prompts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promptId: id, action }),
      });
      if (!r.ok) {
        const b = await r.json().catch(() => ({}));
        toast.error('Lỗi', b.message ?? 'Không xác định');
        return;
      }
      const body = await r.json();
      if (action === 'delete') {
        setPrompts(prompts.filter((p) => p.id !== id));
        toast.success('Đã xoá vào thùng rác');
      } else {
        setPrompts(prompts.map((p) => (p.id === id ? { ...p, isPublic: body.isPublic } : p)));
        toast.success(action === 'publish' ? 'Đã đăng công khai' : 'Đã ẩn khỏi Gallery');
      }
    } finally {
      setBusyId(null);
    }
  }

  /**
   * S2: Share a prompt as a public link. If the prompt isn't public yet,
   * publish it first via the existing PATCH endpoint, then copy the
   * `/gallery/<id>` URL to the clipboard and confirm with a toast.
   *
   * Reuses the row's own `patch('publish')` flow so the toggle button
   * (Globe/EyeOff) and the Share button stay in sync via local state.
   */
  async function sharePrompt(p: Prompt) {
    setBusyId(p.id);
    try {
      if (!p.isPublic) {
        const r = await fetch(`/api/prompts/${p.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ promptId: p.id, action: 'publish' }),
        });
        if (!r.ok) {
          const b = await r.json().catch(() => ({}));
          toast.error('Lỗi', b.message ?? 'Không xác định');
          return;
        }
        const body = await r.json();
        setPrompts(
          prompts.map((row) =>
            row.id === p.id ? { ...row, isPublic: body.isPublic ?? true } : row,
          ),
        );
      }
      const url = `${window.location.origin}/gallery/${p.id}`;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // Fallback: prompt the user to copy manually if Clipboard API
        // is unavailable (e.g. insecure context).
        window.prompt('Sao chép link chia sẻ:', url);
      }
      toast.success('Đã sao chép link chia sẻ');
    } finally {
      setBusyId(null);
    }
  }

  async function duplicate(id: number | string) {
    setBusyId(id);
    try {
      const r = await fetch('/api/prompts/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'duplicate', promptId: id }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      toast.success('Đã nhân bản prompt', `Slug: ${body.slug}`);
      router.refresh();
    } catch (err) {
      toast.error('Lỗi', err instanceof Error ? err.message : '');
    } finally {
      setBusyId(null);
    }
  }

  if (prompts.length === 0) {
    return (
      <Card className="mt-8 p-12 text-center">
        <p className="text-4xl">📝</p>
        <p className="mt-2 text-muted-foreground">Bạn chưa lưu prompt nào.</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Hãy vào trang chủ, tối ưu 1 prompt, rồi bấm "Lưu".
        </p>
      </Card>
    );
  }

  return (
    <div className="mt-8 space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div className="relative w-full sm:min-w-[200px] sm:flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            id="dashboard-search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo nội dung hoặc tag… (⌘K)"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <select
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value as typeof filter);
            setPage(1);
          }}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm sm:w-auto"
        >
          <option value="all">Tất cả</option>
          <option value="public">Public</option>
          <option value="private">Private</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as Sort)}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm sm:w-auto"
        >
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="most_viewed">Xem nhiều</option>
        </select>
        <button
          type="button"
          onClick={() => exportPrompts(filtered, sort)}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm hover:bg-secondary sm:w-auto"
          title="Xuất JSON / CSV"
        >
          <Download className="h-4 w-4" />
          <span className="hidden sm:inline">Xuất</span>
        </button>
        <Link
          href="/dashboard/trash"
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-3 text-sm hover:bg-secondary sm:w-auto"
        >
          <Trash2 className="h-4 w-4" />
          <span className="hidden sm:inline">Thùng rác</span>
        </Link>
      </div>

      <p className="text-xs text-muted-foreground">
        Tìm thấy <strong>{filtered.length}</strong> prompt
        {search ? ` cho "${search}"` : ''}.
      </p>

      <div className="space-y-2">
        {pageItems.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            Không có prompt khớp.
          </Card>
        ) : (
          pageItems.map((p) => (
            <Card key={p.id} className="p-3 transition hover:border-primary/40">
              <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-start sm:gap-3">
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <RelativeTime from={p.createdAt} />
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Eye className="h-3 w-3" /> {p.viewCount}
                    </span>
                    {p.folder ? (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                          <FolderPlus className="h-3 w-3" />
                          {p.folder}
                        </span>
                      </>
                    ) : null}
                    {p.isPublic ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Public
                      </span>
                    ) : null}
                  </div>
                  <div className="line-clamp-2 text-sm">{p.enhanced}</div>
                  {p.tags && p.tags.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {p.tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs"
                        >
                          <Tag className="h-3 w-3" />
                          {t}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex w-full shrink-0 items-center justify-end gap-1 self-end sm:w-auto sm:self-start">
                  <button
                    onClick={() => duplicate(p.id)}
                    disabled={busyId === p.id}
                    className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-50"
                    title="Duplicate"
                  >
                    {busyId === p.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    disabled={busyId === p.id}
                    onClick={() => sharePrompt(p)}
                    className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-50"
                    title={p.isPublic ? 'Sao chép link chia sẻ' : 'Đăng công khai + sao chép link'}
                    aria-label={p.isPublic ? 'Sao chép link chia sẻ' : 'Đăng công khai và sao chép link'}
                    data-testid={`share-${p.id}`}
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  {p.isPublic ? (
                    <button
                      disabled={busyId === p.id}
                      onClick={() => patch(p.id, 'unpublish')}
                      className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-50"
                      title="Ẩn khỏi gallery"
                    >
                      <EyeOff className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      disabled={busyId === p.id}
                      onClick={() => patch(p.id, 'publish')}
                      className="rounded-md p-1.5 hover:bg-secondary disabled:opacity-50"
                      title="Đăng công khai"
                    >
                      <Globe className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    disabled={busyId === p.id}
                    onClick={() => patch(p.id, 'delete')}
                    className="rounded-md p-1.5 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                    title="Xoá (vào thùng rác)"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between border-t border-border/40 pt-3">
          <p className="text-xs text-muted-foreground">
            Trang {page}/{totalPages}
          </p>
          <div className="flex gap-1">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm hover:bg-secondary disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" /> Trước
            </button>
            <button
              onClick={() => setPage(Math.min(totalPages, page + 1))}
              disabled={page === totalPages}
              className="inline-flex h-9 items-center gap-1 rounded-md border border-border px-3 text-sm hover:bg-secondary disabled:opacity-50"
            >
              Sau <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
