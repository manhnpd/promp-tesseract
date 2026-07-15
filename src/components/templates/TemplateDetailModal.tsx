'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  Copy,
  Check,
  Sparkles,
  Timer,
  Hash,
  Lock,
  ArrowRight,
  ShieldCheck,
  Crown,
  ArrowUpRight,
  Code2,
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
 * Documentation-style template detail modal. Two-column layout:
 *   - LEFT (scrollable): hero + numbered sections (01 Prompt, 02
 *     Variables, 03 Related)
 *   - RIGHT (sticky): metadata sidebar with stats + tested-with + PRO CTA
 *
 * Tone is editorial / "Stripe docs meets Linear changelog" — much
 * quieter than the previous Noddle-Deck-style + animated redesign,
 * with a smaller motion budget (one fade-up on mount, no per-char
 * stagger or count-up).
 */
export function TemplateDetailModal({ template, related, stats, authState }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(true);
  const dialogRef = useRef<HTMLDivElement>(null);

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
    router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
  }

  const categoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === template.category);
  const variables = extractVariables(template.prompt);
  const isPro = authState === 'pro';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-title"
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/95"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      {/* Top sticky bar — like a doc header */}
      <div className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Link
            href="/templates"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-white/60 transition hover:text-white"
          >
            <span aria-hidden>←</span>
            TEMPLATES
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-[10px] text-white/40 sm:inline">
              {categoryMeta?.name} · {template.framework?.toUpperCase() ?? 'GENERAL'}
            </span>
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="grid h-8 w-8 place-items-center rounded-md text-white/40 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Document body — 2-column on lg, stacked on mobile */}
      <div
        ref={dialogRef}
        className="mx-auto my-8 max-w-6xl overflow-hidden rounded-2xl border border-white/10 bg-slate-900/85 text-foreground shadow-2xl backdrop-blur-sm animate-docIn"
      >
        <div className="grid lg:grid-cols-[1fr_300px]">
          {/* LEFT — main content */}
          <main className="px-6 py-8 sm:px-10 sm:py-12">
            {/* Hero — single line, big serif-style title */}
            <header>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {isPro ? (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">
                    <Check className="h-3 w-3" /> Đã mở khoá
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-amber-200">
                    <Lock className="h-3 w-3" /> PRO
                  </span>
                )}
                {template.framework ? (
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-white/60">
                    {template.framework}
                  </span>
                ) : null}
                {categoryMeta ? (
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-white/60">
                    {categoryMeta.icon} {categoryMeta.name}
                  </span>
                ) : null}
              </div>

              <h1
                id="tpl-title"
                className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl"
              >
                {template.title}
              </h1>
              <p className="mt-3 max-w-2xl text-base leading-relaxed text-white/60">
                {template.blurb}
              </p>

              {/* Primary actions inline */}
              <div className="mt-6 flex flex-wrap items-center gap-2">
                {isPro ? (
                  <button
                    type="button"
                    onClick={use}
                    className="group inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:scale-[1.02] active:scale-95"
                  >
                    <Sparkles className="h-4 w-4 transition-transform group-hover:rotate-12" />
                    Dùng ngay
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ) : authState === 'anonymous' ? (
                  <Link
                    href={`/login?next=/templates/${template.id}`}
                    className="group inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:scale-[1.02] active:scale-95"
                  >
                    <Lock className="h-4 w-4" />
                    Đăng nhập để dùng
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                ) : (
                  <Link
                    href="/pricing"
                    className="group inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 transition hover:scale-[1.02] active:scale-95"
                  >
                    <Lock className="h-4 w-4" />
                    Nâng cấp PRO
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                )}
                <button
                  type="button"
                  onClick={copy}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm transition',
                    copied
                      ? 'border-emerald-300/40 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/15 bg-white/5 text-white/80 hover:border-white/30 hover:bg-white/10',
                  )}
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4" />
                      Đã copy
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      Copy prompt
                    </>
                  )}
                </button>
              </div>
            </header>

            {/* SECTION 01 — Prompt */}
            <Section
              number="01"
              title="Prompt"
              subtitle="Sao chép và điều chỉnh theo use case của bạn"
            >
              <div className="rounded-lg border border-white/10 bg-black/40 p-5">
                <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-[13px] leading-relaxed text-slate-200">
                  {showPrompt ? template.prompt : obfuscatePrompt(template.prompt)}
                </pre>
                <div className="mt-3 flex items-center gap-2 border-t border-white/5 pt-3 text-[11px] text-white/40">
                  <span>{template.prompt.length} ký tự</span>
                  <span>·</span>
                  <span>~{Math.max(8, Math.round(stats.tokens / 60))}s generation</span>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-3 text-xs text-white/40">
                <button
                  type="button"
                  onClick={() => setShowPrompt((v) => !v)}
                  className="hover:text-white/60"
                >
                  {showPrompt ? 'Ẩn prompt' : 'Xem thử prompt'}
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={copy}
                  className="hover:text-white/60"
                >
                  Sao chép
                </button>
              </div>
            </Section>

            {/* SECTION 02 — Variables (auto-extracted from [XYZ] in prompt) */}
            {variables.length > 0 ? (
              <Section
                number="02"
                title="Variables"
                subtitle="Thay thế các placeholder bằng context thật của bạn"
              >
                <div className="flex flex-wrap gap-2">
                  {variables.map((v) => (
                    <code
                      key={v}
                      className="rounded border border-amber-400/30 bg-amber-500/10 px-2 py-1 font-mono text-xs text-amber-200 transition hover:border-amber-400/50 hover:bg-amber-500/15"
                    >
                      [{v}]
                    </code>
                  ))}
                </div>
                <p className="mt-3 text-xs text-white/40">
                  Tip: thay từng <code className="rounded bg-white/5 px-1 py-0.5">[XXX]</code> bằng thông tin cụ thể trước khi chạy.
                </p>
              </Section>
            ) : null}

            {/* SECTION 03 — Related */}
            {related.length > 0 ? (
              <Section
                number={variables.length > 0 ? '03' : '02'}
                title="Template cùng chủ đề"
                subtitle={`${related.length} template khác trong ${categoryMeta?.name ?? template.category}`}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {related.map((t, i) => (
                    <RelatedCard key={t.id} template={t} index={i} />
                  ))}
                </div>
              </Section>
            ) : null}

            {/* Footer note — small, doc-style */}
            <footer className="mt-12 border-t border-white/5 pt-6 text-[11px] text-white/30">
              <p>
                Cập nhật lần cuối: 2026-07 · Phiên bản stable. Prompt được tuyển
                chọn bởi editorial team + battle-tested trên workflows thật.
              </p>
            </footer>
          </main>

          {/* RIGHT — sticky meta sidebar */}
          <aside className="border-t border-white/5 bg-slate-900/40 px-6 py-8 lg:sticky lg:top-[68px] lg:h-[calc(100vh-68px)] lg:overflow-y-auto lg:border-l lg:border-t-0">
            <div className="space-y-6 text-sm">
              {/* Quick stats */}
              <div>
                <h3 className="text-[10px] font-semibold uppercase tracking-widest text-white/40">
                  Thông số
                </h3>
                <dl className="mt-3 space-y-2.5 text-xs">
                  <StatRow icon={Hash} label="Tokens" value={stats.tokens} />
                  <StatRow icon={Code2} label="Variables" value={stats.variables} />
                  <StatRow
                    icon={Timer}
                    label="Generation"
                    value={`~${Math.max(8, Math.round(stats.tokens / 60))}s`}
                  />
                </dl>
              </div>

              {/* Tested with */}
              <div>
                <h3 className="text-[10px] font-semibold uppercase tracking-widest text-white/40">
                  Test với
                </h3>
                <ul className="mt-3 space-y-1.5 text-xs">
                  {stats.testedWith.map((m) => (
                    <li
                      key={m.name}
                      className="flex items-center gap-2 text-white/70"
                    >
                      {m.available ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <X className="h-3.5 w-3.5 text-rose-400" />
                      )}
                      <span className={m.available ? '' : 'line-through text-white/30'}>
                        {m.name}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tags */}
              {template.tags.length > 0 ? (
                <div>
                  <h3 className="text-[10px] font-semibold uppercase tracking-widest text-white/40">
                    Tags
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {template.tags.map((t) => (
                      <Link
                        key={t}
                        href={`/templates?tag=${encodeURIComponent(t)}`}
                        className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] text-white/60 transition hover:border-white/25 hover:bg-white/10 hover:text-white"
                      >
                        #{t}
                      </Link>
                    ))}
                  </div>
                </div>
              ) : null}

              {/* PRO CTA — only when needed */}
              {!isPro ? (
                <div className="rounded-lg border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-white/40">
                    PRO
                  </p>
                  <p className="mt-2 text-sm font-semibold text-white">
                    Templates chỉ dành cho gói PRO
                  </p>
                  <p className="mt-1 text-xs text-white/50">
                    Nâng cấp để mở khoá mọi premium prompt.
                  </p>
                  <Link
                    href="/pricing"
                    className="group mt-3 flex items-center justify-center gap-2 rounded-md bg-white px-3 py-2 text-xs font-semibold text-slate-900 transition hover:scale-[1.02] active:scale-95"
                  >
                    <Crown className="h-3.5 w-3.5 transition-transform group-hover:rotate-12" />
                    Nâng cấp
                    <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </Link>
                </div>
              ) : (
                <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/5 p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-emerald-300/60">
                    Pro member
                  </p>
                  <p className="mt-2 text-sm font-semibold text-emerald-100">
                    Bạn có thể dùng template này
                  </p>
                  <p className="mt-1 text-xs text-emerald-200/60">
                    Click <strong>Dùng ngay</strong> ở trên để mở workspace.
                  </p>
                </div>
              )}

              {/* Trust line */}
              <div className="flex items-center gap-1.5 text-[11px] text-white/30">
                <ShieldCheck className="h-3 w-3" />
                <span>Battle-tested trên production workflows</span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <style jsx global>{`
        @keyframes docIn {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-docIn { animation: docIn 240ms cubic-bezier(0.22, 1, 0.36, 1); }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Subcomponents                                                        */
/* ------------------------------------------------------------------ */

function Section({
  number,
  title,
  subtitle,
  children,
}: {
  number: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-12 first:mt-8">
      <header>
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[11px] text-white/30">{number}</span>
          <h2 className="text-base font-semibold uppercase tracking-wider text-white/80">
            {title}
          </h2>
        </div>
        {subtitle ? <p className="mt-1 pl-7 text-xs text-white/40">{subtitle}</p> : null}
      </header>
      <div className="mt-4 pl-7">{children}</div>
    </section>
  );
}

function StatRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-1.5 text-white/50">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </dt>
      <dd className="font-mono text-white/90">{value}</dd>
    </div>
  );
}

function RelatedCard({ template, index }: { template: Template; index: number }) {
  return (
    <Link
      href={`/templates/${template.id}`}
      className="group flex flex-col gap-1 rounded-lg border border-white/10 bg-white/5 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/10"
      style={{ animation: `relatedIn 320ms cubic-bezier(0.22, 1, 0.36, 1) ${index * 50 + 80}ms backwards` }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="line-clamp-2 text-sm font-medium text-white transition group-hover:text-white/90">
          {template.title}
        </span>
        {template.framework ? (
          <span className="shrink-0 rounded border border-white/10 bg-white/5 px-1 py-0.5 text-[9px] font-mono uppercase tracking-wide text-white/50">
            {template.framework}
          </span>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs text-white/40">{template.blurb}</p>
      <ArrowUpRight className="mt-1 h-3.5 w-3.5 self-end text-white/30 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/60" />
      <style jsx global>{`
        @keyframes relatedIn {
          0% { opacity: 0; transform: translateY(4px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/*  Tiny atoms                                                            */
/* ------------------------------------------------------------------ */

/** Extract `[XXX]` placeholder names from a prompt body. */
function extractVariables(prompt: string): string[] {
  const out = new Set<string>();
  for (const m of prompt.matchAll(/\[([^\]]+)\]/g)) {
    out.add(m[1] ?? '');
  }
  return Array.from(out);
}

/** Replace the inner part of the prompt with bullet characters so the
 * preview teases structure without revealing the full text. */
function obfuscatePrompt(text: string): string {
  if (text.length <= 80) return text;
  return text.slice(0, 60) + ' ••• ' + text.slice(-20);
}
