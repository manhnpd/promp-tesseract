/**
 * GET /api/billing/invoices
 *
 * Returns the list of VAT invoices for the current user. Owner-only by
 * default — admins see all invoices (LIMIT 100) so the operations console
 * can pull a global history without a separate admin endpoint. The PDF
 * download route enforces the same owner-or-admin check so the PDF
 * fetch + the list endpoint can't disagree about authorization.
 *
 * Shape: `{ invoices: Array<{ invoiceNumber, plan, amountVnd, vatVnd,
 *   totalVnd, currency, status, issuedAt, paidAt, pdfUrl }> }`.
 *
 * - `totalVnd` is computed on the response (`amountVnd + vatVnd`) — the
 *   DB stores the two components separately so reporting is unambiguous.
 * - `pdfUrl` is the absolute path to the per-invoice download endpoint,
 *   URL-encoded to keep invoice numbers like `PT-202607-0042` safe.
 * - 401 when unauthenticated. Admin can be flipped on via the
 *   `ADMIN_EMAILS` env var (see `isAdminUser` in `@/lib/admin`).
 */

import { NextResponse, type NextRequest } from 'next/server';
import { db, queryAll } from '@/lib/db';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { ensureBillingSchema } from '@/lib/subscriptions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface InvoiceRow {
  invoice_number: string;
  plan: string;
  amount_vnd: number;
  vat_vnd: number;
  currency: string;
  status: string;
  issued_at: string;
  paid_at: string | null;
  user_id: number;
}

interface InvoiceListItem {
  invoiceNumber: string;
  plan: 'free' | 'pro' | 'team';
  amountVnd: number;
  vatVnd: number;
  totalVnd: number;
  currency: string;
  status: 'draft' | 'issued' | 'paid' | 'refunded' | 'void';
  issuedAt: string;
  paidAt: string | null;
  pdfUrl: string;
}

const ALLOWED_STATUS = new Set<InvoiceListItem['status']>([
  'draft',
  'issued',
  'paid',
  'refunded',
  'void',
]);

const ALLOWED_PLAN = new Set<InvoiceListItem['plan']>(['free', 'pro', 'team']);

function toListItem(row: InvoiceRow): InvoiceListItem {
  const amountVnd = Number(row.amount_vnd ?? 0);
  const vatVnd = Number(row.vat_vnd ?? 0);
  const status: InvoiceListItem['status'] = ALLOWED_STATUS.has(
    row.status as InvoiceListItem['status'],
  )
    ? (row.status as InvoiceListItem['status'])
    : 'issued';
  const plan: InvoiceListItem['plan'] = ALLOWED_PLAN.has(
    row.plan as InvoiceListItem['plan'],
  )
    ? (row.plan as InvoiceListItem['plan'])
    : 'pro';
  return {
    invoiceNumber: String(row.invoice_number ?? ''),
    plan,
    amountVnd,
    vatVnd,
    totalVnd: amountVnd + vatVnd,
    currency: String(row.currency ?? 'VND'),
    status,
    issuedAt: String(row.issued_at ?? ''),
    paidAt: row.paid_at == null ? null : String(row.paid_at),
    pdfUrl: `/api/billing/invoice/${encodeURIComponent(String(row.invoice_number ?? ''))}`,
  };
}

export async function GET(_req: NextRequest) {
  const me = await dataGetUser();
  if (!me) {
    return NextResponse.json(
      { error: 'unauthorized', message: 'Vui lòng đăng nhập.' },
      { status: 401 },
    );
  }

  await db.ready();
  await ensureBillingSchema();

  const admin = await isAdminUser(me);
  const userId = Number(me.id);
  if (!Number.isFinite(userId)) {
    return NextResponse.json(
      { error: 'invalid_user', message: 'Tài khoản không hợp lệ.' },
      { status: 400 },
    );
  }

  let rows: InvoiceRow[];
  if (admin) {
    rows = await queryAll<InvoiceRow>(
      `SELECT invoice_number, plan, amount_vnd, vat_vnd, currency,
              status, issued_at, paid_at, user_id
         FROM invoices
        ORDER BY issued_at DESC
        LIMIT 100`,
    );
  } else {
    rows = await queryAll<InvoiceRow>(
      `SELECT invoice_number, plan, amount_vnd, vat_vnd, currency,
              status, issued_at, paid_at, user_id
         FROM invoices
        WHERE user_id = ?
        ORDER BY issued_at DESC
        LIMIT 100`,
      [userId],
    );
  }

  const invoices = rows.map(toListItem);
  return NextResponse.json(
    { invoices },
    {
      headers: {
        // Owner-scoped list — must be `private` so a shared cache (CDN,
        // ISP) never serves one user's invoice list to another. 30s is
        // the freshness/cost sweet spot: a user refreshing the billing
        // tab won't hammer the DB, but a new payment shows up quickly.
        // `stale-while-revalidate` lets the browser serve the cached
        // list for up to 60s while it refreshes in the background.
        'Cache-Control': 'private, max-age=30, stale-while-revalidate=60',
      },
    },
  );
}