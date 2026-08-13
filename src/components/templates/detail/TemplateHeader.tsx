'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { ArrowLeft, ArrowRight, Check, Copy, Lock } from 'lucide-react';
import type { Template } from '@/data/templates';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { StatusBadge } from './StatusBadge';

export type TemplateAuthState = 'anonymous' | 'free' | 'pro';

interface TemplateHeaderProps {
  template: Template;
  categoryName?: string;
  authState: TemplateAuthState;
  copied: boolean;
  used: boolean;
  onClose: () => void;
  onCopy: () => void;
  onUse: () => void;
}

const primaryClass =
  'group inline-flex items-center gap-2 rounded-md border border-white/15 bg-white/95 px-4 py-2 font-mono text-xs uppercase tracking-widest text-slate-900 transition hover:scale-[1.02] hover:border-white/30 hover:bg-white active:scale-95';

export function TemplateHeader({
  template,
  categoryName,
  authState,
  copied,
  used,
  onClose,
  onCopy,
  onUse,
}: TemplateHeaderProps) {
  const { t } = useT();
  const isPro = authState === 'pro';
  const user = authState !== 'anonymous';

  return (
    <header>
      <div className="mb-8 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-white/50 transition hover:text-white"
          aria-label="Quay lại danh sách templates"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Quay lại
        </button>
        {/* Phase B (theme toggle on modal pages): pages without the
            landing Header (e.g. /templates/[id] modal) don't expose
            the global ThemeToggle, so users on those routes were stuck
            on the system default. Inline a toggle here. */}
        <ThemeToggle />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge
          label={isPro ? '· mở khoá' : '· cần pro'}
          isPro={isPro}
          user={user}
        />
        {template.framework ? (
          <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">
            · {template.framework}
          </span>
        ) : null}
        {categoryName ? (
          <span className="font-mono text-[10px] uppercase tracking-widest text-white/50">
            · {categoryName}
          </span>
        ) : null}
      </div>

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

      <div className="mt-8 flex flex-wrap items-center gap-3" style={{ transform: 'translateZ(20px)' }}>
        {isPro ? (
          <button type="button" onClick={onUse} disabled={used} className={primaryClass}>
            {used ? 'Đang mở…' : 'Dùng ngay'}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        ) : authState === 'anonymous' ? (
          <Link href={`/login?next=/templates/${template.id}`} className={primaryClass}>
            <Lock className="h-3.5 w-3.5" />
            Đăng nhập để dùng
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <Link href="/pricing" className={primaryClass}>
            <Lock className="h-3.5 w-3.5" />
            Nâng cấp pro
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        )}
        <button
          type="button"
          onClick={onCopy}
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
          <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 group-hover:translate-x-full" />
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Đã copy' : 'Copy'}
        </button>
      </div>
    </header>
  );
}
