'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Template } from '@/data/templates';
import { TEMPLATE_CATEGORIES } from '@/data/templates';
import { addRecentlyUsed } from '@/app/templates/[id]/recently-used';
import { useToast } from '@/components/ui/Toast';
import { copyTextToClipboard } from './CopyButton';
import { TemplateChangelog } from './TemplateChangelog';
import { TemplateCTASidebar, type TemplateStats } from './TemplateCTASidebar';
import { TemplateHeader, type TemplateAuthState } from './TemplateHeader';
import { trackUse } from '@/lib/templates-analytics';
import { TemplatePrompt } from './TemplatePrompt';
import { TemplateRelated } from './TemplateRelated';
import { useHologramTilt } from './useHologramTilt';

interface TemplateDetailModalProps {
  template: Template;
  related: Template[];
  stats: TemplateStats;
  authState: TemplateAuthState;
}

export function TemplateDetailModal({
  template,
  related,
  stats,
  authState,
}: TemplateDetailModalProps) {
  const router = useRouter();
  const toast = useToast();
  const cardRef = useRef<HTMLDivElement>(null);
  const [tilt, light] = useHologramTilt(cardRef);
  const [copied, setCopied] = useState(false);
  const [used, setUsed] = useState(false);

  const close = useCallback(() => {
    if (window.history.length > 1) router.back();
    else router.push('/templates');
  }, [router]);

  useEffect(() => {
    const previousOverflow = document.documentElement.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKeyDown);
    document.documentElement.style.overflow = 'hidden';
    // Fire-and-forget telemetry: a 'view' event when the modal mounts.
    trackUse(template.id, 'view');
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.documentElement.style.overflow = previousOverflow;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [close]);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (!used) return;
    const timer = setTimeout(() => setUsed(false), 3000);
    return () => clearTimeout(timer);
  }, [used]);

  async function copyPrompt() {
    try {
      await copyTextToClipboard(template.prompt);
      setCopied(true);
      toast.success('Đã copy prompt vào clipboard');
    } catch {
      toast.error('Không thể copy — vui lòng copy thủ công');
    }
  }

  function useTemplate() {
    if (authState !== 'pro' || used) return;
    setUsed(true);
    addRecentlyUsed(template.id);
    router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
  }

  const categoryName = TEMPLATE_CATEGORIES.find(
    (category) => category.id === template.category,
  )?.name;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tpl-title"
      className="fixed inset-0 z-50 overflow-y-auto"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      style={{
        background:
          'radial-gradient(at 50% 0%, rgba(88,28,135,0.55), transparent 60%), radial-gradient(at 0% 100%, rgba(190,24,93,0.35), transparent 50%), radial-gradient(at 100% 100%, rgba(6,182,212,0.35), transparent 50%), #050308',
      }}
    >
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.07] mix-blend-overlay"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml;utf8,<svg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>\")",
          animation: 'grainShift 1.2s steps(4) infinite',
        }}
      />
      <div className="pointer-events-none fixed inset-0">
        <div
          className="absolute -left-40 top-1/4 h-[40rem] w-[40rem] rounded-full opacity-50 blur-3xl"
          style={{
            background: 'radial-gradient(circle, #d946ef, transparent 70%)',
            animation: 'meshA 22s ease-in-out infinite',
          }}
        />
        <div
          className="absolute bottom-0 right-0 h-[36rem] w-[36rem] rounded-full opacity-50 blur-3xl"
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

      <div className="relative mx-auto my-8 max-w-6xl p-2" style={{ perspective: '1400px' }}>
        <div
          ref={cardRef}
          className="relative cursor-default rounded-2xl animate-docIn"
          style={{
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            transformStyle: 'preserve-3d',
            transition: 'transform 120ms ease-out',
          }}
        >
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
          <div className="relative overflow-hidden rounded-2xl bg-slate-950/85 text-stone-100 backdrop-blur-2xl">
            <div
              className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
              style={{
                background: `radial-gradient(circle at ${light.x}% ${light.y}%, rgba(255,255,255,0.16), transparent 28%)`,
              }}
            />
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
                top: 0,
              }}
            />

            <div className="relative grid lg:grid-cols-[1fr_300px]">
              <main className="px-6 py-10 sm:px-12 sm:py-16">
                <TemplateHeader
                  template={template}
                  categoryName={categoryName}
                  authState={authState}
                  copied={copied}
                  used={used}
                  onClose={close}
                  onCopy={copyPrompt}
                  onUse={useTemplate}
                />
                <TemplatePrompt template={template} tokens={stats.tokens} />
                <TemplateChangelog template={template} />
                <TemplateRelated related={related} />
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
              <TemplateCTASidebar template={template} stats={stats} authState={authState} />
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
        .animate-docIn { animation: docIn 320ms cubic-bezier(0.22, 1, 0.36, 1); }
        .animate-blink { animation: blink 1s steps(2, end) infinite; }
      `}</style>
    </div>
  );
}

export default TemplateDetailModal;
