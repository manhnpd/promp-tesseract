'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Plus, Loader2 } from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

export function CreateTeamForm() {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    try {
      const res = await fetch('/api/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim() }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      toast.success('Đã tạo team', name);
      setName('');
      setOpen(false);
      router.push(`/teams/${body.id}`);
      router.refresh();
    } catch (err) {
      toast.error('Tạo team thất bại', err instanceof Error ? err.message : 'Lỗi không xác định');
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/40 bg-primary/5 px-4 text-sm font-medium text-primary transition hover:bg-primary/10 sm:w-auto sm:px-6"
      >
        <Plus className="h-4 w-4" />
        Tạo team mới
      </button>
    );
  }

  return (
    <Card className="p-5">
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1">
          <span className="text-xs font-medium text-muted-foreground">Tên team</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Marketing Team, AI Squad..."
            maxLength={80}
            required
            autoFocus
            className="mt-1 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setName('');
            }}
            className="inline-flex h-11 items-center rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary"
          >
            Huỷ
          </button>
          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Tạo
          </button>
        </div>
      </form>
    </Card>
  );
}