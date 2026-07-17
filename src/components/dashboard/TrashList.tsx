'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Trash2, RotateCcw } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { RelativeTime } from '@/components/ui/RelativeTime';

interface TrashItem {
  id: number;
  enhanced: string;
  original: string;
  deleted_at: string;
  created_at: string;
}

interface Props {
  items: TrashItem[];
}

export function TrashList({ items: initial }: Props) {
  const { t } = useT();
  const [items, setItems] = useState(initial);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [emptying, setEmptying] = useState(false);
  const toast = useToast();
  const router = useRouter();

  async function restore(id: number) {
    setBusyId(id);
    try {
      const r = await fetch('/api/prompts/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'restore', promptId: id }),
      });
      if (!r.ok) throw new Error();
      setItems(items.filter((x) => x.id !== id));
      toast.success('Đã khôi phục prompt');
      router.refresh();
    } catch {
      toast.error('Khôi phục thất bại');
    } finally {
      setBusyId(null);
    }
  }

  async function hardDelete(id: number) {
    if (!window.confirm('Xoá vĩnh viễn? Không thể khôi phục.')) return;
    setBusyId(id);
    try {
      const r = await fetch('/api/prompts/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_permanent', promptId: id }),
      });
      if (!r.ok) throw new Error();
      setItems(items.filter((x) => x.id !== id));
      toast.success('Đã xoá vĩnh viễn');
    } catch {
      toast.error('Xoá thất bại');
    } finally {
      setBusyId(null);
    }
  }

  async function emptyAll() {
    if (!window.confirm(`Xoá tất cả ${items.length} prompt trong thùng rác?`)) return;
    setEmptying(true);
    try {
      const r = await fetch('/api/prompts/manage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'empty_trash' }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.message);
      setItems([]);
      toast.success(`Đã xoá ${body.deleted} prompt`);
    } catch {
      toast.error('Lỗi');
    } finally {
      setEmptying(false);
    }
  }

  if (items.length === 0) {
    return (
      <Card className="p-12 text-center">
        <p className="text-4xl">🧹</p>
        <p className="mt-2 text-muted-foreground">Thùng rác trống!</p>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          variant="outline"
          onClick={emptyAll}
          disabled={emptying}
          className="border-destructive/40 text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-4 w-4" />
          Dọn sạch thùng rác ({items.length})
        </Button>
      </div>
      {items.map((item) => (
        <Card key={item.id} className="p-4 opacity-80">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                  Đã xoá
                </span>
                <RelativeTime from={item.deleted_at} />
              </div>
              <div className="mt-1.5 line-clamp-1 text-sm">{item.original}</div>
              <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                {item.enhanced}
              </div>
            </div>
            <div className="flex gap-1">
              <button
                disabled={busyId === item.id}
                onClick={() => restore(item.id)}
                className="rounded-md p-2 text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400 disabled:opacity-50"
                title="Khôi phục"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                disabled={busyId === item.id}
                onClick={() => hardDelete(item.id)}
                className="rounded-md p-2 text-destructive hover:bg-destructive/10 disabled:opacity-50"
                title="Xoá vĩnh viễn"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
