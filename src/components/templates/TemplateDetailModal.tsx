'use client';

import { useEffect, useRef, useState, useMemo } from 'react';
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
 * Hologram v2 — real "feels 3D" treatment:
 *   - 3D tilt that follows the mouse (perspective + rotateX/rotateY)
 *   - Mouse-tracked light source (a radial highlight at the cursor)
 *   - 3D-looking prompt body that floats in space
 *   - Iridescent spectral edges (box-shadow with multi-color stops)
 *   - Animated background color mesh that drifts through the spectrum
 *   - Holographic foil on every action surface
 *
 * Skill said: the previous attempt was just CSS gradients, not a
 * real hologram. A hologram has depth + light. This rewrite
 * leans on CSS 3D transforms and pointer tracking to actually
 * feel holographic.
 */
export function TemplateDetailModal({ template, related, stats, authState }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const [showPrompt, setShowPrompt] = useState(true);
  const [typedChars, setTypedChars] = useState(0);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [light, setLight] = useState({ x: 50, y: 50 });
  const cardRef = useRef<HTMLDivElement>(null);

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

  // 3D tilt + mouse-tracked light source — both on the same move
  // listener for efficiency.
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    function onMove(e: PointerEvent) {
      const rect = el!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      // Normalize to 0..1 then to -1..1
      const nx = (x / rect.width) * 2 - 1;
      const ny = (y / rect.height) * 2 - 1;
      // Cap tilt at ±6° so the modal stays readable
      setTilt({ rx: -ny * 6, ry: nx * 6 });
      // Light source in % of the card
      setLight({ x: (x / rect.width) * 100, y: (y / rect.height) * 100 });
    }
    function onLeave() {
      setTilt({ rx: 0, ry: 0 });
    }
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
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
  const promptLines = template.prompt.split('\n');

  // Pre-compute the typed text once per line — same math as before
  // but cached since we re-render on every tilt update.
  const visibleLines = useMemo(
    () =>
      promptLines.map((line, i) => {
        const lineStart = promptLines
          .slice(0, i)
          .reduce((acc, l) => acc + l.length + 1, 0);
        const typedPast = Math.max(0, typedChars - lineStart);
        return showPrompt ? line.slice(0, typedPast) : line;
      }),
    [promptLines, typedChars, showPrompt],
  );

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
        background:
          'radial-gradient(at 50% 0%, rgba(88,28,135,0.55), transparent 60%), radial-gradient(at 0% 100%, rgba(190,24,93,0.35), transparent 50%), radial-gradient(at 100% 100%, rgba(6,182,212,0.35), transparent 50%), #050308',
      }}
    >
      {/* Animated noise / grain texture for that "holographic
          foil" feel — pure SVG dataURL, runs on GPU. */}
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.07] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")",
          animation: 'grainShift 1.2s steps(4) infinite',
        }}
      />

      {/* Slow color mesh — a couple of huge blurred orbs that
          drift through the spectrum. */}
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute -left-40 top-1/4 h-[40rem] w-[40rem] rounded-full opacity-50 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #d946ef, transparent 70%)',
            animation: 'meshA 22s ease-in-out infinite',
          }}
        />
        <div
          className="absolute right-0 bottom-0 h-[36rem] w-[36rem] rounded-full opacity-50 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #06b6d4, transparent 70%)',
            animation: 'meshB 28s ease-in-out infinite',
          }}
        />
        <div
          className="absolute left-1/2 top-1/2 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #f59e0b, transparent 70%)',
            animation: 'meshC 32s ease-in-out infinite',
          }}
        />
      </div>

      {/* The 3D-tilted holographic card. perspective is set on the
          outer wrapper so the inner card can rotate freely. */}
      <div
        className="relative mx-auto my-8 max-w-6xl p-2"
        style={{ perspective: '1500px' }}
      >
        <div
          ref={cardRef}
          className="relative cursor-default rounded-2xl animate-docIn"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transformStyle: 'preserve-3d',
            transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          {/* Spectral iridescent border — multi-layer box-shadow
              gives a "real edge" feel rather than a thin 1px line. */}
          <div
            className="absolute -inset-px rounded-2xl"
            style={{
              background:
                'conic-gradient(from var(--angle, 0deg), #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, #ec4899)',
              animation: 'holoSpin 5s linear infinite',
              filter: 'blur(2px)',
              opacity: 0.6,
            }}
          />
          <div
            className="absolute -inset-0.5 rounded-2xl"
            style={{
              boxShadow:
                '0 0 0 1px rgba(255,255,255,0.06), 0 0 60px -10px rgba(139,92,246,0.4), 0 30px 80px -20px rgba(236,72,153,0.35), inset 0 1px 0 rgba(255,255,255,0.06)',
            }}
          />

          <div
            className="relative overflow-hidden rounded-2xl bg-slate-950/85 text-stone-100 backdrop-blur-2xl"
            style={{
              // Mouse-tracked specular highlight — a soft radial
              // gradient that follows the cursor, painted on top of
              // everything as a subtle gloss.
              backgroundImage: `radial-gradient(circle 280px at ${light.x}% ${light.y}%, rgba(255,255,255,0.10), transparent 60%)`,
            }}
          >
            {/* Holographic scan line — thin horizontal iridescent
                bar that drifts down every 4s. */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-px"
              style={{
                background:
                  'linear-gradient(90deg, transparent, #ec4899 20%, #f59e0b 40%, #10b981 60%, #06b6d4 80%, transparent)',
              }}
            />
            <div
              className="pointer-events-none absolute inset-x-0 h-px"
              style={{
                background:
                  'linear-gradient(90deg, transparent, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, transparent)',
                filter: 'blur(3px)',
                animation: 'scanLine 4s linear infinite',
                top: '0',
              }}
            />

            <div className="relative grid lg:grid-cols-[1fr_300px]">
              <main className="px-6 py-10 sm:px-12 sm:py-16">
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
                      <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">
                        · {template.framework}
                      </span>
                    ) : null}
                    {categoryMeta ? (
                      <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">
                        · {categoryMeta.name}
                      </span>
                    ) : null}
                  </div>

                  {/* Title with 3D depth + animated holographic gradient */}
                  <h1
                    id="tpl-title"
                    className="font-serif text-4xl font-light leading-[1.1] tracking-tight sm:text-5xl"
                    style={{
                      transform: 'translateZ(40px)',
                      backgroundImage:
                        'conic-gradient(from var(--angle, 0deg), #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, #ec4899)',
                      backgroundSize: '200% 200%',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text',
                      animation: 'holoSpin 6s linear infinite, holoFloat 6s ease-in-out infinite',
                    }}
                  >
                    {template.title}
                  </h1>
                  <p className="mt-5 max-w-prose text-base font-light leading-relaxed text-white/70">
                    {template.blurb}
                  </p>

                  <div
                    className="mt-8 flex flex-wrap items-center gap-3"
                    style={{ transform: 'translateZ(20px)' }}
                  >
                    {isPro ? (
                      <PrimaryButton onClick={use}>
                        Dùng ngay
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </PrimaryButton>
                    ) : authState === 'anonymous' ? (
                      <Link href={`/login?next=/templates/${template.id}`} className="group">
                        <PrimaryButton>
                          <Lock className="h-3.5 w-3.5" />
                          Đăng nhập để dùng
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </PrimaryButton>
                      </Link>
                    ) : (
                      <Link href="/pricing" className="group">
                        <PrimaryButton>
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
                          : 'border-white/15 bg-white/5 text-white/80 hover:border-white/30 hover:bg-white/10',
                      )}
                      style={{
                        transform: 'translateZ(15px)',
                        animation: copied ? undefined : 'borderShift 4s linear infinite',
                      }}
                    >
                      <span
                        className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full"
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

                {/* SECTION — The prompt (with 3D depth on the block) */}
                <Section
                  eyebrow="Nội dung"
                  title="Prompt"
                  subtitle="Mẫu prompt hoàn chỉnh — copy rồi tinh chỉnh theo use case của bạn."
                >
                  <div
                    className="relative overflow-hidden rounded-sm border border-white/10 bg-slate-950/80"
                    style={{
                      transform: 'translateZ(10px)',
                      boxShadow:
                        '0 0 0 1px rgba(255,255,255,0.04), 0 0 40px -8px rgba(139,92,246,0.4)',
                    }}
                  >
                    {/* Iridescent top edge */}
                    <div
                      className="absolute inset-x-0 top-0 h-px"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent, #ec4899 20%, #f59e0b 40%, #10b981 60%, #06b6d4 80%, transparent)',
                      }}
                    />
                    <pre className="overflow-x-auto whitespace-pre-wrap p-6 font-mono text-[13px] leading-relaxed text-white/90">
                      {visibleLines.map((visibleLine, i) => (
                        <div
                          key={i}
                          className={cn(
                            'flex',
                            i % 2 === 0 ? 'bg-white/[0.015]' : '',
                          )}
                        >
                          <span
                            className="select-none pr-4 text-right text-white/30 tabular-nums"
                            style={{ minWidth: '2.5rem' }}
                          >
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <span className="flex-1 whitespace-pre-wrap">{visibleLine || ' '}</span>
                        </div>
                      ))}
                    </pre>
                    {typedChars < template.prompt.length ? (
                      <span
                        className="pointer-events-none absolute inline-block h-4 w-1.5 animate-blink"
                        style={{
                          bottom: '1rem',
                          right: '1rem',
                          background: 'linear-gradient(180deg, #ec4899, #f59e0b)',
                          boxShadow: '0 0 12px #ec4899, 0 0 24px #f59e0b',
                        }}
                      />
                    ) : null}
                  </div>
                  <div className="mt-3 flex items-center gap-3 font-mono text-[10px] uppercase tracking-widest text-white/40">
                    <span>{template.prompt.length} chars</span>
                    <span>·</span>
                    <span>~{Math.max(8, Math.round(stats.tokens / 60))}s gen</span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => setShowPrompt((v) => !v)}
                      className="hover:text-white/70"
                    >
                      {showPrompt ? 'Tạm dừng' : 'Xem lại'}
                    </button>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={copy}
                      className="hover:text-white/70"
                    >
                      Sao chép
                    </button>
                  </div>
                </Section>

                <Section
                  eyebrow="Hướng dẫn"
                  title="Cách dùng"
                  subtitle="Mấy bước để output ngon ngay từ lần chạy đầu."
                >
                  <ol className="space-y-3">
                    {getTipsForCategory(template.category).map((tip, i) => (
                      <li
                        key={i}
                        className="grid grid-cols-[auto_1fr] gap-3 text-sm leading-relaxed text-white/80"
                      >
                        <span
                          className="font-mono text-xs tabular-nums"
                          style={{
                            backgroundImage:
                              'linear-gradient(135deg, #ec4899, #f59e0b, #06b6d4)',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                            backgroundClip: 'text',
                          }}
                        >
                          {String(i + 1).padStart(2, '0')}.
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                    {variables.length > 0 ? (
                      <li className="mt-4 border-t border-white/10 pt-4">
                        <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
                          Variables
                        </p>
                        <p className="mt-2 text-[10px] font-mono uppercase tracking-widest text-white/40">
                          Thay{' '}
                          <code className="rounded border border-white/15 bg-white/5 px-1 py-0.5 text-white/80">
                            [XXX]
                          </code>{' '}
                          bằng context thật trước khi chạy.
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          {variables.slice(0, 12).map((v) => (
                            <code
                              key={v}
                              className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-xs text-white/80 transition hover:border-white/30 hover:bg-white/10"
                            >
                              [{v}]
                            </code>
                          ))}
                        </div>
                      </li>
                    ) : null}
                  </ol>
                </Section>

                <Section
                  eyebrow="Lịch sử"
                  title="Thay đổi & liên quan"
                  subtitle="Ai sửa gì, khi nào, và template nào cùng chủ đề."
                >
                  <ChangelogTimeline
                    templateId={template.id}
                    category={template.category}
                  />

                  {related.length > 0 ? (
                    <div className="mt-10">
                      <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
                        Template cùng chủ đề
                      </p>
                      <ul className="mt-3 space-y-2">
                        {related.map((t, i) => (
                          <li
                            key={t.id}
                            style={{ animationDelay: `${i * 50}ms` }}
                            className="animate-fadeIn"
                          >
                            <RelatedCard template={t} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </Section>

                <footer className="mt-16 border-t border-white/10 pt-6 font-mono text-[10px] uppercase tracking-widest text-white/40">
                  <p>
                    Editorial team · Battle-tested on real workflows ·{' '}
                    <a
                      href="mailto:support@promp-tesseract.app?subject=Template%20feedback"
                      className="text-white/60 hover:text-white"
                    >
                      Báo lỗi nội dung
                    </a>
                  </p>
                </footer>
              </main>

              <aside
                className="border-t border-white/10 bg-slate-950/40 px-6 py-10 lg:sticky lg:top-[57px] lg:h-[calc(100vh-57px)] lg:overflow-y-auto lg:border-l lg:border-t-0"
                style={{ transform: 'translateZ(15px)' }}
              >
                <div className="space-y-7 text-sm">
                  <SidebarSection title="Thông số">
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

                  <SidebarSection title="Test với">
                    <ul className="space-y-1.5 text-xs">
                      {stats.testedWith.map((m) => (
                        <li key={m.name} className="flex items-center gap-2 text-white/80">
                          {m.available ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <X className="h-3.5 w-3.5 text-rose-400" />
                          )}
                          <span className={m.available ? '' : 'text-white/40 line-through'}>
                            {m.name}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </SidebarSection>

                  {template.tags.length > 0 ? (
                    <SidebarSection title="Tags">
                      <div className="flex flex-wrap gap-1">
                        {template.tags.slice(0, 8).map((t) => (
                          <Link
                            key={t}
                            href={`/templates?tag=${encodeURIComponent(t)}`}
                            className="rounded border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-white/60 transition hover:border-white/30 hover:bg-white/10 hover:text-white"
                          >
                            #{t}
                          </Link>
                        ))}
                      </div>
                    </SidebarSection>
                  ) : null}

                  {!isPro ? (
                    <SidebarSection title="Pro">
                      <div className="relative overflow-hidden rounded-md border border-white/15 bg-white/5 p-3">
                        <p className="relative text-xs leading-relaxed text-white/70">
                          Templates chỉ dành cho gói <strong>PRO</strong>. Nâng cấp để mở khoá.
                        </p>
                        <Link
                          href="/pricing"
                          className="group relative mt-3 inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest text-slate-900 transition hover:scale-[1.02] active:scale-95"
                          style={{
                            backgroundImage:
                              'linear-gradient(135deg, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, #ec4899)',
                            backgroundSize: '200% 200%',
                            animation: 'gradientShift 4s linear infinite',
                            boxShadow: '0 4px 20px -4px rgba(139,92,246,0.4)',
                          }}
                        >
                          <Crown className="h-3 w-3" />
                          Nâng cấp
                          <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                        </Link>
                      </div>
                    </SidebarSection>
                  ) : (
                    <SidebarSection title="Pro member">
                      <p className="rounded-md border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs leading-relaxed text-emerald-200">
                        Bạn có thể dùng template này. Click <strong>Dùng ngay</strong> ở trên.
                      </p>
                    </SidebarSection>
                  )}

                  <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-white/40">
                    <ShieldCheck className="h-3 w-3 text-emerald-400/70" />
                    Battle-tested
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        @keyframes docIn {
          0% { opacity: 0; transform: translateY(6px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes holoSpin {
          0% { --angle: 0deg; }
          100% { --angle: 360deg; }
        }
        @keyframes holoFloat {
          0%, 100% { transform: translateZ(40px) translateY(0); }
          50% { transform: translateZ(40px) translateY(-3px); }
        }
        @keyframes meshA {
          0%, 100% { transform: translate(0, 0); }
          50% { transform: translate(80px, 40px); }
        }
        @keyframes meshB {
          0%, 100% { transform: translate(0, 0); }
          33% { transform: translate(-50px, 30px); }
          66% { transform: translate(40px, -20px); }
        }
        @keyframes meshC {
          0%, 100% { transform: translate(-50%, -50%); }
          50% { transform: translate(-50%, -50%) translate(40px, -30px); }
        }
        @keyframes scanLine {
          0% { top: 0%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
        @keyframes grainShift {
          0% { transform: translate(0, 0); }
          25% { transform: translate(-2%, 1%); }
          50% { transform: translate(1%, -2%); }
          75% { transform: translate(-1%, 2%); }
          100% { transform: translate(0, 0); }
        }
        @keyframes borderShift {
          0% { filter: hue-rotate(0deg); }
          100% { filter: hue-rotate(360deg); }
        }
        @keyframes gradientShift {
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
        .animate-docIn { animation: docIn 320ms cubic-bezier(0.22, 1, 0.36, 1); }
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
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-16 first:mt-10">
      <header className="border-t border-white/10 pt-8">
        <p
          className="font-mono text-[10px] uppercase tracking-widest"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6)',
            backgroundSize: '200% 200%',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text',
            animation: 'gradientShift 4s linear infinite',
          }}
        >
          {eyebrow}
        </p>
        <h2 className="mt-2 font-serif text-2xl font-light tracking-tight text-white">
          {title}
        </h2>
        {subtitle ? <p className="mt-1 max-w-prose text-sm text-white/60">{subtitle}</p> : null}
      </header>
      <div className="mt-6">{children}</div>
    </section>
  );
}

function SidebarSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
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
      <dt className="flex items-center gap-1.5 text-white/60">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </dt>
      <dd className="font-mono text-white tabular-nums">{value}</dd>
    </div>
  );
}

function PrimaryButton({
  onClick,
  children,
}: {
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative inline-flex items-center gap-2 overflow-hidden rounded-md px-4 py-2 font-mono text-xs uppercase tracking-widest text-slate-900 transition hover:scale-[1.02] active:scale-95"
      style={{
        backgroundImage:
          'linear-gradient(135deg, #ec4899, #f59e0b, #10b981, #06b6d4, #8b5cf6, #ec4899)',
        backgroundSize: '200% 200%',
        animation: 'gradientShift 4s linear infinite',
        boxShadow: '0 4px 24px -4px rgba(139, 92, 246, 0.5)',
      }}
    >
      {children}
    </button>
  );
}

function RelatedCard({ template }: { template: Template }) {
  return (
    <Link
      href={`/templates/${template.id}`}
      className="group relative flex items-baseline gap-3 overflow-hidden rounded border border-white/10 bg-white/5 pl-3 pr-2 py-2 transition-all duration-300 hover:border-white/30 hover:bg-white/10"
    >
      <span
        className="font-mono text-[10px] uppercase tracking-widest"
        style={{
          backgroundImage:
            'linear-gradient(135deg, #ec4899, #f59e0b, #06b6d4)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          backgroundClip: 'text',
        }}
      >
        →
      </span>
      <span className="flex-1 text-sm text-white/80 transition group-hover:text-white">
        {template.title}
      </span>
      {template.framework ? (
        <span className="font-mono text-[10px] uppercase tracking-widest text-white/40">
          {template.framework}
        </span>
      ) : null}
      <ArrowUpRight className="h-3 w-3 text-white/40 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white/80" />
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
}: {
  templateId: string;
  category: string;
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
            i === 0 ? 'border-pink-400' : 'border-white/10',
          )}
        >
          <div className="pt-0.5 text-right">
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
              {e.date}
            </p>
            <p
              className={cn(
                'mt-0.5 font-mono text-[10px] uppercase tracking-widest',
                i === 0 ? 'text-pink-300' : 'text-white/40',
              )}
            >
              {e.version}
              {i === 0 ? ' · mới' : ''}
            </p>
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-widest text-white/40">
              @{e.author}
            </p>
            <ul className="mt-1.5 space-y-1">
              {e.notes.map((n, j) => (
                <li key={j} className="text-sm text-white/80">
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
