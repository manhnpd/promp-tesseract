import dynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import {
  listAuditPaginated,
  listAuditActionTypes,
  type AuditFilters,
} from '@/lib/audit';

// Audit log table has 323 lines of filter/pagination logic + clipboard
// copy + toast. Lazy-load so it stays out of the initial admin chunk —
// the shell + sidebar render immediately while the table fetches.
const AuditClient = dynamic(
  () => import('@/components/admin/AuditClient').then((m) => m.AuditClient),
  {
    loading: () => (
      <div className="space-y-3">
        <div className="h-12 animate-pulse rounded-lg bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Admin · Audit Log · PrompTesseract` };
}


interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const PAGE_SIZE = 50;

type DateRange = 'all' | '1d' | '7d' | '30d' | '90d';
const VALID_RANGES = new Set<DateRange>(['all', '1d', '7d', '30d', '90d']);

/**
 * Compute the rolling-window lower bound for the "range" filter.
 * Returns undefined when range = "all" (no lower bound).
 */
function rangeToSince(range: DateRange): string | undefined {
  if (range === 'all') return undefined;
  const days = Number(range.replace('d', ''));
  if (!Number.isFinite(days)) return undefined;
  const d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function asString(v: string | string[] | undefined): string {
  if (Array.isArray(v)) return v[0] ?? '';
  return v ?? '';
}

export default async function AdminAuditPage({ searchParams }: PageProps) {
  return (
    <AdminGuard>
      <AuditInner searchParams={searchParams} />
    </AdminGuard>
  );
}

async function AuditInner({ searchParams }: PageProps) {
  const user = await dataGetUser();
  if (!user) return null;

  const sp = await searchParams;
  const q = asString(sp.q).trim();
  const action = asString(sp.action).trim();
  const actor = asString(sp.actor).trim();
  const rangeRaw = asString(sp.range) || 'all';
  const range: DateRange = VALID_RANGES.has(rangeRaw as DateRange)
    ? (rangeRaw as DateRange)
    : 'all';
  const page = Math.max(1, Number(asString(sp.page)) || 1);

  const since = rangeToSince(range);
  const filters: AuditFilters = {
    search: q || undefined,
    action: action || undefined,
    actorEmail: actor || undefined,
    since,
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
  };

  const [{ entries, total }, actionTypes] = await Promise.all([
    listAuditPaginated(filters),
    listAuditActionTypes(),
  ]);

  return (
    <AdminShell
      me={{ id: user.id, email: user.email, name: user.name }}
      active="audit"
    >
      <header className="mb-4">
        <h2 className="text-xl font-bold">Audit log</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Các hành động admin và thao tác quan trọng — filter, search, page và
          copy từng entry. Mỗi entry được index bởi{' '}
          <code className="rounded bg-secondary px-1 py-0.5">idx_audit_target</code>{' '}
          và{' '}
          <code className="rounded bg-secondary px-1 py-0.5">idx_audit_actor</code>.
        </p>
      </header>
      <AuditClient entries={entries} total={total} actionTypes={actionTypes} />
    </AdminShell>
  );
}
