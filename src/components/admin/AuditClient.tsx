'use client';

import { useEffect, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  ChevronDown,
  ChevronRight,
  Copy,
} from 'lucide-react';
import type { AuditEntry } from '@/lib/repos/audit';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface Props {
  /** Pre-filtered page of entries from the server. */
  entries: AuditEntry[];
  /** Total matching the server-side filter (for pagination math). */
  total: number;
  /** All distinct action names observed in the log. */
  actionTypes: Array<{ action: string; count: number }>;
}

type DateRange = 'all' | '1d' | '7d' | '30d' | '90d';

const PAGE_SIZE = 50;

/**
 * Client-side wrapper for /admin/audit.
 *
 * Filter state lives in URL search params (so links are shareable and the
 * server can re-render for the right window). The form holds local fast
 * state; updates are debounced (~350ms) before the URL is rewritten and
 * the server component re-runs. Entries themselves are rendered server-side
 * and passed in as a prop — this avoids re-fetching via a separate API
 * route and keeps RSC's streaming behaviour.
 *
 *   /admin/audit?q=oauth&action=admin_role_change&actor=&range=7d
 *
 *   q       — substring search across action/actor_email/target_id/ip/metadata
 *   action  — exact match (dropdown values come from `actionTypes` prop)
 *   actor   — substring on actor_email
 *   range   — all | 1d | 7d | 30d | 90d (rolling window from now)
 *   page    — 1-based page index, increments when user clicks "Xem thêm"
 */
export function AuditClient({ entries, total, actionTypes }: Props) {
  const { t } = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  // — URL-driven filter values (authoritative)
  const urlQ = searchParams.get('q') ?? '';
  const urlAction = searchParams.get('action') ?? '';
  const urlActor = searchParams.get('actor') ?? '';
  const urlRange = (searchParams.get('range') ?? 'all') as DateRange;
  const urlPage = Number(searchParams.get('page') ?? '1');

  // — Local fast state (decoupled from URL so typing is responsive)
  const [q, setQ] = useState(urlQ);
  const [actor, setActor] = useState(urlActor);
  const [action, setAction] = useState(urlAction);
  const [range, setRange] = useState<DateRange>(urlRange);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());

  // Re-sync local state if the URL changes (e.g. browser back / forward).
  useEffect(() => {
    setQ(urlQ);
    setActor(urlActor);
    setAction(urlAction);
    setRange(urlRange);
  }, [urlQ, urlActor, urlAction, urlRange]);

  // Debounce filter changes back into the URL. Reset pagination on filter change.
  const updateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function schedulePush(pending: Partial<{ q: string; action: string; actor: string; range: DateRange }>) {
    if (updateTimer.current) clearTimeout(updateTimer.current);
    updateTimer.current = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(pending)) {
        if (v) params.set(k, String(v));
        else params.delete(k);
      }
      // Page resets when a filter narrows the result set.
      params.delete('page');
      router.replace(`/admin/audit?${params.toString()}`, { scroll: false });
    }, 350);
  }

  useEffect(() => {
    schedulePush({ q, actor });
  }, [q, actor]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    schedulePush({ action });
  }, [action]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    schedulePush({ range });
  }, [range]); // eslint-disable-line react-hooks/exhaustive-deps

  function toggleExpanded(id: number) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function copyRow(entry: AuditEntry) {
    const text = JSON.stringify(entry, null, 2);
    void navigator.clipboard.writeText(text).then(
      () => toast.success('Đã copy entry'),
      () => toast.error('Không copy được — kiểm tra clipboard permission'),
    );
  }

  function loadMore() {
    const params = new URLSearchParams(searchParams.toString());
    params.set('page', String((urlPage || 1) + 1));
    router.replace(`/admin/audit?${params.toString()}`, { scroll: false });
  }

  const hasFilters = Boolean(q || actor || action || range !== 'all');
  const totalShown = entries.length;
  const remaining = Math.max(0, total - totalShown);

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm trong action, actor, target_id, ip, metadata…"
            className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>
        <FilterSelect
          value={action}
          onChange={setAction}
          placeholder="Tất cả action"
          options={actionTypes.map((t) => ({ value: t.action, label: `${t.action} (${t.count})` }))}
        />
        <input
          value={actor}
          onChange={(e) => setActor(e.target.value)}
          placeholder="Actor email…"
          className="min-w-[180px] flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        />
        <div className="flex items-center gap-1 rounded-lg border border-border p-1 text-sm">
          {(['all', '1d', '7d', '30d', '90d'] as DateRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                'rounded-md px-3 py-1 transition',
                range === r
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {r === 'all' ? 'Tất cả' : `${r.replace('d', ' ngày')}`}
            </button>
          ))}
        </div>
        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setQ('');
              setActor('');
              setAction('');
              setRange('all');
              router.replace('/admin/audit', { scroll: false });
            }}
            className="rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary"
          >
            Xoá filter
          </button>
        )}
      </div>

      {/* Entry list */}
      <Card>
        <div className="divide-y divide-border/40">
          {entries.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Không có entry nào khớp filter.
            </p>
          ) : (
            entries.map((e) => {
              const expanded = expandedIds.has(e.id);
              return (
                <div key={`${e.id}-${e.created_at}`} className="px-4 py-3 text-sm hover:bg-secondary/20">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ActionChip action={e.action} />
                      <span className="font-mono text-xs text-muted-foreground">
                        {e.target_type}#{e.target_id || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-xs text-muted-foreground">
                        {e.actor_email || 'system'}
                      </span>
                      <RelativeTime from={e.created_at} />
                      <button
                        type="button"
                        onClick={() => copyRow(e)}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary"
                        aria-label="Copy entry JSON"
                        title="Copy JSON"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleExpanded(e.id)}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary"
                        aria-label={expanded ? 'Collapse metadata' : 'Expand metadata'}
                        title="Metadata"
                      >
                        {expanded ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronRight className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                  {e.ip ? (
                    <p className="mt-1 text-[10px] text-muted-foreground">ip={e.ip}</p>
                  ) : null}
                  {expanded && e.metadata ? (
                    <pre className="mt-2 overflow-x-auto rounded bg-secondary/40 p-2 text-[10px]">
                      {JSON.stringify(e.metadata, null, 2)}
                    </pre>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Pagination footer */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Hiển thị {totalShown} / {total} entries
          {hasFilters ? ' (đã filter)' : ''} · page {urlPage || 1}
        </span>
        {remaining > 0 ? (
          <button
            type="button"
            onClick={loadMore}
            className="rounded-lg border border-border px-3 py-1.5 hover:bg-secondary"
          >
            Xem thêm {Math.min(remaining, PAGE_SIZE)} →
          </button>
        ) : totalShown > PAGE_SIZE ? (
          <span className="text-muted-foreground/70">Đã đến cuối.</span>
        ) : null}
      </div>
    </div>
  );
}

function ActionChip({ action }: { action: string }) {
  const tone =
    action.startsWith('admin_') || action.includes('role_change')
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
      : action.includes('oauth')
        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
        : action.startsWith('vnpay') ||
            action.startsWith('sepay') ||
            action.startsWith('momo') ||
            action.includes('payment')
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : action.includes('amount_mismatch') || action.includes('fail')
            ? 'bg-destructive/15 text-destructive'
            : 'bg-secondary text-secondary-foreground';
  return (
    <span className={cn('inline-flex items-center rounded-full px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide', tone)}>
      {action}
    </span>
  );
}

function FilterSelect({
  value,
  onChange,
  placeholder,
  options,
}: {
  value: string;
  onChange: (_v: string) => void;
  placeholder: string;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="relative inline-flex items-center">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-lg border border-input bg-background px-3 py-2 pr-8 text-sm"
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-muted-foreground" />
    </div>
  );
}
