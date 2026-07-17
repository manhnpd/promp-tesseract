import { redirect } from 'next/navigation';
import { Store, ExternalLink, ShieldCheck, ArrowRight } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { dataGetConnectAccount } from '@/lib/marketplace/queries';
import { StartOnboardingButton } from '@/components/marketplace/StartOnboardingButton';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `Seller Onboarding · PrompTesseract · PrompTesseract` };
}


export const dynamic = 'force-dynamic';

export default async function SellerOnboardingPage() {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/seller/onboarding');

  const account = await dataGetConnectAccount(Number(user.id));
  const ready = !!account?.charges_enabled;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Store className="h-7 w-7 text-primary" />
          Trở thành seller trên Marketplace
        </h1>
        <p className="mt-2 text-muted-foreground">
          Hoàn tất Stripe Connect onboarding để bắt đầu bán prompt. Sau khi KYC xong, bạn có thể tạo listings ngay.
        </p>

        {/* Stepper */}
        <ol className="mt-8 space-y-4">
          <Step
            n={1}
            title="Tạo tài khoản Stripe Connect Express"
            status={account ? 'done' : 'todo'}
            description="Click nút bên dưới — chúng tôi sẽ redirect bạn đến Stripe để cung cấp thông tin KYC."
          />
          <Step
            n={2}
            title="Hoàn tất KYC (5 phút)"
            status={account?.details_submitted ? 'done' : account ? 'active' : 'todo'}
            description="Cung cấp thông tin cá nhân / doanh nghiệp, số tài khoản ngân hàng nhận payout, mã số thuế (nếu có)."
          />
          <Step
            n={3}
            title="Stripe bật charges"
            status={ready ? 'done' : 'active'}
            description="Stripe tự động review. Thường trong vài phút cho individual accounts."
          />
          <Step
            n={4}
            title="Tạo listing đầu tiên"
            status="todo"
            description="Sau khi Stripe bật charges, bạn có thể đăng bán prompt."
          />
        </ol>

        {/* CTA */}
        <section className="mt-10 rounded-2xl border border-primary/40 bg-primary/5 p-6">
          {ready ? (
            <div className="text-center">
              <ShieldCheck className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="mt-3 text-lg font-semibold">Đã sẵn sàng bán hàng!</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Tài khoản Stripe Connect của bạn đã được bật charges. Bạn có thể tạo listing ngay.
              </p>
              <a
                href="/seller/listings/new"
                className="mt-4 inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Tạo listing đầu tiên <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          ) : account ? (
            <div className="text-center">
              <ExternalLink className="mx-auto h-10 w-10 text-amber-600" />
              <h2 className="mt-3 text-lg font-semibold">Bạn đã bắt đầu onboarding</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Hoàn tất thông tin trên Stripe rồi quay lại đây. Bấm nút bên dưới để tiếp tục.
              </p>
              <StartOnboardingButton className="mt-4" label="Tiếp tục onboarding trên Stripe" />
            </div>
          ) : (
            <div className="text-center">
              <ExternalLink className="mx-auto h-10 w-10 text-primary" />
              <h2 className="mt-3 text-lg font-semibold">Bước 1: tạo tài khoản Stripe Connect</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Click nút bên dưới — chúng tôi redirect bạn đến Stripe để bắt đầu KYC.
              </p>
              <StartOnboardingButton className="mt-4" />
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}

function Step({ n, title, description, status }: { n: number; title: string; description: string; status: 'done' | 'active' | 'todo' }) {
  const dot =
    status === 'done'
      ? 'bg-emerald-500 text-white'
      : status === 'active'
        ? 'bg-primary text-primary-foreground animate-pulse'
        : 'bg-secondary text-muted-foreground';
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-border bg-card/40 p-4">
      <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-bold ${dot}`}>
        {status === 'done' ? '✓' : n}
      </span>
      <div>
        <h3 className="font-semibold">{title}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </li>
  );
}