'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  Copy,
  Check,
  Sparkles,
  Star,
  Code2,
  Timer,
  Hash,
  Lock,
  ArrowRight,
  ShieldCheck,
  Crown,
  ListChecks,
  FlaskConical,
  Wand2,
} from 'lucide-react';
import type { Template } from '@/data/templates';
import { TEMPLATE_CATEGORIES } from '@/data/templates';
import { addRecentlyUsed } from '@/app/templates/[id]/recently-used';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface Stats {
  tokens: number;
  variables: number;
  characters: number;
  testedWith: Array<{ name: string; available: boolean }>;
}

type AuthState = 'anonymous' | 'free' | 'pro';

interface Props {
  template: Template;
  related: Template[];
  stats: Stats;
  authState: AuthState;
}

/**
 * Animated template detail modal. Heavy use of pure-CSS animations
 * (Tailwind keyframes + a few custom ones below) so the modal is
 * snappy on first paint — no extra runtime deps.
 */
export function TemplateDetailModal({ template, related, stats, authState }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const [confetti, setConfetti] = useState<Array<{ x: number; y: number; c: string; r: number }>>([]);
  const [used, setUsed] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // ESC to close + lock body scroll
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/templates');
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(template.prompt);
      setCopied(true);
      toast.success('Đã copy prompt vào clipboard');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Không thể copy — vui lòng copy thủ công');
    }
  }

  function use() {
    if (authState !== 'pro') return;
    addRecentlyUsed(template.id);
    // Particle burst (decorative, client-side)
    const colors = ['#a78bfa', '#f472b6', '#60a5fa', '#fbbf24', '#34d399'];
    setConfetti(
      Array.from({ length: 24 }, () => ({
        x: 50 + (Math.random() - 0.5) * 80,
        y: 0,
        c: colors[Math.floor(Math.random() * colors.length)] ?? '#a78bfa',
        r: Math.random() * 360,
      })),
    );
    setUsed(true);
    setTimeout(() => {
      router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
    }, 700);
  }

  const categoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === template.category);
  const frameworkLabel =
    template.framework === 'costar'
      ? 'CO-STAR'
      : template.framework === 'crispe'
        ? 'CRISPE'
        : template.framework === 'risen'
          ? 'RISEN'
          : template.framework === 'ape'
            ? 'APE'
            : 'GENERAL';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-title"
      className="fixed inset-0 z-50 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      style={{
        // Stacked gradient backdrop — radial glows animate slowly.
        background:
          'radial-gradient(at 20% 0%, rgba(139,92,246,0.35), transparent 50%), radial-gradient(at 80% 0%, rgba(236,72,153,0.30), transparent 50%), radial-gradient(at 50% 100%, rgba(14,165,233,0.30), transparent 50%), #0b0a18',
        backgroundSize: '200% 200%',
        animation: 'modalBgDrift 22s ease-in-out infinite',
      }}
    >
      <ConfettiBurst particles={confetti} />

      <div
        ref={dialogRef}
        className="relative mx-auto my-6 max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-slate-950/85 text-foreground shadow-[0_30px_120px_-20px_rgba(0,0,0,0.6)] backdrop-blur-xl animate-modalIn"
      >
        {/* Floating background orbs inside the card */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-24 -left-16 h-64 w-64 rounded-full bg-violet-500/30 blur-3xl animate-floatA" />
          <div className="absolute -top-32 right-0 h-72 w-72 rounded-full bg-fuchsia-500/25 blur-3xl animate-floatB" />
          <div className="absolute bottom-0 left-1/3 h-72 w-72 rounded-full bg-sky-500/25 blur-3xl animate-floatC" />
        </div>

        {/* Top bar — breadcrumb + actions */}
        <header className="relative z-10 flex items-center justify-between gap-3 px-6 pt-5">
          <Link
            href="/templates"
            className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-white/60 transition hover:border-white/20 hover:bg-white/10 hover:text-white"
          >
            TEMPLATES <span className="px-1 text-white/30">›</span>{' '}
            {categoryMeta?.name?.toUpperCase() ?? template.category.toUpperCase()}
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="group grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5 text-white/60 transition hover:rotate-90 hover:border-white/20 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4 transition-transform duration-300" />
            </button>
          </div>
        </header>

        {/* Hero */}
        <section className="relative z-10 px-6 pt-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold',
                authState === 'pro'
                  ? 'border-emerald-400/30 bg-emerald-500/20 text-emerald-200'
                  : 'border-amber-400/30 bg-amber-500/15 text-amber-200',
              )}
            >
              {authState === 'pro' ? (
                <>
                  <Check className="h-3 w-3" /> ĐÃ MỞ KHOÁ
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3" /> CẦN PRO
                </>
              )}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-500/20 px-2.5 py-1 font-semibold text-violet-200">
              <Sparkles className="h-3 w-3" /> {frameworkLabel}
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 font-semibold text-cyan-200">
              <Crown className="h-3 w-3" /> premium
            </span>
          </div>

          <h1
            id="tpl-title"
            className="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl"
          >
            <StaggeredText text={template.title} />
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-white/70">
            {template.blurb}
          </p>

          {/* Meta row */}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5" />{' '}
              <CountUp value={stats.tokens} /> tokens
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" /> ~{Math.max(8, Math.round(stats.tokens / 60))}s
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="h-3.5 w-3.5" />{' '}
              {template.framework === 'costar'
                ? 'Claude'
                : template.framework === 'crispe'
                  ? 'GPT-4'
                  : 'Gemini'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Battle-tested
            </span>
          </div>
        </section>

        {/* Stats row — count-up animation */}
        <section className="relative z-10 grid grid-cols-2 gap-3 px-6 pt-6 sm:grid-cols-4">
          <StatCard
            icon={<Star className="h-4 w-4" />}
            value="—"
            label="rating"
            iconColor="text-amber-300"
            delay={0}
          />
          <StatCard
            icon={<Code2 className="h-4 w-4" />}
            value={String(stats.variables)}
            label="variables"
            iconColor="text-cyan-300"
            delay={80}
          />
          <StatCard
            icon={<ListChecks className="h-4 w-4" />}
            value={String(stats.characters)}
            label="characters"
            iconColor="text-emerald-300"
            delay={160}
          />
          <StatCard
            icon={<Hash className="h-4 w-4" />}
            value={String(stats.tokens)}
            label="input tokens"
            iconColor="text-fuchsia-300"
            delay={240}
          />
        </section>

        {/* Main body — 2-column */}
        <div className="relative z-10 grid gap-6 px-6 pb-6 pt-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-5">
            {/* Prompt preview — terminal-style */}
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-inner">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                  Prompt
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/70" />
                </div>
              </div>
              <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-white/5 bg-black/40 p-4 font-mono text-[12px] leading-relaxed text-emerald-100/90">
                {showPrompt ? template.prompt : obfuscatePrompt(template.prompt)}
              </pre>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrompt((v) => !v)}
                  className="group inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 transition hover:scale-105 hover:border-white/25 hover:bg-white/10 active:scale-95"
                >
                  {showPrompt ? (
                    'Ẩn prompt'
                  ) : (
                    <>
                      <Wand2 className="h-3.5 w-3.5 transition-transform group-hover:rotate-12" />
                      Xem thử prompt
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={copy}
                  className={cn(
                    'group inline-flex items-center gap-1.5 rounded-md border bg-white/5 px-3 py-1.5 text-xs transition hover:scale-105 active:scale-95',
                    copied
                      ? 'border-emerald-300/40 text-emerald-200'
                      : 'border-white/15 text-white/80 hover:border-white/25 hover:bg-white/10',
                  )}
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Đã copy
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 transition-transform group-hover:scale-110" />
                      Copy prompt
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Your review */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-white/20">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                Đánh giá của bạn
              </p>
              <p className="mt-2 text-sm text-white/70">
                Đăng nhập để đánh giá prompt này và giúp người khác tìm được
                prompt tốt nhất.
              </p>
              <Link
                href={`/login?next=/templates/${template.id}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/90 transition hover:scale-105 hover:border-white/25 hover:bg-white/10 active:scale-95"
              >
                Đăng nhập để đánh giá
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Try it instantly — CTA changes per authState */}
            <div
              className={cn(
                'relative overflow-hidden rounded-2xl p-5',
                authState === 'pro'
                  ? 'border border-emerald-400/30 bg-gradient-to-br from-emerald-500/15 to-cyan-500/15'
                  : 'border border-violet-400/30 bg-gradient-to-br from-violet-500/15 to-fuchsia-500/15',
              )}
            >
              {/* Subtle scan line */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent animate-scanLine" />

              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                {authState === 'pro' ? 'Dùng ngay' : authState === 'anonymous' ? 'Đăng nhập để dùng' : 'Mở khoá với PRO'}
              </p>

              {authState === 'pro' ? (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Mở khoá prompt đầy đủ và gửi thẳng vào workspace.
                  </p>
                  <button
                    type="button"
                    onClick={use}
                    disabled={used}
                    className={cn(
                      'group mt-3 inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-all',
                      used
                        ? 'bg-emerald-500/40 text-emerald-100'
                        : 'bg-white/10 text-white hover:scale-105 hover:bg-white/15 active:scale-95',
                    )}
                  >
                    {used ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Đã mở khoá — đang chuyển…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5 transition-transform group-hover:rotate-12" />
                        Dùng ngay
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </>
                    )}
                  </button>
                </>
              ) : authState === 'anonymous' ? (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Đăng nhập để mở khoá prompt và gửi thẳng vào workspace.
                  </p>
                  <Link
                    href={`/login?next=/templates/${template.id}`}
                    className="group mt-3 inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:scale-105 hover:bg-white/15 active:scale-95"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Đăng nhập để dùng
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Templates chỉ dành cho gói <strong className="text-white">PRO</strong>.
                    Nâng cấp để mở khoá prompt đầy đủ và dùng trong workspace.
                  </p>
                  <Link
                    href="/pricing"
                    className="group mt-3 inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white transition hover:scale-105 hover:bg-white/15 active:scale-95"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Nâng cấp PRO
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </>
              )}
            </div>

            {/* Related */}
            {related.length > 0 ? (
              <div>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-white/50">
                  Template cùng chủ đề
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {related.map((t, i) => (
                    <RelatedCard key={t.id} template={t} index={i} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right rail — PRO CTA with rotating conic border */}
          <aside className="space-y-4">
            <ProCard
              authState={authState}
              templateId={template.id}
            />
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 transition hover:border-white/20">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                Biên soạn bởi
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-bold text-white shadow-lg">
                  PT
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">PrompTesseract Studio</p>
                  <p className="text-[11px] text-white/60">Editorial team</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-white/60">
                Hand-tuned bởi editorial team + battle-tested trên workflows
                thật.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Animations — injected as a style tag so we don't pollute globals.css. */}
      <style jsx global>{`
        @keyframes modalBgDrift {
          0%, 100% { background-position: 0% 0%, 100% 0%, 50% 100%; }
          50% { background-position: 100% 50%, 0% 100%, 50% 0%; }
        }
        @keyframes modalIn {
          0% { opacity: 0; transform: scale(0.96) translateY(8px); filter: blur(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); filter: blur(0); }
        }
        @keyframes floatA {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(40px, 30px) scale(1.1); }
        }
        @keyframes floatB {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-30px, 40px) scale(1.05); }
        }
        @keyframes floatC {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(20px, -20px) scale(1.08); }
        }
        @keyframes scanLine {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(100%); }
        }
        @keyframes proBorderSpin {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
        @keyframes staggerIn {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes statPop {
          0% { opacity: 0; transform: scale(0.92) translateY(8px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes confetti {
          0% { transform: translate(0, 0) rotate(0deg); opacity: 1; }
          100% { transform: translate(var(--dx, 0), var(--dy, 200px)) rotate(var(--r, 360deg)); opacity: 0; }
        }
        @keyframes cardIn {
          0% { opacity: 0; transform: translateY(8px) rotateX(8deg); }
          100% { opacity: 1; transform: translateY(0) rotateX(0); }
        }
        .animate-modalIn { animation: modalIn 320ms cubic-bezier(0.22, 1, 0.36, 1); }
        .animate-floatA { animation: floatA 14s ease-in-out infinite; }
        .animate-floatB { animation: floatB 18s ease-in-out infinite; }
        .animate-floatC { animation: floatC 22s ease-in-out infinite; }
        .animate-scanLine { animation: scanLine 2.5s linear infinite; }
        .animate-proBorderSpin { animation: proBorderSpin 4s linear infinite; }
        .animate-cardIn { animation: cardIn 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Subcomponents                                                        */
/* ------------------------------------------------------------------ */

function StatCard({
  icon,
  value,
  label,
  iconColor,
  delay,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  iconColor: string;
  delay: number;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border border-white/10 bg-white/5 p-3 backdrop-blur-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.07]',
      )}
      style={{
        animation: `statPop 420ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms backwards`,
      }}
    >
      <div className={cn('flex items-center gap-1.5', iconColor)}>
        {icon}
        <span className="text-xl font-bold text-white tabular-nums">{value}</span>
      </div>
      <p className="mt-1 text-[11px] text-white/60">{label}</p>
    </div>
  );
}

function RelatedCard({ template, index }: { template: Template; index: number }) {
  return (
    <Link
      href={`/templates/${template.id}`}
      className="group flex flex-col gap-1 rounded-xl border border-white/10 bg-white/5 p-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.08] hover:shadow-[0_8px_30px_-10px_rgba(167,139,250,0.4)]"
      style={{ animation: `cardIn 400ms cubic-bezier(0.22, 1, 0.36, 1) ${index * 60 + 200}ms backwards` }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-sm font-semibold text-white transition group-hover:text-violet-200">
          {template.title}
        </span>
        {template.framework ? (
          <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wide text-white/70">
            {template.framework}
          </span>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs text-white/60">{template.blurb}</p>
    </Link>
  );
}

function ProCard({
  authState,
  templateId,
}: {
  authState: AuthState;
  templateId: string;
}) {
  const isPro = authState === 'pro';
  return (
    <div className="relative">
      {/* Rotating conic-gradient border — only visible to non-PRO users */}
      {!isPro ? (
        <div
          className="absolute -inset-px rounded-2xl opacity-80"
          style={{
            background:
              'conic-gradient(from var(--angle, 0deg), #a78bfa, #f472b6, #fbbf24, #34d399, #60a5fa, #a78bfa)',
            animation: 'spin 6s linear infinite',
          }}
        />
      ) : null}
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl p-5 text-white',
          isPro
            ? 'border border-emerald-300/30 bg-gradient-to-br from-emerald-500/20 to-cyan-500/20'
            : 'bg-gradient-to-br from-violet-600/40 via-fuchsia-600/40 to-pink-500/40',
        )}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400" />
        <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
          Premium prompt
        </p>
        <h3 className="mt-2 text-2xl font-bold">
          {isPro ? 'Đã mở khoá' : 'Mở khoá'}{' '}
          <span className="text-base font-medium text-white/80">với PRO</span>
        </h3>
        <p className="mt-1 text-xs text-white/80">
          {isPro
            ? 'Bạn có thể dùng template này ngay.'
            : 'Templates chỉ dành cho gói PRO. Nâng cấp để mở khoá.'}
        </p>
        {!isPro ? (
          <Link
            href={`/pricing?from=tpl-${templateId}`}
            className="group mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white/95 px-3 py-2 text-sm font-bold text-violet-700 transition hover:bg-white active:scale-95"
          >
            <Sparkles className="h-4 w-4 transition-transform group-hover:rotate-12" />
            Mở khoá với PRO
          </Link>
        ) : null}
        <ul className="mt-3 space-y-1.5 text-xs text-white/80">
          <li className="flex items-center gap-1.5">
            <Check className="h-3 w-3 text-emerald-300" /> Đã test qua nhiều model
          </li>
          <li className="flex items-center gap-1.5">
            <Check className="h-3 w-3 text-emerald-300" /> Cập nhật khi cải thiện
          </li>
          <li className="flex items-center gap-1.5">
            <Check className="h-3 w-3 text-emerald-300" /> Lưu favorites, sync CLI
          </li>
        </ul>
      </div>
    </div>
  );
}

function ConfettiBurst({
  particles,
}: {
  particles: Array<{ x: number; y: number; c: string; r: number }>;
}) {
  if (particles.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] grid place-items-center">
      {particles.map((p, i) => (
        <span
          key={i}
          className="absolute h-2 w-2 rounded-sm"
          style={{
            left: `${p.x}%`,
            top: `${50 + p.y}%`,
            background: p.c,
            transform: `rotate(${p.r}deg)`,
            // @ts-expect-error custom CSS variables
            '--dx': `${(Math.random() - 0.5) * 600}px`,
            '--dy': `${-200 - Math.random() * 300}px`,
            '--r': `${360 + (Math.random() - 0.5) * 720}deg`,
            animation: `confetti 1.2s cubic-bezier(0.22, 1, 0.36, 1) forwards`,
          }}
        />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Tiny atoms                                                            */
/* ------------------------------------------------------------------ */

/**
 * Animate a string with per-character stagger fade-in. Stays
 * server-renderable (the markup is just <span> nodes; the animation
 * starts on mount via CSS).
 */
function StaggeredText({ text }: { text: string }) {
  return (
    <span aria-label={text}>
      {Array.from(text).map((ch, i) => (
        <span
          key={i}
          className="inline-block"
          style={{
            animation: `staggerIn 320ms cubic-bezier(0.22, 1, 0.36, 1) ${
              i * 18
            }ms backwards`,
            whiteSpace: ch === ' ' ? 'pre' : 'normal',
          }}
        >
          {ch}
        </span>
      ))}
    </span>
  );
}

/** Count-up animation from 0 to `value`, 600ms. */
function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const dur = 600;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(eased * value));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <span className="tabular-nums">{display.toLocaleString('vi-VN')}</span>;
}

/** Replace the inner part of the prompt with bullet characters so the
 * preview teases structure without revealing the full text. */
function obfuscatePrompt(text: string): string {
  if (text.length <= 80) return text;
  return text.slice(0, 60) + ' ••• ' + text.slice(-20);
}
