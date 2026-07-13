import Link from 'next/link';
import { Key } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { PlanCard } from '@/components/settings/PlanCard';
import { UsageStats } from '@/components/settings/UsageStats';
import { ApiKeyManager } from '@/components/api/ApiKeyManager';
import { getUserPlan } from '@/lib/subscriptions';
import { hasStripe as stripeEnabled } from '@/lib/subscriptions';
import { StripeWelcome } from '@/components/settings/StripeWelcome';

export const metadata = { title: 'Cài đặt' };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ upgraded?: string; billing?: string }>;
}) {
  const user = await dataGetUser();
  if (!user) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">Vui lòng đăng nhập</h1>
          <Link
            href="/login?next=/settings"
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground"
          >
            Đăng nhập
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  const params = await searchParams;
  const plan = await getUserPlan(Number(user.id));
  const hasStripe = stripeEnabled();

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold">Cài đặt</h1>
        <p className="mt-1 text-muted-foreground">Quản lý tài khoản, gói và tuỳ chỉnh.</p>

        {params.upgraded === '1' ? <StripeWelcome /> : null}
        {params.billing === '1' ? (
          <div className="mt-4 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3 text-sm text-sky-700 dark:text-sky-300">
            Đã mở Stripe customer portal. Nếu có thay đổi gói, vui lòng refresh trang này sau vài giây.
          </div>
        ) : null}

        <div className="mt-8 space-y-6">
          <UsageStats userId={user.id} />

          <PlanCard plan={plan} email={user.email} hasStripe={hasStripe} />

          <section className="rounded-2xl border border-border bg-card/40 p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold">
                  <Key className="h-5 w-5 text-primary" />
                  API Keys
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Dùng API key để gọi Prompt Optimizer từ ứng dụng ngoài.
                  Xem tài liệu chi tiết tại{' '}
                  <Link href="/docs/api" className="font-medium text-primary hover:underline">
                    /docs/api
                  </Link>
                  .
                </p>
              </div>
            </div>
            <ApiKeyManager />
          </section>

          <SettingsForm
            initial={{
              email: user.email,
              name: user.name ?? '',
            }}
            backend={process.env.NEXT_PUBLIC_SUPABASE_URL ? 'supabase' : 'sqlite'}
          />
        </div>
      </main>
      <Footer />
    </>
  );
}
