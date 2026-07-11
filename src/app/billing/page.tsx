import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  ArrowLeft,
  CreditCard,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { hasStripe, getUserPlan } from '@/lib/subscriptions';
import { dataGetConnectAccount } from '@/lib/marketplace/queries';
import { CancelSubscriptionButton } from '@/components/billing/CancelSubscriptionButton';
import { StripePortalButton } from '@/components/billing/StripePortalButton';
import { getStripe } from '@/lib/subscriptions';
import { cn } from '@/lib/utils';

export const metadata = {
  title: 'Billing · Prompt Optimizer',
  description: 'Quản lý subscription, thanh toán, lịch sử giao dịch.',
};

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

  // Try to get Stripe subscription data (only for paid plans)
  let stripeSub: { status: string; currentPeriodEnd: number; cancelAtPeriodEnd: boolean } | null = null;
  let stripeCustomerId: string | null = null;
  let hasConnect = false;

  const stripe = getStripe();
  if (stripe && plan !== 'free') {
    try {
      // Look up customer by email — simple heuristic for v1
      const customers = await stripe.customers.list({ email: user.email, limit: 1 });
      const customer = customers.data[0];
      if (customer) {
        stripeCustomerId = customer.id;
        const subs = await stripe.subscriptions.list({ customer: customer.id, status: 'all', limit: 1 });
        const sub = subs.data[0];
        if (sub) {
          stripeSub = {
            status: sub.status,
            currentPeriodEnd: sub.current_period_end,
            cancelAtPeriodEnd: sub.cancel_at_period_end,
          };
        }
      }
    } catch {
      // best-effort; user might not have a Stripe account
    }
  }

  try {
    const connectAccount = await dataGetConnectAccount(Number(user.id));
    hasConnect = !!connectAccount?.charges_enabled;
  } catch {
    // ignore
  }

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
          Quản lý subscription, cập nhật thẻ, xem lịch sử giao dịch.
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

          {stripeSub ? (
            <div className="mt-4 space-y-1 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <div className="flex items-center gap-2">
                <span>Trạng thái:</span>
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 font-semibold',
                    stripeSub.status === 'active'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : stripeSub.status === 'past_due'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-secondary text-muted-foreground',
                  )}
                >
                  {stripeSub.status}
                </span>
                {stripeSub.cancelAtPeriodEnd ? (
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-700 dark:text-amber-300">
                    Hủy vào cuối kỳ
                  </span>
                ) : null}
              </div>
              <div>
                Gia hạn tiếp: {new Date(stripeSub.currentPeriodEnd * 1000).toLocaleDateString('vi-VN')}
              </div>
            </div>
          ) : null}
        </section>

        {/* Payment methods */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold text-muted-foreground">Phương thức thanh toán</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <PaymentMethodCard
              name="Stripe (thẻ quốc tế)"
              status="khả dụng"
              available={hasStripe()}
            />
            <PaymentMethodCard
              name="VNPay (chuyển khoản VN)"
              status="khi Stripe không khả dụng"
              available={!!process.env.VNPAY_TMN_CODE || false}
            />
            <PaymentMethodCard
              name="MoMo (ví điện tử)"
              status="khi Stripe không khả dụng"
              available={!!process.env.MOMO_PARTNER_CODE || false}
            />
            <PaymentMethodCard
              name="SePay (ngân hàng API)"
              status="khi Stripe không khả dụng"
              available={!!process.env.SEPAY_API_KEY || false}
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
            <>
              {stripeCustomerId && hasStripe() ? (
                <StripePortalButton customerId={stripeCustomerId} />
              ) : null}
              <CancelSubscriptionButton plan={plan} />
            </>
          )}

          <Link
            href="/pricing"
            className="block w-full rounded-lg border border-border py-3 text-center text-sm font-medium hover:bg-secondary"
          >
            So sánh các gói khác
          </Link>
        </section>

        {/* Marketplace seller account */}
        {plan !== 'free' && hasConnect ? (
          <section className="mt-8 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Đã kết nối Stripe Connect
            </div>
            <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-300/80">
              Bạn có thể bán prompt trên Marketplace và nhận 70% doanh thu.
            </p>
            <Link
              href="/seller"
              className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline"
            >
              Mở Seller Dashboard
              <ExternalLink className="h-3 w-3" />
            </Link>
          </section>
        ) : null}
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
        {available ? 'Sẵn sàng' : 'Chưa cấu hình'}
      </span>
    </div>
  );
}
