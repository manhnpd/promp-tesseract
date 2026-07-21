'use client';

/**
 * Admin invoices list. Filterable by status + date range + free-text
 * query, paginated via `?page=` / `?limit=`. Download-PDF button hits
 * the per-invoice route Agent 3 owns at `/api/billing/invoice/{n}`.
 */

import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useT } from '@/lib/i18n';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface AdminInvoiceRow {
  invoiceNumber: string;
  userId: number;
  userEmail: string;
  userName: string | null;
  plan: string;
  amountVnd: number;
  vatVnd: number;
  status: string;
  issuedAt: string;
}

interface Props {
  invoices: AdminInvoiceRow[];
  total: number;
  page: number;
  limit: number;
  status: string;
  q: string;
  start: string;
  end: string;
}

const STATUS_OPTIONS: Array<{ key: string; label: string }> = [
  { key: '', label: 'Tất cả' },
  { key: 'issued', label: 'Đã phát hành' },
  { key: 'paid', label: 'Đã thanh toán' },
  { key: 'refunded', label: 'Đã hoàn tiền' },
  { key: 'void', label: 'Đã huỷ' },
];

const vndFormatter = new Intl.NumberFormat('vi-VN');

function formatVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

function formatDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return iso;
  const [, y, mo, d, hh, mm] = m;
  const date = `${d}/${mo}/${y}`;
  if (!hh) return date;
  return `${date} ${hh}:${mm}`;
}

const STATUS_BADGE: Record<string, string> = {
  draft: 'bg-secondary text-muted-foreground',
  issued: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  paid: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  refunded: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  void: 'bg-red-500/15 text-red-700 dark:text-red-300',
};

const PLAN_BADGE: Record<string, string> = {
  free: 'bg-secondary text-muted-foreground',
  pro: 'bg-primary/10 text-primary',
  team: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
};

export function InvoicesClient(props: Props) {
  const { t } = useT();
  const router = useRouter();
  const searchParams = useSearchParams();

  const totalPages = Math.max(1, Math.ceil(props.total / props.limit));

  const setParam = useMemo(
    () => (key: string, value: string | null) => {
      const sp = new URLSearchParams(searchParams?.toString() ?? '');
      if (!value) {
        sp.delete(key);
      } else {
        sp.set(key, value);
      }
      // Reset page when filters change — otherwise users get stranded on
      // an out-of-range page after narrowing results.
      if (key !== 'page') sp.delete('page');
      router.push(`/admin/billing/invoices?${sp.toString()}`);
    },
    [router, searchParams],
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('admin.billing.invoices.title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {props.total} hoá đơn · trang {props.page} / {totalPages}
          </p>
        </div>
      </header>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card/60 p-3">
        <div className="flex items-center gap-2">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            type="search"
            defaultValue={props.q}
            placeholder={t('admin.billing.invoices.search')}
            className="w-72 rounded border border-border bg-background px-2 py-1 text-sm outline-none focus:border-primary"
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setParam('q', (e.currentTarget.value || '').trim());
              }
            }}
            onBlur={(e) => setParam('q', (e.currentTarget.value || '').trim())}
          />
        </div>

        <select
          aria-label="Status"
          defaultValue={props.status}
          onChange={(e) => setParam('status', e.currentTarget.value || '')}
          className="rounded border border-border bg-background px-2 py-1 text-sm"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.key} value={opt.key}>
              {opt.label}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          Từ:
          <input
            type="date"
            defaultValue={props.start}
            onChange={(e) => setParam('start', e.currentTarget.value || '')}
            className="rounded border border-border bg-background px-2 py-1 text-sm"
          />
        </label>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          Đến:
          <input
            type="date"
            defaultValue={props.end}
            onChange={(e) => setParam('end', e.currentTarget.value || '')}
            className="rounded border border-border bg-background px-2 py-1 text-sm"
          />
        </label>

        {props.q || props.status || props.start || props.end ? (
          <button
            type="button"
            onClick={() => {
              router.push(`/admin/billing/invoices`);
            }}
            className="ml-auto inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
          >
            <X className="h-3 w-3" />
            Xoá lọc
          </button>
        ) : null}
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="min-w-full text-sm">
          <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2 text-left">Invoice #</th>
              <th className="px-3 py-2 text-left">User</th>
              <th className="px-3 py-2 text-left">Plan</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2 text-right">VAT</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2 text-left">Status</th>
              <th className="px-3 py-2 text-left">Issued At</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {props.invoices.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-3 py-12 text-center text-muted-foreground">
                  {t('admin.billing.invoices.empty')}
                </td>
              </tr>
            ) : (
              props.invoices.map((inv) => {
                const plan = (inv.plan as keyof typeof PLAN_BADGE) in PLAN_BADGE ? inv.plan : 'pro';
                const status = (inv.status as keyof typeof STATUS_BADGE) in STATUS_BADGE ? inv.status : 'issued';
                const total = inv.amountVnd + inv.vatVnd;
                return (
                  <tr key={inv.invoiceNumber} className="border-b border-border/50 last:border-0 hover:bg-secondary/30">
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{inv.invoiceNumber}</td>
                    <td className="px-3 py-2">
                      <div className="font-medium">{inv.userName || '—'}</div>
                      <div className="text-xs text-muted-foreground">{inv.userEmail}</div>
                    </td>
                    <td className="px-3 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase', PLAN_BADGE[plan])}>
                        {inv.plan}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{formatVnd(inv.amountVnd)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-muted-foreground">{formatVnd(inv.vatVnd)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums">{formatVnd(total)}</td>
                    <td className="px-3 py-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase', STATUS_BADGE[status])}>
                        {status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatDate(inv.issuedAt)}</td>
                    <td className="px-3 py-2 text-right">
                      <a
                        href={`/api/billing/invoice/${encodeURIComponent(inv.invoiceNumber)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:bg-secondary"
                      >
                        <Download className="h-3 w-3" />
                        PDF
                      </a>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <button
            type="button"
            disabled={props.page <= 1}
            onClick={() => setParam('page', String(props.page - 1))}
            className={cn(
              'inline-flex items-center gap-1 rounded border border-border px-2 py-1',
              props.page <= 1 ? 'pointer-events-none opacity-50' : 'hover:bg-secondary',
            )}
          >
            <ChevronLeft className="h-3 w-3" />
            Trước
          </button>
          <span>
            {props.page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={props.page >= totalPages}
            onClick={() => setParam('page', String(props.page + 1))}
            className={cn(
              'inline-flex items-center gap-1 rounded border border-border px-2 py-1',
              props.page >= totalPages ? 'pointer-events-none opacity-50' : 'hover:bg-secondary',
            )}
          >
            Sau
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
