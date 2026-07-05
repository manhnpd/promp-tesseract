'use client';

import {
  Users as UsersIcon,
  FileText,
  Eye,
  Star,
  TrendingUp,
} from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { RelativeTime } from '@/components/ui/RelativeTime';
import type { AdminStats } from '@/lib/admin-queries';
import Link from 'next/link';

interface Props {
  stats: AdminStats;
}

const MODEL_LABELS: Record<string, string> = {
  'claude-haiku': 'Claude Haiku 4.5',
  'gpt-4o-mini': 'GPT-4o mini',
  'gemini-flash': 'Gemini 3.5 Flash',
  'gemini-3.5-flash': 'Gemini 3.5 Flash',
};

export function OverviewClient({ stats }: Props) {
  const { totals, byModel, byFramework, byLanguage, recentSignups, topPrompts, recentPrompts } =
    stats;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Stat cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={UsersIcon} label="Người dùng" value={totals.users} />
        <StatCard icon={FileText} label="Prompts" value={totals.prompts} sub={`${totals.publicPrompts} công khai`} />
        <StatCard icon={Eye} label="Lượt xem" value={totals.totalViews} />
        <StatCard icon={Star} label="Quality TB" value={`${totals.avgQuality}/100`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* By model */}
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">Phân bố model</h3>
          {byModel.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có dữ liệu.</p>
          ) : (
            <div className="space-y-2">
              {byModel.map((m) => (
                <RowBar
                  key={m.model}
                  label={MODEL_LABELS[m.model] ?? m.model}
                  count={m.count}
                  total={totals.prompts}
                />
              ))}
            </div>
          )}
        </Card>

        {/* By framework */}
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">Phân bố framework</h3>
          {byFramework.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có dữ liệu.</p>
          ) : (
            <div className="space-y-2">
              {byFramework.map((f) => (
                <RowBar
                  key={f.framework}
                  label={(f.framework ?? 'auto').toUpperCase()}
                  count={f.count}
                  total={totals.prompts}
                />
              ))}
            </div>
          )}
        </Card>

        {/* By language */}
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold">Phân bố ngôn ngữ</h3>
          {byLanguage.length === 0 ? (
            <p className="text-xs text-muted-foreground">Chưa có dữ liệu.</p>
          ) : (
            <div className="space-y-2">
              {byLanguage.map((l) => (
                <RowBar
                  key={l.language}
                  label={(l.language ?? '?').toUpperCase()}
                  count={l.count}
                  total={totals.prompts}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent signups */}
      <section>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <UsersIcon className="h-4 w-4" /> Người dùng mới nhất
        </h3>
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-secondary/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 text-left">Email</th>
                  <th className="px-4 py-2 text-left">Tên</th>
                  <th className="px-4 py-2 text-right">Prompts</th>
                  <th className="px-4 py-2 text-right">Đăng ký</th>
                </tr>
              </thead>
              <tbody>
                {recentSignups.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-xs text-muted-foreground">
                      Chưa có người dùng.
                    </td>
                  </tr>
                ) : (
                  recentSignups.map((u) => (
                    <tr key={u.id} className="border-t border-border/40">
                      <td className="px-4 py-2 font-mono text-xs">{u.email}</td>
                      <td className="px-4 py-2">{u.name ?? '—'}</td>
                      <td className="px-4 py-2 text-right">{u.prompt_count}</td>
                      <td className="px-4 py-2 text-right text-xs text-muted-foreground">
                        <RelativeTime from={u.created_at} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      {/* Top + recent prompts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <TrendingUp className="h-4 w-4 text-emerald-500" /> Top prompts (lượt xem)
          </h3>
          <ul className="space-y-3">
            {topPrompts.length === 0 ? (
              <li className="text-xs text-muted-foreground">Chưa có.</li>
            ) : (
              topPrompts.map((p) => (
                <li key={p.id} className="border-t border-border/40 pt-3 first:border-0 first:pt-0">
                  <Link
                    href={`/gallery/${p.id}`}
                    target="_blank"
                    className="block text-xs hover:underline"
                  >
                    {p.original}
                  </Link>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{p.email}</span>
                    <span>👁 {p.view_count}</span>
                  </div>
                </li>
              ))
            )}
          </ul>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <FileText className="h-4 w-4" /> Prompts mới nhất
          </h3>
          <ul className="space-y-3">
            {recentPrompts.length === 0 ? (
              <li className="text-xs text-muted-foreground">Chưa có.</li>
            ) : (
              recentPrompts.map((p) => (
                <li key={p.id} className="border-t border-border/40 pt-3 first:border-0 first:pt-0">
                  <div className="line-clamp-2 text-xs">{p.original}</div>
                  <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {p.email} ·{' '}
                      {p.is_public ? (
                        <span className="rounded bg-emerald-500/15 px-1 text-emerald-700 dark:text-emerald-300">
                          public
                        </span>
                      ) : (
                        <span className="rounded bg-amber-500/15 px-1 text-amber-700 dark:text-amber-300">
                          private
                        </span>
                      )}
                    </span>
                    <span><RelativeTime from={p.created_at} /></span>
                  </div>
                </li>
              ))
            )}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number | string;
  sub?: string;
}) {
  return (
    <Card className="p-5">
      <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-muted-foreground">
        {label}
        {sub ? <span className="ml-1 text-muted-foreground">· {sub}</span> : null}
      </div>
    </Card>
  );
}

function RowBar({
  label,
  count,
  total,
}: {
  label: string;
  count: number;
  total: number;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span>{label}</span>
        <span className="text-muted-foreground">
          {count} ({pct}%)
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-secondary">
        <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
