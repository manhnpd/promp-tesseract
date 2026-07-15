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
  Users,
  Hash,
  Lock,
  ArrowRight,
  ShieldCheck,
  Crown,
  ListChecks,
  FlaskConical,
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
 * Fullscreen modal-style detail view. Visually mimics the Noddle
 * Deck template card: dark gradient bg, content centered (max-w-5xl),
 * fixed-position with backdrop blur.
 *
 * ESC closes. Click outside (backdrop) closes. The X button closes
 * explicitly.
 */
export function TemplateDetailModal({ template, related, stats, authState }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  // ESC to close
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') close();
    }
    window.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden'; // prevent body scroll
    return () => {
      window.removeEventListener('keydown', onKey);
      document.documentElement.style.overflow = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function close() {
    // If we have history, go back; otherwise push /templates (e.g. when
    // user landed on this URL directly).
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
    // PRO-only: free / anonymous users should never reach this — the
    // button itself is replaced with a "Sign in" or "Upgrade" CTA in
    // the render below. Defensive guard anyway.
    if (authState !== 'pro') return;
    addRecentlyUsed(template.id);
    router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
  }

  const categoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === template.category);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm"
      onClick={(e) => {
        // Click on backdrop (not modal content) closes
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={dialogRef}
        className="relative mx-auto my-6 max-w-5xl overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-indigo-950 via-purple-950 to-slate-950 text-foreground shadow-2xl"
      >
        {/* Top bar — breadcrumb + close */}
        <header className="flex items-center justify-between gap-3 px-6 pt-5">
          <Link
            href="/templates"
            className="text-xs uppercase tracking-widest text-white/60 transition hover:text-white"
          >
            PROMPTS <span className="px-1 text-white/30">›</span> {categoryMeta?.name?.toUpperCase() ?? template.category.toUpperCase()}
          </Link>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={close}
              aria-label="Chia sẻ"
              className="grid h-8 w-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <Users className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="grid h-8 w-8 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Hero — badges, title, description, meta row */}
        <section className="px-6 pt-6">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {template.framework ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-400/30 bg-violet-500/20 px-2.5 py-1 font-semibold text-violet-200">
                <Sparkles className="h-3 w-3" /> {template.framework.toUpperCase()}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200">
              <Crown className="h-3 w-3" /> intermediate
            </span>
            <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-amber-300/40 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-200">
              <Lock className="h-3 w-3" /> LOCKED PREVIEW
            </span>
          </div>

          <h1
            id="tpl-title"
            className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl"
          >
            {template.title}
          </h1>
          <p className="mt-3 max-w-3xl text-base leading-relaxed text-white/70">
            {template.blurb}
          </p>

          {/* Meta row */}
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-white/60">
            <span className="inline-flex items-center gap-1.5">
              <Hash className="h-3.5 w-3.5" /> {stats.tokens} tokens
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Timer className="h-3.5 w-3.5" /> ~{Math.max(8, Math.round(stats.tokens / 60))}s generation
            </span>
            {template.framework ? (
              <span className="inline-flex items-center gap-1.5">
                <FlaskConical className="h-3.5 w-3.5" /> Optimized for{' '}
                {template.framework === 'costar'
                  ? 'Claude'
                  : template.framework === 'crispe'
                    ? 'GPT-4'
                    : 'Gemini'}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" /> Battle-tested
            </span>
          </div>
        </section>

        {/* Stats row — 4 cards */}
        <section className="grid grid-cols-2 gap-3 px-6 pt-6 sm:grid-cols-4">
          <StatCard
            icon={<Star className="h-4 w-4" />}
            value="—"
            label="rating"
            iconColor="text-amber-300"
          />
          <StatCard
            icon={<Code2 className="h-4 w-4" />}
            value={String(stats.variables)}
            label="variables"
            iconColor="text-cyan-300"
          />
          <StatCard
            icon={<ListChecks className="h-4 w-4" />}
            value={String(stats.characters)}
            label="characters"
            iconColor="text-emerald-300"
          />
          <StatCard
            icon={<Hash className="h-4 w-4" />}
            value={String(stats.tokens)}
            label="input tokens"
            iconColor="text-fuchsia-300"
          />
        </section>

        {/* Tested with */}
        <section className="px-6 pt-6">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
            Đã test với
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {stats.testedWith.map((m) => (
              <span
                key={m.name}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm',
                  m.available
                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-400/30 bg-rose-500/15 text-rose-200',
                )}
              >
                {m.available ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <X className="h-3.5 w-3.5" />
                )}
                {m.name}
              </span>
            ))}
          </div>
        </section>

        {/* Main body — 2-column with right rail */}
        <div className="grid gap-6 px-6 pb-6 pt-6 lg:grid-cols-[1fr_280px]">
          <div className="space-y-5">
            {/* Prompt preview (collapsed by default — locked) */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                Prompt
              </p>
              <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-white/80">
                {showPrompt ? template.prompt : obfuscatePrompt(template.prompt)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPrompt((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  {showPrompt ? 'Ẩn prompt' : 'Xem thử prompt'}
                </button>
                <button
                  type="button"
                  onClick={copy}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-white/80 hover:bg-white/10"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-300" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'Đã copy' : 'Copy prompt'}
                </button>
              </div>
            </div>

            {/* Your review */}
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                Đánh giá của bạn
              </p>
              <p className="mt-2 text-sm text-white/70">
                Đăng nhập để đánh giá prompt này và giúp người khác tìm được
                prompt tốt nhất.
              </p>
              <Link
                href={`/login?next=/templates/${template.id}`}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/90 hover:bg-white/10"
              >
                Đăng nhập để đánh giá
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Try it instantly — CTA changes per authState */}
            <div className="rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-500/10 to-fuchsia-500/10 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                {authState === 'pro' ? 'Dùng ngay' : 'Mở khoá với PRO'}
              </p>
              {authState === 'pro' ? (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Mở khoá prompt đầy đủ và gửi thẳng vào Playgroud.
                  </p>
                  <button
                    type="button"
                    onClick={use}
                    className="mt-3 inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Dùng ngay
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </>
              ) : authState === 'anonymous' ? (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Đăng nhập để mở khoá prompt và gửi thẳng vào Playgroud.
                  </p>
                  <Link
                    href={`/login?next=/templates/${template.id}`}
                    className="mt-3 inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Đăng nhập để dùng
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-2 text-sm text-white/80">
                    Templates chỉ dành cho gói <strong className="text-white">PRO</strong>.
                    Nâng cấp để mở khoá prompt đầy đủ và dùng trong Playgroud.
                  </p>
                  <Link
                    href="/pricing"
                    className="mt-3 inline-flex items-center gap-2 rounded-md bg-white/10 px-4 py-2 text-sm font-semibold text-white hover:bg-white/15"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Nâng cấp PRO
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              )}
            </div>

            {/* Related templates */}
            {related.length > 0 ? (
              <div>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-white/50">
                  Template cùng chủ đề
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {related.map((t) => (
                    <Link
                      key={t.id}
                      href={`/templates/${t.id}`}
                      className="group flex flex-col gap-1 rounded-xl border border-white/10 bg-white/5 p-3 transition hover:border-white/20 hover:bg-white/10"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="line-clamp-2 text-sm font-semibold text-white">
                          {t.title}
                        </span>
                        {t.framework ? (
                          <span className="shrink-0 rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wide text-white/70">
                            {t.framework}
                          </span>
                        ) : null}
                      </div>
                      <p className="line-clamp-2 text-xs text-white/60">{t.blurb}</p>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right rail — PRO CTA */}
          <aside className="space-y-4">
            <div className="relative overflow-hidden rounded-2xl border border-violet-300/30 bg-gradient-to-br from-violet-600/40 via-fuchsia-600/40 to-pink-500/40 p-5 text-white">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-violet-400 via-fuchsia-400 to-pink-400" />
              <p className="text-[10px] font-bold uppercase tracking-widest text-white/80">
                Premium prompt
              </p>
              <h3 className="mt-2 text-2xl font-bold">
                Included <span className="text-base font-medium text-white/80">với PRO</span>
              </h3>
              <p className="mt-1 text-xs text-white/80">
                Mọi premium prompt đã mở khoá khi bạn đăng ký.
              </p>
              <Link
                href="/pricing"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-white/95 px-3 py-2 text-sm font-bold text-violet-700 hover:bg-white"
              >
                <Sparkles className="h-4 w-4" />
                Mở khoá với PRO
              </Link>
              <Link
                href="/pricing"
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
              >
                <Lock className="h-3.5 w-3.5" />
                Playground đã khoá
              </Link>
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

            <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/50">
                Biên soạn bởi
              </p>
              <div className="mt-3 flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-sm font-bold text-white">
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
              <Link
                href="/templates?tag=editorial"
                className="mt-3 inline-flex items-center gap-1 text-xs text-violet-200 hover:underline"
              >
                Xem thêm bộ sưu tập
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  value,
  label,
  iconColor,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
  iconColor: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-3">
      <div className={cn('flex items-center gap-1.5', iconColor)}>
        {icon}
        <span className="text-xl font-bold text-white">{value}</span>
      </div>
      <p className="mt-1 text-[11px] text-white/60">{label}</p>
    </div>
  );
}

/**
 * Replace the inner part of the prompt with bullet characters so the
 * preview teases structure without revealing the full text. Locks the
 * "view full" affordance behind a click.
 */
function obfuscatePrompt(text: string): string {
  if (text.length <= 80) return text;
  return text.slice(0, 60) + ' ••• ' + text.slice(-20);
}
