import { cookies } from 'next/headers';
import { Zap, ShieldCheck, Globe } from 'lucide-react';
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
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-secondary/50 px-3 py-1 text-xs text-muted-foreground">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
            </span>
            {t('common.tryFree')} · {t('auth.signin')}
          </div>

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

          {/* Variant A drops the sample CTAs entirely (no <HeroTryItCTA /> here);
              B reuses them; C shows a quality-score showcase. */}
          {variant === 'B' ? <HeroTryItCTA /> : <HeroVariant variant={variant} />}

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
          </div>
        </div>
      </div>
    </section>
  );
}