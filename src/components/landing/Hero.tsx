import { cookies } from 'next/headers';
import { Sparkles, Zap, ShieldCheck, Globe } from 'lucide-react';
import { HeroTryItCTA } from './HeroTryItCTA';
import { HeroVariant } from './HeroVariant';
import { AB_COOKIE, AB_VARIANTS, isAbVariant } from '@/lib/ab';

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
            Miễn phí · Không cần đăng nhập
          </div>

          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl">
            Từ prompt sơ sài —<br />
            <span className="text-gradient">thành prompt xuất sắc</span>
          </h1>

          <p className="mt-6 text-balance text-lg text-muted-foreground sm:text-xl">
            Paste prompt ngắn gọn của bạn, AI sẽ phân tích, tái cấu trúc và viết lại
            thành prompt chi tiết, sẵn sàng cho <strong>Claude</strong>,{' '}
            <strong>ChatGPT</strong> hay <strong>Gemini</strong>. Giải thích từng
            thay đổi để bạn học cách viết prompt tốt hơn.
          </p>

          {/* Variant A drops the sample CTAs entirely (no <HeroTryItCTA /> here);
              B reuses them; C shows a quality-score showcase. */}
          {variant === 'B' ? <HeroTryItCTA /> : <HeroVariant variant={variant} />}

          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-amber-500" />
              Kết quả trong 5 giây
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="h-4 w-4 text-sky-500" />
              Tiếng Việt + English
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              Bảo mật prompt của bạn
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}