import { Suspense } from 'react';
import { and, count, desc, eq, gte, like, lte, sql } from 'drizzle-orm';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { getSqliteClient } from '@/lib/drizzle';
import { users, invoices as invoicesTable } from '@/lib/drizzle/schema.sqlite';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { InvoicesClientLazy } from '@/components/admin/InvoicesClientLazy';

// `AdminInvoiceRow` is a TS-only type re-exported by the heavy
// InvoicesClient module. Inline `import('@/...').X` is type-only so
// it gets stripped at build time — InvoicesClient's runtime code
// only loads when `InvoicesClientLazy` actually mounts.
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
        <InvoicesClientLazy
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
  const conditions = [];
  if (args.status) {
    conditions.push(eq(invoicesTable.status, args.status as 'draft' | 'issued' | 'paid' | 'refunded' | 'void'));
  }
  if (args.q) {
    // Match either the invoice number or the user's email.
    const pattern = `%${args.q}%`;
    conditions.push(
      sql`(${invoicesTable.invoiceNumber} LIKE ${pattern} OR ${users.email} LIKE ${pattern})`,
    );
  }
  if (args.start) {
    conditions.push(gte(invoicesTable.issuedAt, args.start));
  }
  if (args.end) {
    conditions.push(lte(invoicesTable.issuedAt, args.end));
  }
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const dbClient = getSqliteClient();
  const [rows, totalRows] = await Promise.all([
    dbClient
      .select({
        invoiceNumber: invoicesTable.invoiceNumber,
        userId: invoicesTable.userId,
        userEmail: users.email,
        userName: users.name,
        plan: invoicesTable.plan,
        amountVnd: invoicesTable.amountVnd,
        vatVnd: invoicesTable.vatVnd,
        status: invoicesTable.status,
        issuedAt: invoicesTable.issuedAt,
      })
      .from(invoicesTable)
      .leftJoin(users, eq(users.id, invoicesTable.userId))
      .where(where)
      .orderBy(desc(invoicesTable.issuedAt))
      .limit(args.limit)
      .offset(args.offset),
    dbClient
      .select({ c: count() })
      .from(invoicesTable)
      .leftJoin(users, eq(users.id, invoicesTable.userId))
      .where(where),
  ]);
  const total = Number(totalRows[0]?.c ?? 0);

  return {
    rows: rows.map((r) => ({
      invoiceNumber: r.invoiceNumber,
      userId: r.userId,
      userEmail: r.userEmail ?? '',
      userName: r.userName ?? null,
      plan: r.plan,
      amountVnd: Number(r.amountVnd ?? 0),
      vatVnd: Number(r.vatVnd ?? 0),
      status: r.status,
      issuedAt: r.issuedAt ?? '',
    })),
    total,
  };
}
