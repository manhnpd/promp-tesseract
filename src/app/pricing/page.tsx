import Link from 'next/link';
import { Check, X, Sparkles, Crown, Building, CheckCircle2, ChevronDown } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { UpgradeButton, type UpgradeProvider, type UpgradeCurrency, type UpgradeCycle } from '@/components/pricing/UpgradeButton';
import { CurrencyToggle, type Currency } from '@/components/pricing/CurrencyToggle';
import { BillingCycleToggle, type Cycle } from '@/components/pricing/BillingCycleToggle';
import { PricingVisitBeacon } from '@/components/pricing/PricingVisitBeacon';
import { dataGetUser } from '@/lib/data';
import { getUserPlan, PLAN_PRICES_VND, PLAN_PRICES_USD, hasStripe } from '@/lib/subscriptions';
import { isPayOSConfigured } from '@/lib/payment/payos';
import { cn } from '@/lib/utils';
import { getServerLocale, serverT } from '@/lib/i18n-server';

// Plan cards + FAQ are static. The current user / "Gói hiện tại" badge
// is fetched inside a <Suspense> child so the static shell can be cached
// for 1h and shipped immediately while the personalised bits stream in.
export const revalidate = 3600;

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
  {
    q: 'Thanh toán theo năm có rẻ hơn không?',
    a: 'Có. Pro: $86/năm (tiết kiệm 20% so với $108/năm). Team: liên hệ sales để có giá custom theo số lượng user.',
  },
];

const COMPARISON: Array<{
  label: string;
  free: string | boolean;
  pro: string | boolean;
  team: string | boolean;
}> = [
  { label: 'Token AI / tháng', free: '50.000', pro: '1.000.000', team: 'Không giới hạn' },
  { label: 'Lượt enhance / ngày', free: '15', pro: '300', team: '2.000' },
  { label: 'Model AI hỗ trợ', free: 'Gemini 2.5 Flash', pro: 'Claude, GPT-4o, Gemini Pro', team: 'Tất cả + custom' },
  { label: 'Quality Score 5 chiều', free: true, pro: true, team: true },
  { label: 'Magic Refine', free: true, pro: true, team: true },
  { label: 'BYOK — mang API key riêng', free: false, pro: true, team: true },
  { label: 'Export batch (CSV/JSON)', free: false, pro: true, team: true },
  { label: 'Prompt Chaining', free: 'Cơ bản', pro: 'Không giới hạn', team: 'Không giới hạn' },
  { label: 'Shared workspace', free: false, pro: false, team: true },
  { label: 'Audit log', free: false, pro: false, team: true },
  { label: 'SSO (SAML, OIDC)', free: false, pro: false, team: true },
  { label: 'Priority support', free: false, pro: 'Email', team: '24/7 + SLA' },
];

interface PlanCardConfig {
  key: 'free' | 'pro' | 'team';
  name: string;
  icon: typeof Sparkles;
  plan: 'free' | 'pro' | 'team';
  desc: string;
  cta: string;
  href: string;
  quota: string;
  features: string[];
  highlight: boolean;
}

/**
 * Resolve the price + period for a plan based on the user's currency/cycle
 * choice. Falls back to USD/monthly if the user didn't pick anything yet.
 */
function priceFor(
  planKey: 'free' | 'pro' | 'team',
  currency: Currency,
  cycle: Cycle,
): { price: string; period: string; yearlyLine: string | null } {
  if (planKey === 'free') {
    return { price: '$0', period: 'mãi mãi', yearlyLine: null };
  }
  if (currency === 'vnd') {
    const monthly = PLAN_PRICES_VND[planKey].monthly;
    const yearly = PLAN_PRICES_VND[planKey].yearly;
    if (cycle === 'yearly') {
      const formattedYearly = new Intl.NumberFormat('vi-VN').format(yearly);
      return {
        price: `${formattedYearly} ₫`,
        period: '/năm',
        yearlyLine: `${new Intl.NumberFormat('vi-VN').format(monthly)} ₫ /tháng`,
      };
    }
    return {
      price: `${new Intl.NumberFormat('vi-VN').format(monthly)} ₫`,
      period: '/tháng',
      yearlyLine: `${new Intl.NumberFormat('vi-VN').format(yearly)} ₫ /năm (tiết kiệm 20%)`,
    };
  }
  // USD
  const monthly = PLAN_PRICES_USD[planKey].monthly;
  const yearly = PLAN_PRICES_USD[planKey].yearly;
  if (cycle === 'yearly') {
    return {
      price: `$${yearly}`,
      period: '/năm',
      yearlyLine: `$${monthly}/tháng`,
    };
  }
  return {
    price: `$${monthly}`,
    period: planKey === 'team' ? '/user/tháng' : '/tháng',
    yearlyLine: `$${yearly}/năm (tiết kiệm 20%)`,
  };
}

/**
 * Pick the best available provider for self-checkout on the pricing page.
 *
 * Priority: Stripe → VietQR → PayOS. None configured → return null and
 * let the page render the button as disabled (label: "Liên hệ sales").
 *
 * NOTE: Stripe is intentionally first because the existing
 * /api/billing/payos-checkout route handler does the same priority when
 * building line items. Keeping the order consistent prevents a Stripe-only
 * deploy from accidentally falling back to PayOS.
 */
function bestAvailableProvider(): UpgradeProvider | null {
  if (hasStripe()) return 'stripe';
  if (process.env.ENABLE_VIETQR === 'true') return 'vietqr';
  if (isPayOSConfigured()) return 'payos';
  return null;
}

export default async function PricingPage({
  searchParams,
}: {
  searchParams: Promise<{ currency?: string; cycle?: string }>;
}) {
  const user = await dataGetUser();
  const currentPlan = user ? await getUserPlan(Number(user.id)) : 'free';

  const params = await searchParams;
  const currency: Currency = params.currency === 'vnd' ? 'vnd' : 'usd';
  const cycle: Cycle = params.cycle === 'yearly' ? 'yearly' : 'monthly';

  const provider = bestAvailableProvider();
  const noGateway = provider === null;

  // Trust badges — only show configured subscription gateways. The legacy
  // VNPay/MoMo/SePay badges are intentionally removed here: those gateways
  // are marketplace-only (one-time listings), not subscription billing.
  const trustBadges: Array<{ label: string; sub: string }> = [];
  if (hasStripe()) {
    trustBadges.push({ label: 'Stripe', sub: 'Thẻ quốc tế' });
  }
  if (process.env.ENABLE_VIETQR === 'true') {
    trustBadges.push({ label: 'VietQR', sub: 'QR ngân hàng' });
  }
  if (isPayOSConfigured()) {
    trustBadges.push({ label: 'PayOS', sub: 'QR + ATM' });
  }

  const plans: PlanCardConfig[] = [
    {
      key: 'free',
      name: 'Free',
      icon: Sparkles,
      plan: 'free',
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
      key: 'pro',
      name: 'Pro',
      icon: Crown,
      plan: 'pro',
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
      key: 'team',
      name: 'Team',
      icon: Building,
      plan: 'team',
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

  return (
    <>
      <PricingVisitBeacon />
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="text-center">
          <h1 className="text-4xl font-bold sm:text-5xl">Chọn gói phù hợp với bạn</h1>
          <p className="mt-3 text-muted-foreground">
            Bắt đầu miễn phí. Nâng cấp bất cứ lúc nào. Hủy dễ dàng.
          </p>

          {cycle === 'monthly' ? (
            <div className="mx-auto mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
              <Sparkles className="h-4 w-4" />
              Tiết kiệm <strong className="mx-1">20%</strong>
              khi thanh toán theo năm — áp dụng cho gói Pro
            </div>
          ) : null}
        </div>

        {/* Toggles */}
        <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row sm:items-center sm:gap-6">
          <CurrencyToggle />
          <BillingCycleToggle />
        </div>

        {noGateway ? (
          <p className="mx-auto mt-4 max-w-md text-center text-sm text-amber-700 dark:text-amber-300">
            Chưa có cổng thanh toán nào được cấu hình. Vui lòng liên hệ support@promp-tesseract.app.
          </p>
        ) : null}

        <div className="mt-12 grid gap-10 pt-4 lg:grid-cols-3">
          {plans.map((plan) => {
            const isCurrent = user && currentPlan === plan.plan;
            const price = priceFor(plan.key, currency, cycle);
            const upgradeCurrency = currency as UpgradeCurrency;
            const upgradeCycle = cycle as UpgradeCycle;
            return (
              // Wrapper OUTSIDE the glass card so the absolute-positioned
              // badges (Phổ biến nhất / Gói hiện tại) escape the
              // clip-path: inset(0 round 24px) on .glass. Adding `pt-4`
              // to the grid + a small mb on the badge wrapper gives the
              // badge room to render above the card without being clipped.
              <div key={plan.key} className="relative">
                {/* Badges live in the wrapper, not inside the card */}
                {isCurrent ? (
                  <div className="absolute -top-2 right-4 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow">
                    <CheckCircle2 className="h-3 w-3" />
                    Gói hiện tại
                  </div>
                ) : null}
                {plan.highlight ? (
                  <div className="absolute -top-3 left-1/2 z-10 -translate-x-1/2 inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary-foreground shadow-md">
                    <Crown className="h-3 w-3" />
                    Phổ biến nhất
                  </div>
                ) : null}

                <div
                  className={cn(
                    'glass relative rounded-2xl p-6',
                    plan.highlight
                      ? 'glass-tint-strong border-primary/60 shadow-xl ring-2 ring-primary/30'
                      : 'glass-tint-soft',
                  )}
                >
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
                </div>

                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-4xl font-bold">{price.price}</span>
                  <span className="text-sm text-muted-foreground">{price.period}</span>
                </div>
                {plan.key !== 'free' && price.yearlyLine ? (
                  <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                    hoặc <strong>{price.yearlyLine}</strong>
                  </p>
                ) : null}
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
                    provider={provider ?? 'vietqr'}
                    disabled={noGateway}
                    currency={upgradeCurrency}
                    cycle={upgradeCycle}
                    className="mt-6"
                  />
                )}

                {user && plan.key !== 'free' && !isCurrent ? (
                  <p className="mt-2 text-center text-[11px] text-muted-foreground">
                    Bạn hiện ở gói <strong className="capitalize">{currentPlan}</strong>
                  </p>
                ) : null}
                </div>
              </div>
            );
          })}
        </div>

        {/* Feature-by-feature comparison table */}
        <section className="mt-16">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold sm:text-3xl">So sánh chi tiết tính năng</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Chọn gói phù hợp — đổi hoặc hủy bất cứ lúc nào.
            </p>
          </div>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="text-left">
                  <th className="sticky left-0 z-10 bg-card/60 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Tính năng
                  </th>
                  <th className="px-4 py-3 text-center">
                    <div className="inline-flex flex-col items-center">
                      <Sparkles className="h-4 w-4 text-muted-foreground" />
                      <span className="mt-1 font-semibold">Free</span>
                    </div>
                  </th>
                  <th className="relative px-4 py-3 text-center">
                    <div className="absolute inset-x-2 -top-2 mx-auto inline-flex w-fit items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary-foreground shadow">
                      <Crown className="h-3 w-3" />
                      Phổ biến
                    </div>
                    <div className="inline-flex flex-col items-center">
                      <Crown className="h-4 w-4 text-primary" />
                      <span className="mt-1 font-semibold">Pro</span>
                    </div>
                  </th>
                  <th className="px-4 py-3 text-center">
                    <div className="inline-flex flex-col items-center">
                      <Building className="h-4 w-4 text-muted-foreground" />
                      <span className="mt-1 font-semibold">Team</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON.map((row, idx) => (
                  <tr
                    key={row.label}
                    className={idx % 2 === 0 ? 'bg-card/30' : 'bg-card/10'}
                  >
                    <td className="sticky left-0 z-10 bg-inherit px-4 py-3 text-sm font-medium text-foreground">
                      {row.label}
                    </td>
                    <CellValue value={row.free} />
                    <CellValue value={row.pro} highlight />
                    <CellValue value={row.team} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Trust badges — only show configured subscription gateways */}
        {trustBadges.length > 0 ? (
          <div className="mt-12 rounded-2xl border border-border bg-card/30 p-6">
            <p className="text-center text-xs uppercase tracking-wider text-muted-foreground">
              Thanh toán an toàn qua
            </p>
            <div
              className={cn(
                'mt-4 grid gap-3',
                trustBadges.length === 1 && 'grid-cols-1 max-w-xs mx-auto',
                trustBadges.length === 2 && 'grid-cols-2 max-w-md mx-auto',
                trustBadges.length >= 3 && 'grid-cols-2 sm:grid-cols-3',
              )}
            >
              {trustBadges.map((b) => (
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
        ) : null}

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

function CellValue({ value, highlight = false }: { value: string | boolean; highlight?: boolean }) {
  if (value === true) {
    return (
      <td className={cn('px-4 py-3 text-center', highlight && 'bg-primary/5')}>
        <Check className="mx-auto h-4 w-4 text-emerald-500" />
      </td>
    );
  }
  if (value === false) {
    return (
      <td className={cn('px-4 py-3 text-center', highlight && 'bg-primary/5')}>
        <X className="mx-auto h-4 w-4 text-muted-foreground/50" />
      </td>
    );
  }
  return (
    <td className={cn('px-4 py-3 text-center text-sm', highlight && 'bg-primary/5')}>
      {value}
    </td>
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
