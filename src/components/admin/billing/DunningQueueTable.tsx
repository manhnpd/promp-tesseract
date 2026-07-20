'use client';

import { useState } from 'react';
import { Mail, RefreshCcw } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import type { DunningRow } from '@/lib/admin-billing-metrics';

interface Props {
  rows: DunningRow[];
}

function formatRelative(iso: string | null): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return iso;
  const ago = Date.now() - t;
  const min = Math.round(ago / 60_000);
  if (min < 1) return 'vừa xong';
  if (min < 60) return `${min} phút trước`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.round(h / 24);
  return `${d} ngày trước`;
}

export function DunningQueueTable({ rows }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState<number | null>(null);
  const [localRows, setLocalRows] = useState(rows);

  async function sendReminder(userId: number, email: string) {
    setBusy(userId);
    try {
      const res = await fetch('/api/admin/billing/dunning-remind', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const body = (await res.json()) as { success?: boolean; sentTo?: string; message?: string };
      if (!res.ok) {
        toast.error('Lỗi', body.message ?? `HTTP ${res.status}`);
        return;
      }
      toast.success('Đã gửi nhắc nhở', `Đã gửi tới ${body.sentTo ?? email}`);
      // Optimistically clear the row from the local queue (the user's
      // failure_count doesn't change, but the reminder sent timestamp is
      // captured in the audit log).
      setLocalRows((prev) => prev.filter((r) => r.userId !== userId));
    } catch (err) {
      toast.error('Lỗi kết nối', err instanceof Error ? err.message : 'unknown');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">
          Dunning queue
        </p>
        <p className="text-xs text-muted-foreground">{localRows.length} user</p>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">Email</th>
              <th className="px-3 py-2 text-right">Failures</th>
              <th className="px-3 py-2 text-left">Last failed</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {localRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-3 py-8 text-center text-xs text-muted-foreground">
                  Không có user nào trong dunning queue.
                </td>
              </tr>
            ) : (
              localRows.map((r) => (
                <tr key={r.userId} className="border-b border-border/40 last:border-0">
                  <td className="px-3 py-2 font-mono text-xs">{r.email}</td>
                  <td className="px-3 py-2 text-right">
                    <span
                      className={
                        r.failureCount >= 3
                          ? 'inline-flex items-center rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300'
                          : 'inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300'
                      }
                    >
                      {r.failureCount}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {formatRelative(r.lastFailedAt)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      disabled={busy === r.userId}
                      onClick={() => sendReminder(r.userId, r.email)}
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:bg-secondary disabled:opacity-50"
                    >
                      {busy === r.userId ? (
                        <RefreshCcw className="h-3 w-3 animate-spin" />
                      ) : (
                        <Mail className="h-3 w-3" />
                      )}
                      Gửi nhắc nhở
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
