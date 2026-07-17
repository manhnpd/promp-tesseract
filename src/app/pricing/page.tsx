import Link from 'next/link';
import { Check, Sparkles, Crown, Building, CheckCircle2, ChevronDown } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { UpgradeButton } from '@/components/pricing/UpgradeButton';
import { dataGetUser } from '@/lib/data';
import { getUserPlan } from '@/lib/subscriptions';
import { cn } from '@/lib/utils';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('pricing.title', locale)} · PrompTesseract`,
    description: serverT('pricing.metaDescription', locale),
  };
}

const FAQS = [
  {
    q: 'Gói Free có giới hạn gì?',
    a: '50.000 token AI mỗi tháng + 15 lượt enhance/ngày, dùng Gemini 2.5 Flash. Quota reset đầu tháng sau.',
  },
  {
    q: 'Pro dùng được Claude Sonnet không?',
    a: 'Có. Pro & Team có thể chọn model: Claude Haiku 4.5, GPT-4o mini, Gemini 2.5 Flash, hoặc mang API key riêng.',
  },
  {
    q: 'BYOK là gì?',
    a: 'Bring-Your-Own-Key: paste API key từ Anthropic/OpenAI/Google vào Settings, app sẽ dùng key của bạn với chi phí gốc từ provider.',
  },
  {
    q: 'Có hoàn tiền không?',
    a: 'Có. Trong 14 ngày đầu, không cần lý do. Liên hệ support@promp-tesseract.app để được hoàn tiền.',
  },
  {
    q: 'Có hỗ trợ VNPay/MoMo không?',
    a: 'Hiện tại subscription thanh toán qua VietQR (chuyển khoản ngân hàng VN — admin xác nhận). Tích hợp VNPay/MoMo/SePay cho subscription sẽ ra sau.',
  },
  {
    q: 'Có thể hủy bất cứ lúc nào?',
    a: 'Có. Hủy trong dashboard — không mất phí, gói vẫn dùng được đến cuối chu kỳ đã trả.',
  },
];

const TRUST_BADGES = [
  { label: 'VNPay', sub: 'Chuyển khoản VN' },
  { label: 'MoMo', sub: 'Ví điện tử' },
  { label: 'SePay', sub: 'Ngân hàng API' },
  { label: 'VietQR', sub: 'QR ngân hàng' },
];

const PLANS = [
  {
    key: 'free' as const,
    name: 'Free',
    icon: Sparkles,
    plan: 'free' as const,
    price: '$0',
    period: 'mãi mãi',
    desc: 'Cho cá nhân dùng thử',
    cta: 'Bắt đầu miễn phí',
    href: '/',
    quota: '50.000 token / tháng',
    features: [
      '50.000 token AI / tháng',
      '15 lượt enhance / ngày',
      'Hỗ trợ Gemini 2.5 Flash',
      'Quality Score + Diff + Explanation',
      'Magic Refine',
      'Public Gallery',
      'Lưu tối đa 100 prompts',
      'PWA install',
    ],
    highlight: false,
  },
  {
    key: 'pro' as const,
    name: 'Pro',
    icon: Crown,
    plan: 'pro' as const,
    price: '$9',
    period: '/tháng',
    desc: 'Cho creator chuyên nghiệp',
    cta: 'Nâng cấp Pro',
    href: '#',
    quota: '1.000.000 token / tháng',
    features: [
      '1.000.000 token AI / tháng',
      '300 lượt enhance / ngày',
      'Tất cả LLM (Claude, GPT-4o, Gemini Pro)',
      'BYOK — dùng API key riêng của bạn',
      'Export batch (CSV/JSON)',
      'Prompt Chaining không giới hạn',
      'Priority email support',
      'Không quảng cáo',
    ],
    highlight: true,
  },
  {
    key: 'team' as const,
    name: 'Team',
    icon: Building,
    plan: 'team' as const,
    price: '$29',
    period: '/user/tháng',
    desc: 'Cho team 5+ người',
    cta: 'Liên hệ sales',
    href: '#',
    quota: 'Không giới hạn token',
    features: [
      'Token không giới hạn',
      '2000 lượt enhance / ngày',
      'Tất cả Pro features',
      'Shared workspace',
      'Audit log',
      'Admin dashboard nâng cao',
      'SSO (SAML, OIDC)',
      'Custom branding',
      'SLA 99.9% uptime',
    ],
    highlight: false,
  },
];

export default async function PricingPage() {
  const user = await dataGetUser();
  const currentPlan = user ? await getUserPlan(Number(user.id)) : 'free';

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="text-center">
          <h1 className="text-4xl font-bold sm:text-5xl">Chọn gói phù hợp với bạn</h1>
          <p className="mt-3 text-muted-foreground">
            Bắt đầu miễn phí. Nâng cấp bất cứ lúc nào. Hủy dễ dàng.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => {
            const isCurrent = user && currentPlan === plan.plan;
            return (
              <div
                key={plan.key}
                className={cn(
                  'glass relative rounded-2xl p-6',
                  plan.highlight
                    ? 'glass-tint-strong border-primary/60'
                    : 'glass-tint-soft',
                )}
              >
                {/* Current plan badge */}
                {isCurrent ? (
                  <div className="absolute -top-2 right-4 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
                    <CheckCircle2 className="h-3 w-3" />
                    Gói hiện tại
                  </div>
                ) : null}

                <div className="flex items-center gap-3">
                  <div
                    className={cn(
                      'grid h-10 w-10 place-items-center rounded-lg',
                      plan.highlight
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-primary/10 text-primary',
                    )}
                  >
                    <plan.icon className="h-5 w-5" />
                  </div>
                  <h2 className="text-xl font-bold">{plan.name}</h2>
                  {plan.highlight ? (
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs text-primary">
                      Phổ biến
                    </span>
                  ) : null}
                </div>
                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-bold">{plan.price}</span>
                  <span className="text-sm text-muted-foreground">{plan.period}</span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{plan.desc}</p>

                <div className="mt-4 rounded-lg border border-border bg-secondary px-3 py-2 text-center">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">
                    Token quota
                  </div>
                  <div className="mt-1 text-lg font-semibold text-foreground">{plan.quota}</div>
                </div>

                <ul className="mt-6 space-y-2 text-sm">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <div className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-sm font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="mr-1.5 h-4 w-4" />
                    Bạn đang dùng gói này
                  </div>
                ) : (
                  <UpgradeButton
                    plan={plan.plan}
                    label={plan.cta}
                    icon={
                      plan.key === 'free'
                        ? 'sparkles'
                        : plan.key === 'pro'
                          ? 'crown'
                          : 'building'
                    }
                    href={plan.href}
                    feature={plan.highlight}
                    className="mt-6"
                  />
                )}

                {user && plan.key !== 'free' && !isCurrent ? (
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    Bạn hiện ở gói <strong className="capitalize">{currentPlan}</strong>
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Trust badges */}
        <div className="mt-12 rounded-2xl border border-border bg-card/30 p-6">
          <p className="text-center text-xs uppercase tracking-wider text-muted-foreground">
            Thanh toán an toàn qua
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {TRUST_BADGES.map((b) => (
              <div
                key={b.label}
                className="flex flex-col items-center justify-center rounded-lg border border-border/60 bg-card/40 py-3"
              >
                <span className="text-sm font-semibold text-foreground">{b.label}</span>
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {b.sub}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* FAQ */}
        <section className="mt-16">
          <h2 className="text-center text-2xl font-bold">Câu hỏi thường gặp</h2>
          <div className="mt-6 space-y-2">
            {FAQS.map((f, i) => (
              <FAQItem key={i} q={f.q} a={f.a} />
            ))}
          </div>
        </section>

        {user ? (
          <p className="mt-12 text-center text-sm text-muted-foreground">
            Quản lý subscription của bạn tại{' '}
            <Link href="/billing" className="font-medium text-primary hover:underline">
              /billing
            </Link>
            .
          </p>
        ) : null}
      </main>
      <Footer />
    </>
  );
}

function FAQItem({ q, a }: { q: string; a: string }) {
  // Native <details> for accordion — no JS state needed, works with SSR.
  return (
    <details className="group rounded-2xl border border-border bg-card/40 px-5 py-3 open:bg-card/60">
      <summary className="flex cursor-pointer items-center justify-between gap-3 text-sm font-semibold text-foreground marker:hidden">
        <span>{q}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <p className="mt-2 text-sm text-muted-foreground">{a}</p>
    </details>
  );
}
