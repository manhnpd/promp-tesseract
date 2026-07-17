'use client';

import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { Users, MessageSquare, TrendingUp, Download } from 'lucide-react';
import { cn } from '@/lib/utils';
import type {
  BetaSignupRow,
  FeedbackRow,
} from '@/lib/admin-queries';

interface Props {
  initialTab: string;
  signups: BetaSignupRow[];
  feedback: FeedbackRow[];
  stats: {
    total: number;
    withUser: number;
    todayCount: number;
    bySource: Array<{ source: string; count: number }>;
    byUseCase: Array<{ use_case: string; count: number }>;
  };
}

type Tab = 'signups' | 'feedback';

const CATEGORY_STYLES: Record<string, string> = {
  bug: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  idea: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  praise: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  general: 'bg-secondary text-secondary-foreground',
};

export function BetaAdminClient({ initialTab, signups, feedback, stats }: Props) {
  const { t } = useT();
  const [tab, setTab] = useState<Tab>(initialTab === 'feedback' ? 'feedback' : 'signups');

  function exportCsv(rows: BetaSignupRow[] | FeedbackRow[]) {
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const escape = (v: unknown) => {
      const s = v == null ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => escape((r as unknown as Record<string, unknown>)[h])).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Tổng beta signups</p>
          <p className="mt-1 text-2xl font-bold">{stats.total}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats.withUser} đã đăng ký tài khoản ({stats.total > 0 ? Math.round((stats.withUser / stats.total) * 100) : 0}%)
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Hôm nay</p>
          <p className="mt-1 text-2xl font-bold text-primary">{stats.todayCount}</p>
          <p className="mt-1 text-xs text-muted-foreground">beta signup mới</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Feedback mới</p>
          <p className="mt-1 text-2xl font-bold">{feedback.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {feedback.filter((f) => f.category === 'bug').length} bug ·{' '}
            {feedback.filter((f) => f.category === 'idea').length} idea
          </p>
        </Card>
      </div>

      {/* Source + use-case breakdown */}
      {(stats.bySource.length > 0 || stats.byUseCase.length > 0) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {stats.bySource.length > 0 && (
            <Card className="p-4">
              <p className="mb-2 text-xs text-muted-foreground">Nguồn</p>
              <ul className="space-y-1 text-sm">
                {stats.bySource.slice(0, 6).map((s) => (
                  <li key={s.source} className="flex justify-between">
                    <span>{s.source}</span>
                    <span className="text-muted-foreground">{s.count}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {stats.byUseCase.length > 0 && (
            <Card className="p-4">
              <p className="mb-2 text-xs text-muted-foreground">Use case</p>
              <ul className="space-y-1 text-sm">
                {stats.byUseCase.slice(0, 6).map((u) => (
                  <li key={u.use_case} className="flex justify-between">
                    <span>{u.use_case}</span>
                    <span className="text-muted-foreground">{u.count}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      )}

      {/* Tabs + export */}
      <div className="flex items-center justify-between gap-2 border-b border-border/40">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('signups')}
            className={cn(
              'border-b-2 px-3 py-2 text-sm',
              tab === 'signups'
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground',
            )}
          >
            <Users className="mr-1 inline h-3 w-3" />
            Signups ({signups.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('feedback')}
            className={cn(
              'border-b-2 px-3 py-2 text-sm',
              tab === 'feedback'
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground',
            )}
          >
            <MessageSquare className="mr-1 inline h-3 w-3" />
            Feedback ({feedback.length})
          </button>
        </div>
        <button
          type="button"
          onClick={() => exportCsv(tab === 'signups' ? signups : feedback)}
          className="inline-flex h-9 items-center gap-1 rounded-md border border-border bg-card px-3 text-sm hover:bg-secondary"
        >
          <Download className="h-3 w-3" />
          CSV
        </button>
      </div>

      {/* Tab content */}
      {tab === 'signups' ? (
        <Card className="p-0">
          {signups.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">Chưa có beta signup nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-secondary/40 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">Email</th>
                    <th className="px-3 py-2">Tên</th>
                    <th className="px-3 py-2">Use case</th>
                    <th className="px-3 py-2">Nguồn</th>
                    <th className="px-3 py-2">User?</th>
                    <th className="px-3 py-2">Ngày</th>
                  </tr>
                </thead>
                <tbody>
                  {signups.map((s) => (
                    <tr key={s.id} className="border-t border-border/40">
                      <td className="px-3 py-2 font-mono text-xs">{s.email}</td>
                      <td className="px-3 py-2">{s.name ?? '—'}</td>
                      <td className="px-3 py-2 text-xs">{s.use_case ?? '—'}</td>
                      <td className="px-3 py-2 text-xs">{s.source ?? '—'}</td>
                      <td className="px-3 py-2 text-xs">
                        {s.user_id ? (
                          <span className="rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-700 dark:bg-green-900/30 dark:text-green-300">
                            #{s.user_id}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        <RelativeTime from={s.created_at} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : (
        <Card className="p-0">
          {feedback.length === 0 ? (
            <p className="p-6 text-center text-muted-foreground">Chưa có feedback nào.</p>
          ) : (
            <div className="divide-y divide-border/40">
              {feedback.map((f) => (
                <div key={f.id} className="p-4">
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-xs',
                        CATEGORY_STYLES[f.category] ?? CATEGORY_STYLES.general,
                      )}
                    >
                      {f.category}
                    </span>
                    {f.user_id ? (
                      <span className="text-muted-foreground">user #{f.user_id}</span>
                    ) : (
                      <span className="text-muted-foreground">anon</span>
                    )}
                    {f.page ? (
                      <code className="rounded bg-secondary px-1 py-0.5 text-xs">
                        {f.page}
                      </code>
                    ) : null}
                    <span className="ml-auto text-muted-foreground">
                      <RelativeTime from={f.created_at} />
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-sm">{f.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
