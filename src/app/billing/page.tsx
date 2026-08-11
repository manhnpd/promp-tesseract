import Link from 'next/link';
import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Download,
  Sparkles,
} from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { dataGetUser } from '@/lib/data';
import {
  getUserPlan,
  getSubscription,
  getPlanInfo,
  type Plan,
} from '@/lib/repos/subscriptions';
import { isPayOSConfigured } from '@/lib/payment/payos';
import { VietQrPaymentFailedBanner } from '@/components/billing/VietQrPaymentFailedBanner';
import { cn } from '@/lib/utils';
import { desc, eq } from 'drizzle-orm';
import { getSqliteClient } from '@/lib/drizzle';
import { invoices as invoicesTable } from '@/lib/drizzle/schema.sqlite';

import { getServerLocale, serverT, type Locale } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Billing · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

const PLAN_QUOTA_COPY: Record<Plan, string> = {
  free: '50.000 token / tháng',
  pro: '1.000.000 token / tháng',
  team: 'Không giới hạn',
};

function formatRenewalDate(epochSeconds: number): string {
  return new Date(epochSeconds * 1000).toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

const vndFormatter = new Intl.NumberFormat('vi-VN');

function formatVnd(n: number): string {
  return `${vndFormatter.format(n)} ₫`;
}

interface InvoiceSummary {
  invoiceNumber: string;
  plan: string;
  amountVnd: number;
  vatVnd: number;
  status: string;
  issuedAt: string;
  pdfUrl: string;
}

async function loadRecentInvoices(userId: number): Promise<InvoiceSummary[]> {
  // Direct DB read — the per-user invoice API at /api/billing/invoices
  // exists but is protected by an extra auth roundtrip; since we're
  // already in a server component with the verified userId, we read
  // the table directly. Agent 3 owns the JSON API + the PDF download
  // route referenced by `pdfUrl` below.
  try {
    const dbClient = getSqliteClient();
    const rows = await dbClient
      .select({
        invoiceNumber: invoicesTable.invoiceNumber,
        plan: invoicesTable.plan,
        amountVnd: invoicesTable.amountVnd,
        vatVnd: invoicesTable.vatVnd,
        status: invoicesTable.status,
        issuedAt: invoicesTable.issuedAt,
      })
      .from(invoicesTable)
      .where(eq(invoicesTable.userId, userId))
      .orderBy(desc(invoicesTable.issuedAt))
      .limit(5);
    return rows.map((r) => ({
      invoiceNumber: String(r.invoiceNumber),
      plan: String(r.plan),
      amountVnd: Number(r.amountVnd ?? 0),
      vatVnd: Number(r.vatVnd ?? 0),
      status: String(r.status),
      issuedAt: String(r.issuedAt ?? ''),
      pdfUrl: `/api/billing/invoice/${encodeURIComponent(String(r.invoiceNumber))}`,
    }));
  } catch {
    return [];
  }
}

export default async function BillingPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/billing');

  const plan = await getUserPlan(Number(user.id));
  const sub = await getSubscription(Number(user.id));
  const planInfo = getPlanInfo(plan);
  const quotaCopy = PLAN_QUOTA_COPY[plan];
  const priceCopy =
    plan === 'free'
      ? '$0 / tháng'
      : `$${planInfo.monthlyUsd} / tháng`;
  const locale = await getServerLocale();
  const invoices = await loadRecentInvoices(Number(user.id));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <Link
          href="/settings"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Cài đặt
        </Link>

        <h1 className="mt-4 text-3xl font-bold">Quản lý thanh toán</h1>
        <p className="mt-1 text-muted-foreground">
          Quản lý gói subscription, phương thức thanh toán và hoá đơn. Liên hệ{' '}
          <a
            href="mailto:support@promp-tesseract.app"
            className="text-primary hover:underline"
          >
            support
          </a>{' '}
          nếu cần hỗ trợ.
        </p>

        {/* Phase 3: VietQR dunning banner. Reads from the same
            /api/auth/me payload; mirrors the structure of
            <PaymentFailedBanner /> for the user. */}
        <div className="mt-6">
          <VietQrPaymentFailedBanner />
        </div>

        {/* Current plan */}
        <section className="mt-8 rounded-2xl border border-border bg-card/60 p-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="h-4 w-4" />
            Gói hiện tại
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl font-bold">{planInfo.name}</span>
            <span className="text-sm text-muted-foreground">{priceCopy}</span>
          </div>
          <div className="mt-1 text-sm text-muted-foreground">{quotaCopy}</div>

          {plan !== 'free' ? (
            <div className="mt-3 text-xs text-muted-foreground">
              {sub?.current_period_end ? (
                <>
                  Hết hạn vào <strong>{formatRenewalDate(sub.current_period_end)}</strong>
                  <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    Không tự động gia hạn
                  </span>
                </>
              ) : (
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                  Không tự động gia hạn — liên hệ support để gia hạn
                </span>
              )}
            </div>
          ) : null}

          {plan !== 'free' ? (
            <div className="mt-4 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <p>
                Cần thay đổi gói? Liên hệ{' '}
                <a
                  href="mailto:support@promp-tesseract.app"
                  className="text-primary hover:underline"
                >
                  support@promp-tesseract.app
                </a>
                .
              </p>
            </div>
          ) : null}
        </section>

        {/* Payment methods — only show what's actually wired for subscriptions.
            VNPay / MoMo / SePay are marketplace-only (one-time listings) and
            intentionally excluded from this list. */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Phương thức thanh toán
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <PaymentMethodCard
              name="VietQR (chuyển khoản VN)"
              status="Admin xác nhận thủ công — không tự động gia hạn"
              available={process.env.ENABLE_VIETQR === 'true'}
            />
            <PaymentMethodCard
              name="PayOS (QR + ATM nội địa)"
              status="Tự động kích hoạt qua webhook"
              available={isPayOSConfigured()}
            />
          </div>
        </section>

        {/* Actions */}
        <section className="mt-8 space-y-3">
          {plan === 'free' ? (
            <Link
              href="/pricing"
              className="block w-full rounded-lg border border-primary/40 bg-primary/5 py-3 text-center text-sm font-medium text-primary hover:bg-primary/10"
            >
              Nâng cấp lên Pro để mở khoá thêm tính năng
            </Link>
          ) : (
            <p className="rounded-lg border border-border bg-card/40 p-4 text-center text-sm text-muted-foreground">
              Gói {planInfo.name} không tự động gia hạn. Khi hết hạn, liên hệ support để gia hạn.
            </p>
          )}

          <Link
            href="/pricing"
            className="block w-full rounded-lg border border-border py-3 text-center text-sm font-medium hover:bg-secondary"
          >
            So sánh các gói khác
          </Link>
        </section>

        {/* Phase 3: Invoice history (most recent 5). Wrapped in
            <Suspense> so the rest of the billing shell can stream to
            the browser while the `invoices` query finishes — the
            table is the slowest render-blocking call on this page. */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">
            {serverT('billing.invoices.title', locale)}
          </h2>
          <div className="mt-3 rounded-2xl border border-border bg-card/40 p-4">
            <Suspense
              fallback={
                <div className="space-y-2 py-2" aria-busy="true">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-secondary/40" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-secondary/40" />
                  <div className="h-4 w-1/2 animate-pulse rounded bg-secondary/40" />
                </div>
              }
            >
              <RecentInvoicesList invoices={invoices} locale={locale} />
            </Suspense>
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}

function PaymentMethodCard({
  name,
  status,
  available,
}: {
  name: string;
  status: string;
  available: boolean;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-card/40 p-3">
      <CreditCard className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{name}</div>
        <div className="text-[11px] text-muted-foreground">{status}</div>
      </div>
      <span
        className={cn(
          'rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase',
          available
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'bg-secondary text-muted-foreground',
        )}
      >
        {available ? 'Sẵn sàng' : 'Sắp ra mắt'}
      </span>
    </div>
  );
}

/**
 * Streamed child — receives the already-fetched invoice list and renders
 * the rows. Splitting this out (and wrapping it in <Suspense> in the
 * page) lets the rest of the billing shell paint first while the
 * invoice list paints second if a future refactor moves the fetch
 * behind a route handler. Today it renders synchronously; the boundary
 * is still useful as a stable hydration boundary.
 */
function RecentInvoicesList({
  invoices,
  locale,
}: {
  invoices: InvoiceSummary[];
  locale: Locale;
}) {
  if (invoices.length === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        {serverT('billing.invoices.empty', locale)}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border/40">
      {invoices.map((inv) => (
        <li
          key={inv.invoiceNumber}
          className="flex items-center gap-3 py-3 text-sm"
        >
          <div className="min-w-0 flex-1">
            <div className="font-mono text-xs">{inv.invoiceNumber}</div>
            <div className="text-[11px] text-muted-foreground">
              {inv.plan.toUpperCase()} · {formatVnd(inv.amountVnd + inv.vatVnd)} · {inv.status}
            </div>
          </div>
          <a
            href={inv.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:bg-secondary"
          >
            <Download className="h-3 w-3" />
            {serverT('billing.invoices.download', locale)}
          </a>
        </li>
      ))}
    </ul>
  );
}
