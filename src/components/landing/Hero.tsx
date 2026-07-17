import { cookies } from 'next/headers';
import { Zap, ShieldCheck, Globe, Sparkles, CreditCard } from 'lucide-react';
import { HeroTryItCTA } from './HeroTryItCTA';
import { HeroVariant } from './HeroVariant';
import { AB_COOKIE, AB_VARIANTS, isAbVariant } from '@/lib/ab';
import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function Hero() {
  // Server-side read of variant cookie (set by middleware on first visit).
  // Falls back to a random pick if cookie is missing (e.g. middleware skipped).
  const cookieStore = await cookies();
  const cookieVal = cookieStore.get(AB_COOKIE)?.value;
  let variant: (typeof AB_VARIANTS)[number];
  if (isAbVariant(cookieVal)) {
    variant = cookieVal;
  } else {
    variant = AB_VARIANTS[Math.floor(Math.random() * AB_VARIANTS.length)];
  }
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const brands = 'Claude, ChatGPT hay Gemini';

  return (
    <section className="relative overflow-hidden border-b border-border/40">
      {/* Decorative gradient blur */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-32 left-1/2 -z-10 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-purple-500/30 via-pink-500/20 to-amber-500/20 blur-3xl"
      />

      <div className="mx-auto max-w-6xl px-4 py-20 sm:py-28">
        <div className="mx-auto max-w-3xl text-center">
          {/* Top status pill */}
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            {t('common.tryFree')} · {t('auth.signin')}
          </div>

          {/* Social proof — under the badge, above the headline */}
          <p className="mb-4 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground sm:text-sm">
            <Sparkles className="h-3.5 w-3.5 text-amber-500" />
            {/* TODO: replace 2,000+ with real monthly active user count when analytics lands */}
            <span>{t('hero.badge')}</span>
          </p>

          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
            {t('hero.line1')}<br />
            <span className="text-gradient">{t('hero.line2')}</span>
          </h1>

          <p className="mt-6 text-balance text-lg text-muted-foreground sm:text-xl">
            {t('hero.subtitleFull').replace('{brands}', brands).split(brands).map((part, i, arr) => (
              <span key={i}>
                {part}
                {i < arr.length - 1 && <strong>{brands}</strong>}
              </span>
            ))}
          </p>

          {/* Primary + secondary CTAs (action-oriented labels) */}
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a
              href="#enhance-workspace"
              onClick={(e) => {
                e.preventDefault();
                document
                  .getElementById('enhance-workspace')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Zap className="h-4 w-4" />
              {t('hero.cta.primary')}
            </a>
            <a
              href="#how"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border bg-card/60 px-6 py-3 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-card/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('hero.cta.secondary')}
            </a>
          </div>

          {/* Variant A drops the sample CTAs entirely (no <HeroTryItCTA /> here);
              B reuses them; C shows a quality-score showcase. */}
          {variant === 'B' ? <HeroTryItCTA /> : <HeroVariant variant={variant} />}

          {/* Trust signals row */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-amber-500" />
              {t('hero.feature1')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-sky-500" />
              {t('hero.feature2')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              {t('hero.feature3')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-purple-500" />
              {t('hero.trust1')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="h-4 w-4 text-pink-500" />
              {t('hero.trust2')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="text-base leading-none">🇻🇳</span>
              {t('hero.trust3')}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}