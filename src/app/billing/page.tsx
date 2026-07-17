import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { getUserPlan } from '@/lib/subscriptions';
import { cn } from '@/lib/utils';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Billing · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

const PLAN_LABELS = {
  free: { name: 'Free', quota: '50.000 token / tháng', price: '$0 / tháng' },
  pro: { name: 'Pro', quota: '1.000.000 token / tháng', price: '$9 / tháng' },
  team: { name: 'Team', quota: 'Không giới hạn', price: '$29 / user / tháng' },
} as const;

export default async function BillingPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/billing');

  const plan = await getUserPlan(Number(user.id));
  const planInfo = PLAN_LABELS[plan];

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
          Subscription hiện quản lý qua VietQR (chuyển khoản ngân hàng VN, admin
          xác nhận thủ công). Liên hệ support nếu cần thay đổi gói.
        </p>

        {/* Current plan */}
        <section className="mt-8 rounded-2xl border border-border bg-card/60 p-6">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Sparkles className="h-4 w-4" />
            Gói hiện tại
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-4xl font-bold">{planInfo.name}</span>
            <span className="text-sm text-muted-foreground">{planInfo.price}</span>
          </div>
          <div className="mt-1 text-sm text-muted-foreground">{planInfo.quota}</div>

          {plan !== 'free' ? (
            <div className="mt-4 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <p>
                Subscription hiện không thể thay đổi tự động. Liên hệ{' '}
                <a
                  href="mailto:support@promp-tesseract.app"
                  className="text-primary hover:underline"
                >
                  support@promp-tesseract.app
                </a>{' '}
                để nâng cấp / huỷ / thay đổi billing cycle.
              </p>
            </div>
          ) : null}
        </section>

        {/* Payment methods (read-only status, no Stripe) */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Phương thức thanh toán
          </h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <PaymentMethodCard
              name="VietQR (QR ngân hàng VN)"
              status="admin xác nhận thủ công"
              available={!!process.env.VIETQR_ACCOUNT_NO}
            />
            <PaymentMethodCard
              name="VNPay"
              status="sắp ra mắt"
              available={!!process.env.VNPAY_TMN_CODE}
            />
            <PaymentMethodCard
              name="MoMo"
              status="sắp ra mắt"
              available={!!process.env.MOMO_PARTNER_CODE}
            />
            <PaymentMethodCard
              name="SePay"
              status="sắp ra mắt"
              available={!!process.env.SEPAY_API_KEY}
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
            <a
              href="mailto:support@promp-tesseract.app?subject=Huỷ%20subscription"
              className="block w-full rounded-lg border border-border bg-card py-3 text-center text-sm font-medium hover:bg-secondary"
            >
              Liên hệ huỷ subscription
            </a>
          )}

          <Link
            href="/pricing"
            className="block w-full rounded-lg border border-border py-3 text-center text-sm font-medium hover:bg-secondary"
          >
            So sánh các gói khác
          </Link>
        </section>
      </main>
      <Footer />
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
