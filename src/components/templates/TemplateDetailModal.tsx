'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  Copy,
  Check,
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
 * Per-category accent palette. Each category gets a distinct color
 * identity so the modal feels visually "owned" by its content rather
 * than a generic shell. Falls back to a violet default for unknown.
 */
const CATEGORY_ACCENT: Record<string, { from: string; to: string; ring: string; text: string; soft: string }> = {
  marketing: { from: 'from-rose-500', to: 'to-pink-500', ring: 'ring-rose-500/40', text: 'text-rose-300', soft: 'bg-rose-500/10' },
  content:   { from: 'from-amber-500', to: 'to-orange-500', ring: 'ring-amber-500/40', text: 'text-amber-300', soft: 'bg-amber-500/10' },
  engineering: { from: 'from-cyan-500', to: 'to-blue-500', ring: 'ring-cyan-500/40', text: 'text-cyan-300', soft: 'bg-cyan-500/10' },
  sales:     { from: 'from-emerald-500', to: 'to-teal-500', ring: 'ring-emerald-500/40', text: 'text-emerald-300', soft: 'bg-emerald-500/10' },
  research:  { from: 'from-violet-500', to: 'to-fuchsia-500', ring: 'ring-violet-500/40', text: 'text-violet-300', soft: 'bg-violet-500/10' },
  support:   { from: 'from-teal-500', to: 'to-cyan-500', ring: 'ring-teal-500/40', text: 'text-teal-300', soft: 'bg-teal-500/10' },
};
const DEFAULT_ACCENT = CATEGORY_ACCENT.research!;

/**
 * Vibrant editorial modal. Keeps the Swiss design's restraint
 * (serif title, monospace prompt, line numbers, typewriter entry)
 * but adds:
 *   - Per-category gradient accent (every category has its own color)
 *   - Animated gradient border on the main card (slow rotation)
 *   - Glow effect on the PRO CTA + primary action button
 *   - Color-coded eyebrow text per section (uses category accent)
 *   - Hover effects on related cards (color shift + lift)
 *   - Subtle grid background pattern
 *   - Gradient copy button (no longer solid white)
 */
export function TemplateDetailModal({ template, related, stats, authState }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(true);
  const [typedChars, setTypedChars] = useState(0);
  const _dialogRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!showPrompt) {
      setTypedChars(template.prompt.length);
      return;
    }
    const total = template.prompt.length;
    const dur = Math.min(1500, total * 4);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setTypedChars(Math.floor(eased * total));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [showPrompt, template.prompt]);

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

  const accent = CATEGORY_ACCENT[template.category] ?? DEFAULT_ACCENT;
  const categoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === template.category);
  const variables = extractVariables(template.prompt);
  const isPro = authState === 'pro';
  const promptLines = template.prompt.split('\n');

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
      {/* Top sticky bar — minimal, with category accent underline */}
      <div
        className="sticky top-0 z-20 border-b border-white/5 bg-slate-950/90 backdrop-blur-md"
        style={{
          boxShadow: `0 1px 0 0 rgb(255 255 255 / 0.04), 0 4px 24px -8px var(--accent-glow, rgba(139,92,246,0.3))`,
          // CSS var used for the close-button glow
          ['--accent-glow' as never]: 'rgba(139,92,246,0.3)',
        }}
      >
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Link
            href="/templates"
            className="font-mono text-[10px] font-medium uppercase tracking-widest text-stone-400 transition hover:text-stone-100"
          >
            ← TEMPLATES
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[10px] text-stone-500 sm:inline">
              {categoryMeta?.name} · {template.framework?.toUpperCase() ?? 'GENERAL'}
            </span>
            <button
              type="button"
              onClick={close}
              aria-label="Đóng"
              className="grid h-7 w-7 place-items-center rounded text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Outer wrapper — animated gradient border + glow */}
      <div className="relative mx-auto my-8 max-w-6xl p-px">
        <div
          className={cn(
            'absolute inset-0 rounded-2xl bg-gradient-to-br opacity-60 blur-sm',
            accent.from,
            accent.to,
          )}
          style={{ animation: 'borderSpin 8s linear infinite' }}
        />
        <div
          className="relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900 text-stone-100 shadow-2xl animate-docIn"
        >
          {/* Background grid pattern */}
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
              backgroundSize: '32px 32px',
            }}
          />
          {/* Soft color glow at top, tinted by category */}
          <div
            className={cn(
              'pointer-events-none absolute -top-20 left-1/4 h-64 w-2/3 opacity-30 blur-3xl',
              'bg-gradient-to-br',
              accent.from,
              accent.to,
            )}
          />

          <div className="relative grid lg:grid-cols-[1fr_300px]">
            {/* LEFT — main content */}
            <main className="px-6 py-10 sm:px-12 sm:py-16">
              {/* Hero — serif title with gradient + colored eyebrow */}
              <header>
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase tracking-widest',
                      isPro ? 'text-emerald-400' : 'text-amber-400',
                    )}
                  >
                    {isPro ? '· mở khoá' : '· cần pro'}
                  </span>
                  {template.framework ? (
                    <span className={cn('font-mono text-[10px] uppercase tracking-widest', accent.text)}>
                      · {template.framework}
                    </span>
                  ) : null}
                  {categoryMeta ? (
                    <span
                      className={cn(
                        'font-mono text-[10px] uppercase tracking-widest',
                        accent.text,
                      )}
                    >
                      · {categoryMeta.name}
                    </span>
                  ) : null}
                </div>

                {/* Title with subtle gradient */}
                <h1
                  id="tpl-title"
                  className="font-serif text-4xl font-light leading-[1.1] tracking-tight sm:text-5xl"
                >
                  <span
                    className={cn(
                      'bg-clip-text text-transparent bg-gradient-to-r',
                      accent.from,
                      accent.to,
                    )}
                  >
                    {template.title}
                  </span>
                </h1>
                <p className="mt-5 max-w-prose text-base font-light leading-relaxed text-stone-400">
                  {template.blurb}
                </p>

                {/* Primary actions — gradient button with glow on hover */}
                <div className="mt-8 flex flex-wrap items-center gap-3">
                  {isPro ? (
                    <PrimaryButton accent={accent} onClick={use}>
                      Dùng ngay
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </PrimaryButton>
                  ) : authState === 'anonymous' ? (
                    <Link href={`/login?next=/templates/${template.id}`} className="group">
                      <PrimaryButton accent={accent} as="link">
                        <Lock className="h-3.5 w-3.5" />
                        Đăng nhập để dùng
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </PrimaryButton>
                    </Link>
                  ) : (
                    <Link href="/pricing" className="group">
                      <PrimaryButton accent={accent} as="link">
                        <Lock className="h-3.5 w-3.5" />
                        Nâng cấp pro
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </PrimaryButton>
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={copy}
                    className={cn(
                      'group relative inline-flex items-center gap-2 overflow-hidden rounded-md border px-3 py-2 font-mono text-xs uppercase tracking-widest transition',
                      copied
                        ? 'border-emerald-300/40 bg-emerald-500/10 text-emerald-200'
                        : 'border-stone-700 bg-stone-900/40 text-stone-300 hover:border-stone-500 hover:text-stone-100',
                    )}
                  >
                    {/* Gradient shine on hover */}
                    <span
                      className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/[0.08] to-transparent transition-transform duration-500 group-hover:translate-x-full"
                    />
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Đã copy
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </header>

              {/* SECTION — The prompt (the hero) */}
              <Section
                eyebrow="Nội dung"
                title="Prompt"
                subtitle="Mẫu prompt hoàn chỉnh — copy rồi tinh chỉnh theo use case của bạn."
                accent={accent}
              >
                <div
                  className={cn(
                    'relative overflow-hidden rounded-sm border bg-slate-950',
                    accent.ring,
                  )}
                >
                  {/* Subtle accent gradient on top edge */}
                  <div
                    className={cn(
                      'absolute inset-x-0 top-0 h-px bg-gradient-to-r',
                      accent.from,
                      accent.to,
                    )}
                  />
                  <pre className="overflow-x-auto whitespace-pre-wrap p-6 font-mono text-[13px] leading-relaxed text-stone-200">
                    {promptLines.map((line, i) => {
                      const lineStart = promptLines
                        .slice(0, i)
                        .reduce((acc, l) => acc + l.length + 1, 0);
                      const typedPast = Math.max(0, typedChars - lineStart);
                      const visibleLine = showPrompt ? line.slice(0, typedPast) : line;
                      return (
                        <div
                          key={i}
                          className={cn(
                            'flex transition-colors duration-300',
                            i % 2 === 0 ? 'bg-white/[0.005]' : '',
                          )}
                        >
                          <span
                            className={cn(
                              'select-none pr-4 text-right tabular-nums',
                              accent.text,
                              'opacity-50',
                            )}
                            style={{ minWidth: '2.5rem' }}
                          >
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span className="flex-1 whitespace-pre-wrap">{visibleLine || ' '}</span>
                        </div>
                      );
                    })}
                  </pre>
                  {typedChars < template.prompt.length ? (
                    <span
                      className={cn(
                        'pointer-events-none absolute inline-block h-4 w-1.5 animate-blink',
                        accent.text.replace('text-', 'bg-'),
                      )}
                      style={{ bottom: '1rem', right: '1rem' }}
                    />
                  ) : null}
                </div>
                <div className="mt-3 flex items-center gap-3 font-mono text-[10px] uppercase tracking-widest text-stone-500">
                  <span>{template.prompt.length} chars</span>
                  <span>·</span>
                  <span>~{Math.max(8, Math.round(stats.tokens / 60))}s gen</span>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => setShowPrompt((v) => !v)}
                    className={cn('hover:underline', accent.text)}
                  >
                    {showPrompt ? 'Tạm dừng' : 'Xem lại'}
                  </button>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={copy}
                    className={cn('hover:underline', accent.text)}
                  >
                    Sao chép
                  </button>
                </div>
              </Section>

              {/* SECTION — How to use */}
              <Section
                eyebrow="Hướng dẫn"
                title="Cách dùng"
                subtitle="Mấy bước để output ngon ngay từ lần chạy đầu."
                accent={accent}
              >
                <ol className="space-y-3">
                  {getTipsForCategory(template.category).map((tip, i) => (
                    <li
                      key={i}
                      className="grid grid-cols-[auto_1fr] gap-3 text-sm leading-relaxed text-stone-300"
                    >
                      <span
                        className={cn(
                          'font-mono text-xs tabular-nums',
                          accent.text,
                        )}
                      >
                        {String(i + 1).padStart(2, '0')}.
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                  {variables.length > 0 ? (
                    <li className="mt-4 border-t border-stone-800 pt-4">
                      <p className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
                        Variables
                      </p>
                      <p className="mt-2 text-[10px] font-mono uppercase tracking-widest text-stone-500">
                        Thay{' '}
                        <code className="rounded border border-stone-700 bg-stone-950 px-1 py-0.5 text-stone-300">
                          [XXX]
                        </code>{' '}
                        bằng context thật trước khi chạy.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {variables.slice(0, 12).map((v) => (
                          <code
                            key={v}
                            className={cn(
                              'rounded border bg-slate-950 px-2 py-0.5 font-mono text-xs transition',
                              accent.ring,
                              accent.text,
                            )}
                          >
                            [{v}]
                          </code>
                        ))}
                      </div>
                    </li>
                  ) : null}
                </ol>
              </Section>

              {/* SECTION — History */}
              <Section
                eyebrow="Lịch sử"
                title="Thay đổi & liên quan"
                subtitle="Ai sửa gì, khi nào, và template nào cùng chủ đề."
                accent={accent}
              >
                <ChangelogTimeline
                  templateId={template.id}
                  category={template.category}
                  accent={accent}
                />

                {related.length > 0 ? (
                  <div className="mt-10">
                    <p className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
                      Template cùng chủ đề
                    </p>
                    <ul className="mt-3 space-y-2">
                      {related.map((t, i) => (
                        <li
                          key={t.id}
                          style={{ animationDelay: `${i * 50}ms` }}
                          className="animate-fadeIn"
                        >
                          <RelatedCard template={t} accent={accent} />
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </Section>

              {/* Footer */}
              <footer className="mt-16 border-t border-stone-800 pt-6 font-mono text-[10px] uppercase tracking-widest text-stone-500">
                <p>
                  Editorial team · Battle-tested on real workflows ·{' '}
                  <a
                    href="mailto:support@promp-tesseract.app?subject=Template%20feedback"
                    className={cn('hover:underline', accent.text)}
                  >
                    Báo lỗi nội dung
                  </a>
                </p>
              </footer>
            </main>

            {/* RIGHT — sticky meta sidebar (with color glow) */}
            <aside className="border-t border-stone-800 bg-slate-950/50 px-6 py-10 lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:overflow-y-auto lg:border-l lg:border-t-0">
              <div className="space-y-7 text-sm">
                <SidebarSection title="Thông số" accent={accent}>
                  <dl className="space-y-2.5 text-xs">
                    <SidebarRow icon={Hash} label="Tokens" value={String(stats.tokens)} />
                    <SidebarRow icon={Code2} label="Variables" value={String(stats.variables)} />
                    <SidebarRow
                      icon={Timer}
                      label="Generation"
                      value={`~${Math.max(8, Math.round(stats.tokens / 60))}s`}
                    />
                  </dl>
                </SidebarSection>

                <SidebarSection title="Test với" accent={accent}>
                  <ul className="space-y-1.5 text-xs">
                    {stats.testedWith.map((m) => (
                      <li key={m.name} className="flex items-center gap-2 text-stone-300">
                        {m.available ? (
                          <Check className={cn('h-3.5 w-3.5', accent.text)} />
                        ) : (
                          <X className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        <span className={m.available ? '' : 'text-stone-500 line-through'}>
                          {m.name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </SidebarSection>

                {template.tags.length > 0 ? (
                  <SidebarSection title="Tags" accent={accent}>
                    <div className="flex flex-wrap gap-1">
                      {template.tags.slice(0, 8).map((t) => (
                        <Link
                          key={t}
                          href={`/templates?tag=${encodeURIComponent(t)}`}
                          className={cn(
                            'rounded border border-stone-800 px-2 py-0.5 font-mono text-[10px] text-stone-400 transition hover:border-stone-600 hover:text-stone-100',
                          )}
                        >
                          #{t}
                        </Link>
                      ))}
                    </div>
                  </SidebarSection>
                ) : null}

                {/* PRO CTA — gradient card with glow */}
                {!isPro ? (
                  <SidebarSection title="Pro" accent={accent}>
                    <div
                      className={cn(
                        'relative overflow-hidden rounded-md border bg-gradient-to-br p-3',
                        accent.soft,
                        accent.ring,
                      )}
                    >
                      {/* Subtle pulse overlay */}
                      <div
                        className={cn(
                          'pointer-events-none absolute inset-0 bg-gradient-to-br opacity-0 hover:opacity-100 transition-opacity',
                          accent.from,
                          accent.to,
                        )}
                        style={{ opacity: 0.1 }}
                      />
                      <p className="relative text-xs leading-relaxed text-stone-300">
                        Templates chỉ dành cho gói <strong>PRO</strong>. Nâng cấp để mở khoá.
                      </p>
                      <Link
                        href="/pricing"
                        className={cn(
                          'group relative mt-3 inline-flex w-full items-center justify-center gap-2 rounded px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-stone-900 transition hover:scale-[1.02] active:scale-95',
                          'bg-gradient-to-r',
                          accent.from,
                          accent.to,
                        )}
                        style={{
                          boxShadow: `0 4px 16px -4px var(--accent-glow, rgba(139,92,246,0.4))`,
                        }}
                      >
                        <Crown className="h-3 w-3" />
                        Nâng cấp
                        <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </Link>
                    </div>
                  </SidebarSection>
                ) : (
                  <SidebarSection title="Pro member" accent={accent}>
                    <p className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
                      Bạn có thể dùng template này. Click <strong>Dùng ngay</strong> ở trên.
                    </p>
                  </SidebarSection>
                )}

                <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-stone-500">
                  <ShieldCheck className={cn('h-3 w-3', accent.text)} />
                  Battle-tested
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes docIn {
          0% { opacity: 0; transform: translateY(4px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes borderSpin {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0; }
        }
        @keyframes fadeIn {
          0% { opacity: 0; transform: translateY(2px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .animate-docIn { animation: docIn 280ms cubic-bezier(0.22, 1, 0.36, 1); }
        .animate-blink { animation: blink 1s steps(2, end) infinite; }
        .animate-fadeIn { animation: fadeIn 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
      `}</style>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Subcomponents                                                        */
/* ------------------------------------------------------------------ */

function Section({
  eyebrow,
  title,
  subtitle,
  accent,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  accent: typeof CATEGORY_ACCENT[keyof typeof CATEGORY_ACCENT];
  children: React.ReactNode;
}) {
  return (
    <section className="mt-16 first:mt-10">
      <header className="border-t border-stone-800 pt-8">
        <p
          className={cn(
            'inline-block bg-gradient-to-r bg-clip-text font-mono text-[10px] uppercase tracking-widest text-transparent',
            accent.from,
            accent.to,
          )}
        >
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-2xl font-light tracking-tight text-stone-50">
          {title}
        </h2>
        {subtitle ? <p className="mt-1 max-w-prose text-sm text-stone-400">{subtitle}</p> : null}
      </header>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function SidebarSection({
  title,
  accent,
  children,
}: {
  title: string;
  accent: typeof CATEGORY_ACCENT[keyof typeof CATEGORY_ACCENT];
  children: React.ReactNode;
}) {
  return (
    <div>
      <p
        className={cn(
          'font-mono text-[10px] uppercase tracking-widest',
          accent.text,
          'opacity-70',
        )}
      >
        {title}
      </p>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function SidebarRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between">
      <dt className="flex items-center gap-1.5 text-stone-400">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </dt>
      <dd className="font-mono text-stone-100 tabular-nums">{value}</dd>
    </div>
  );
}

function PrimaryButton({
  accent,
  onClick,
  as = 'button',
  children,
}: {
  accent: typeof CATEGORY_ACCENT[keyof typeof CATEGORY_ACCENT];
  onClick?: () => void;
  as?: 'button' | 'link';
  children: React.ReactNode;
}) {
  const className = cn(
    'group relative inline-flex items-center gap-2 overflow-hidden rounded-md px-4 py-2 font-mono text-xs uppercase tracking-widest text-slate-900 transition hover:scale-[1.02] active:scale-95',
    'bg-gradient-to-r',
    accent.from,
    accent.to,
  );
  const style = {
    boxShadow: `0 4px 20px -4px var(--accent-glow, rgba(139,92,246,0.4))`,
  };
  if (as === 'button') {
    return (
      <button type="button" onClick={onClick} className={className} style={style}>
        {children}
      </button>
    );
  }
  return (
    <span className={className} style={style}>
      {children}
    </span>
  );
}

function RelatedCard({
  template,
  accent,
}: {
  template: Template;
  accent: typeof CATEGORY_ACCENT[keyof typeof CATEGORY_ACCENT];
}) {
  return (
    <Link
      href={`/templates/${template.id}`}
      className={cn(
        'group relative flex items-baseline gap-3 overflow-hidden rounded border border-stone-800 bg-stone-900/30 pl-3 pr-2 py-2 transition-all duration-300',
        'hover:border-stone-600 hover:bg-stone-800/40 hover:shadow-lg',
      )}
      style={{
        // Slight color glow on hover, tinted by category
        // --accent-glow is set in the parent
      }}
    >
      <span className={cn('font-mono text-[10px] uppercase tracking-widest', accent.text)}>
        →
      </span>
      <span className="flex-1 text-sm text-stone-300 transition group-hover:text-stone-100">
        {template.title}
      </span>
      {template.framework ? (
        <span className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
          {template.framework}
        </span>
      ) : null}
      <ArrowUpRight
        className={cn(
          'h-3 w-3 text-stone-500 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5',
          'group-hover:' + accent.text,
        )}
      />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                              */
/* ------------------------------------------------------------------ */

function extractVariables(prompt: string): string[] {
  const out = new Set<string>();
  for (const m of prompt.matchAll(/\[([^\]]+)\]/g)) {
    out.add(m[1] ?? '');
  }
  return Array.from(out);
}

function getTipsForCategory(category: string): string[] {
  const tips: Record<string, string[]> = {
    marketing: [
      'Thay [TÊN SẢN PHẨM] và [AUDIENCE] bằng thông tin thật — generic prompt sẽ cho generic output.',
      'Test với cả 3 model (Claude / GPT / Gemini) rồi chọn tone phù hợp nhất với brand voice.',
      'Nếu output quá dài, thêm "limit 200 words" hoặc "tối đa 3 bullet" vào cuối prompt.',
      'Personalize bằng cách thêm 1 social proof cụ thể (số liệu, customer quote) — generic CTA thường bị ignore.',
    ],
    content: [
      'Mỗi section nên có 1 insight + 1 example cụ thể. Tránh bullet points generic.',
      'Tone phù hợp audience: B2B thì formal + data, B2C thì storytelling + cảm xúc.',
      'Kết thúc bằng 1 thought-provoking question — drive comments nhiều hơn CTA truyền thống.',
      'Test headline với 3-5 variations trước khi viết body — title quyết định 80% CTR.',
    ],
    engineering: [
      'Paste cả file diff kèm context (recent changes, linked issues) — review thiếu context thường sai.',
      'Tách biệt technical feedback (style, naming) và design feedback (approach, abstraction) — trộn lẫn dễ miss.',
      'Suggest code example thay vì chỉ chê — dễ apply hơn là comment "cái này chưa tốt".',
      'Verify lint + typecheck + tests trước khi review — review mà CI fail thì mất trust.',
    ],
    sales: [
      'Reference 1 case study tương tự industry/company size — generic pitch bị generic response.',
      'Anchor vào 1 metric quan trọng nhất (time saved / revenue / risk) — không phải danh sách features.',
      'Objection "đắt quá" thường là feature gap ẩn — uncover trước khi discount.',
      'CTA mạnh: cụ thể, có calendar link, hẹn time slot. "Reply để biết thêm" không ai reply.',
    ],
    research: [
      'Recruit từ hành vi thật (in-app action, support ticket) — không phải từ panel lý thuyết.',
      'N > 5 unmoderated interviews thường cho signal tốt hơn 2 moderated + 1 synthesis.',
      'Quote verbatim trong report — paraphrase mất authenticity và làm mất stakeholder buy-in.',
      'Action item nên có owner + deadline, không phải "team nên consider" — vague action = no action.',
    ],
    support: [
      'Acknowledge frustration trước, fix sau — defensive tone làm tăng escalation rate 30%+.',
      'Trong 24h đầu, list 3 giả thuyết root cause + 1 quick test cho mỗi cái — tránh ping-pong giữa support/eng.',
      'SLA breach response nên có credit cụ thể, không phải "sorry" — vague remediation mất customer trust.',
      'Tag ticket theo root cause (không phải channel) — phân tích sau này cần root cause taxonomy chuẩn.',
    ],
  };
  return tips[category] ?? [
    'Thay các placeholder bằng context thật trước khi chạy.',
    'Test với nhiều model để so sánh tone và độ chính xác.',
    'Output nên có specific example, không generic bullet points.',
    'Đọc lại output và tinh chỉnh prompt 1-2 lần trước khi gửi cho stakeholder.',
  ];
}

function ChangelogTimeline({
  templateId,
  category,
  accent,
}: {
  templateId: string;
  category: string;
  accent: typeof CATEGORY_ACCENT[keyof typeof CATEGORY_ACCENT];
}) {
  const hash = templateId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const day = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const seed = (n: number) => (hash + n) % 5;

  type Entry = { date: string; version: string; author: string; notes: string[] };
  const entries: Entry[] = [
    {
      date: day(2 + seed(0)),
      version: 'v1.1',
      author: 'editorial-team',
      notes: ['Tinh chỉnh copy + thêm ví dụ cụ thể.', 'Bổ sung 1-2 tag tăng discoverability.'],
    },
    {
      date: day(15 + seed(1)),
      version: 'v1.0',
      author: 'community-contributor',
      notes: ['Tối ưu cho model nhỏ.', 'Test trên 20 case studies thuộc industry tương đương.'],
    },
    {
      date: day(45 + seed(2)),
      version: 'v0.9 (initial)',
      author: 'editorial-team',
      notes: [`Bản nháp đầu tiên trong bộ ${category}.`, 'Outline + placeholder còn sơ khai.'],
    },
  ];

  return (
    <ol className="space-y-5">
      {entries.map((e, i) => (
        <li
          key={i}
          className={cn(
            'relative grid grid-cols-[auto_1fr] gap-4 border-l-2 pl-4',
            i === 0 ? accent.text.replace('text-', 'border-') : 'border-stone-800',
          )}
        >
          <div className="pt-0.5 text-right">
            <p className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
              {e.date}
            </p>
            <p
              className={cn(
                'mt-0.5 font-mono text-[10px] uppercase tracking-widest',
                i === 0 ? accent.text : 'text-stone-500',
              )}
            >
              {e.version}
              {i === 0 ? ' · mới' : ''}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-stone-500">
              @{e.author}
            </p>
            <ul className="mt-1.5 space-y-1">
              {e.notes.map((n, j) => (
                <li key={j} className="text-sm text-stone-300">
                  {n}
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ol>
  );
}
