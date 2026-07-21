import { Suspense } from 'react';
import nextDynamic from 'next/dynamic';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { queryAll } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/subscriptions';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// Lazy-load the client table so the filter/search/pagination state machine
// and its lucide-react imports don't ship until the admin actually opens
// the invoices route. The shell + sidebar stay interactive while the
// table chunk fetches in the background. `AdminInvoiceRow` type lives in
// the same file so it's re-exported from the lazy module via a tiny
// barrel we import eagerly below. (Alias `nextDynamic` because the page
// also declares `export const dynamic = 'force-dynamic'` for the route
// segment, which shadows a default-named import.)
const InvoicesClient = nextDynamic(
  () => import('@/components/admin/InvoicesClient').then((m) => m.InvoicesClient),
  {
    loading: () => (
      <div className="space-y-3">
        <div className="h-8 w-64 animate-pulse rounded bg-secondary/40" />
        <div className="h-72 animate-pulse rounded-lg bg-secondary/30" />
      </div>
    ),
  },
);
type AdminInvoiceRow = import('@/components/admin/InvoicesClient').AdminInvoiceRow;

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `Admin · ${serverT('admin.billing.invoices.title', locale)} · PrompTesseract`,
  };
}

interface PageProps {
  searchParams?: Promise<{
    page?: string;
    limit?: string;
    status?: string;
    q?: string;
    start?: string;
    end?: string;
  }>;
}

const PAGE_SIZE_DEFAULT = 20;
const ALLOWED_STATUS = new Set(['draft', 'issued', 'paid', 'refunded', 'void']);

export default async function AdminInvoicesPage({ searchParams }: PageProps) {
  return (
    <AdminGuard>
      <InvoicesInner searchParams={searchParams ?? Promise.resolve({})} />
    </AdminGuard>
  );
}

async function InvoicesInner({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    limit?: string;
    status?: string;
    q?: string;
    start?: string;
    end?: string;
  }>;
}) {
  const me = await dataGetUser();
  if (!me) return null;

  const locale = await getServerLocale();
  const params = await searchParams;
  const page = Math.max(1, Number(params.page ?? '1') || 1);
  const limitRaw = Number(params.limit ?? String(PAGE_SIZE_DEFAULT)) || PAGE_SIZE_DEFAULT;
  const limit = Math.min(100, Math.max(5, limitRaw));
  const offset = (page - 1) * limit;
  const status = params.status && ALLOWED_STATUS.has(params.status) ? params.status : '';
  const q = (params.q ?? '').trim();
  const start = (params.start ?? '').trim();
  const end = (params.end ?? '').trim();

  const invoices = await fetchInvoices({ limit, offset, status, q, start, end });

  return (
    <AdminShell
      me={{ id: me.id, email: me.email, name: me.name }}
      active="invoices"
    >
      <Suspense
        fallback={
          <div className="p-8 text-center text-muted-foreground">
            {serverT('common.loading', locale)}
          </div>
        }
      >
        <InvoicesClient
          invoices={invoices.rows}
          total={invoices.total}
          page={page}
          limit={limit}
          status={status}
          q={q}
          start={start}
          end={end}
        />
      </Suspense>
    </AdminShell>
  );
}

interface FetchArgs {
  limit: number;
  offset: number;
  status: string;
  q: string;
  start: string;
  end: string;
}

async function fetchInvoices(args: FetchArgs): Promise<{ rows: AdminInvoiceRow[]; total: number }> {
  await ensureBillingSchema();

  const where: string[] = [];
  const params: (string | number)[] = [];

  if (args.status) {
    where.push('i.status = ?');
    params.push(args.status);
  }
  if (args.q) {
    // Match either the invoice number or the user's email.
    where.push('(i.invoice_number LIKE ? OR u.email LIKE ?)');
    const like = `%${args.q}%`;
    params.push(like, like);
  }
  if (args.start) {
    where.push('i.issued_at >= ?');
    params.push(args.start);
  }
  if (args.end) {
    where.push('i.issued_at <= ?');
    params.push(args.end);
  }

  const whereClause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  type Row = {
    invoice_number: string;
    user_id: number;
    user_email: string | null;
    user_name: string | null;
    plan: string;
    amount_vnd: number;
    vat_vnd: number;
    status: string;
    issued_at: string;
  };

  const [rows, totalRow] = await Promise.all([
    queryAll<Row>(
      `SELECT i.invoice_number, i.user_id, u.email AS user_email, u.name AS user_name,
              i.plan, i.amount_vnd, i.vat_vnd, i.status, i.issued_at
         FROM invoices i
         LEFT JOIN users u ON u.id = i.user_id
         ${whereClause}
         ORDER BY i.issued_at DESC
         LIMIT ? OFFSET ?`,
      [...params, args.limit, args.offset],
    ),
    queryAll<{ c: number }>(
      `SELECT COUNT(*) AS c FROM invoices i LEFT JOIN users u ON u.id = i.user_id ${whereClause}`,
      params,
    ),
  ]);
  const total = Number(totalRow[0]?.c ?? 0);

  return {
    rows: rows.map((r) => ({
      invoiceNumber: r.invoice_number,
      userId: r.user_id,
      userEmail: r.user_email ?? '',
      userName: r.user_name ?? null,
      plan: r.plan,
      amountVnd: Number(r.amount_vnd ?? 0),
      vatVnd: Number(r.vat_vnd ?? 0),
      status: r.status,
      issuedAt: r.issued_at,
    })),
    total,
  };
}
