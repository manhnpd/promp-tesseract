import Link from 'next/link';
import { Check, Sparkles, Crown, Building } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { UpgradeButton } from '@/components/pricing/UpgradeButton';

export const metadata = {
  title: 'Pricing · Prompt Optimizer',
  description: 'Các gói giá cho Prompt Optimizer — Free, Pro, Team.',
};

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
    feature: false,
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
      'Tất cả LLM (Claude Sonnet, GPT-4o, Gemini Pro)',
      'BYOK — dùng API key riêng của bạn',
      'Export batch (CSV/JSON)',
      'Prompt Chaining không giới hạn',
      'Priority email support',
      'Không quảng cáo',
    ],
    feature: true,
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
    feature: false,
  },
];

export default function PricingPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="text-center">
          <h1 className="text-4xl font-bold sm:text-5xl">Chọn gói phù hợp với bạn</h1>
          <p className="mt-3 text-muted-foreground">
            Bắt đầu miễn phí. Nâng cấp bất cứ lúc nào.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.key}
              className={`rounded-2xl border p-6 ${
                plan.feature
                  ? 'border-primary bg-gradient-to-br from-primary/10 via-card to-pink-500/5 shadow-xl'
                  : 'border-border bg-card/40'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`grid h-10 w-10 place-items-center rounded-lg ${
                    plan.feature
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-primary/10 text-primary'
                  }`}
                >
                  <plan.icon className="h-5 w-5" />
                </div>
                <h2 className="text-xl font-bold">{plan.name}</h2>
                {plan.feature ? (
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

              <div className="mt-4 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-center">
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
                feature={plan.feature}
                className="mt-6"
              />
            </div>
          ))}
        </div>

        <section className="mt-16 rounded-2xl border border-border bg-card/40 p-6 text-center">
          <h2 className="text-2xl font-bold">Câu hỏi thường gặp</h2>
          <div className="mt-6 grid gap-6 text-left sm:grid-cols-2">
            <FAQ q="Gói Free có giới hạn gì?">
              50.000 token AI mỗi tháng + 15 lượt enhance/ngày, dùng Gemini 2.5 Flash. Quota reset đầu tháng sau.
            </FAQ>
            <FAQ q="Pro dùng được Claude Sonnet?">
              Có. Pro & Team có thể chọn model: Claude Sonnet 5, GPT-4o, Gemini Pro, hoặc mang API key riêng.
            </FAQ>
            <FAQ q="BYOK là gì?">
              Bring-Your-Own-Key: paste API key từ Anthropic/OpenAI/Google vào Settings, app sẽ dùng key của bạn.
            </FAQ>
            <FAQ q="Có hoàn tiền không?">
              Có. Trong 14 ngày đầu, không cần lý do. Liên hệ support@promptoptimizer.app.
            </FAQ>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

function FAQ({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="font-semibold">{q}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </div>
  );
}
