import Link from 'next/link';
import { Key, CheckCircle2, Info } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { PlanCard } from '@/components/settings/PlanCard';
import { UsageStats } from '@/components/settings/UsageStats';
import { ApiKeyManager } from '@/components/api/ApiKeyManager';
import { getUserPlan } from '@/lib/subscriptions';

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

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold">Cài đặt</h1>
        <p className="mt-1 text-muted-foreground">Quản lý tài khoản, gói và tuỳ chỉnh.</p>

        {params.upgraded === '1' ? (
          <div className="mt-6 flex items-start gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-5 text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="text-sm">
              <p className="font-semibold">Yêu cầu nâng cấp đã gửi tới admin!</p>
              <p className="mt-1 text-emerald-700/80 dark:text-emerald-300/80">
                Thanh toán qua VietQR — chuyển khoản đúng nội dung trong trang QR
                rồi admin sẽ xác nhận trong vài giờ. Plan sẽ tự động cập nhật khi
                admin duyệt.
              </p>
            </div>
          </div>
        ) : null}

        <div className="mt-8 space-y-6">
          <div className="flex items-start gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-700 dark:text-sky-300">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <p>
              Stripe không hỗ trợ đăng ký merchant tại Việt Nam. Subscription
              đang dùng VietQR (admin xác nhận thủ công). Chúng tôi sẽ tích hợp
              VNPay / MoMo / SePay sau.
            </p>
          </div>

          <UsageStats userId={user.id} />

          <PlanCard plan={plan} />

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
