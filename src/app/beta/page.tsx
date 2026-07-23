/**
 * Beta program signup — /beta
 *
 * Public page (no auth required). User fills form, we record to
 * `beta_signups` table, send them to /signup with a hint about the
 * beta code. If `BETA_SIGNUP_CODE` is set in env, the /api/auth/signup
 * route auto-upgrades the user to Pro when they pass that code.
 *
 * Phase 2 of the GTM plan: collect 50 leads for the closed beta.
 */
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { BetaSignupForm } from '@/components/beta/BetaSignupForm';

// Beta landing page is static marketing copy. ISR at 1h lets a copy
// edit propagate without a redeploy. The form itself is a client
// component that POSTs to /api/beta/signup — no per-request DB work
// in the page body, so the route qualifies for `revalidate`.
export const revalidate = 3600;

export const metadata = {
  title: 'Chương trình Beta — PrompTesseract',
  description:
    'Đăng ký tham gia beta để dùng miễn phí gói Pro trong 1 tháng và nhận hỗ trợ trực tiếp từ đội ngũ phát triển.',
};

export default function BetaPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-20">
        <div className="text-center">
          <p className="text-sm font-medium text-primary">Chương trình Beta</p>
          <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Dùng PrompTesseract Pro miễn phí trong 1 tháng
          </h1>
          <p className="mt-4 text-balance text-muted-foreground">
            Chỉ dành cho 50 người dùng đầu tiên. Bạn sẽ có 300 lượt tối ưu prompt/ngày (gấp 20 lần gói Free),
            1 triệu token/tháng, và hỗ trợ trực tiếp qua Telegram.
          </p>
        </div>

        <div className="mt-10">
          <BetaSignupForm />
        </div>

        <div className="mt-10 rounded-lg border border-border/40 bg-card/30 p-6 text-sm text-muted-foreground">
          <h2 className="font-semibold text-foreground">Cam kết của chúng tôi</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Không spam email — chỉ 1 email chào mừng + 1 nhắc khi hết beta.</li>
            <li>Bạn có thể rời chương trình bất kỳ lúc nào, không mất phí.</li>
            <li>Phản hồi của bạn trong beta sẽ được ưu tiên xử lý trong roadmap.</li>
          </ul>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
