'use client';

import { useMemo, useState } from 'react';
import { useT } from '@/lib/i18n';
import type { Template } from '@/data/templates';
import { cn } from '@/lib/utils';
import { CopyButton } from './CopyButton';
import { DetailSection } from './TemplateChangelog';
import { useTypewriter } from './useTypewriter';

interface TemplatePromptProps {
  template: Template;
  tokens: number;
}

export function TemplatePrompt({ template, tokens }: TemplatePromptProps) {
  const { t } = useT();
  const [showPrompt, setShowPrompt] = useState(true);
  const [visibleText, isDone] = useTypewriter(showPrompt ? template.prompt : '', 4);
  const promptLines = useMemo(() => template.prompt.split('\n'), [template.prompt]);
  const visibleCharacters = showPrompt ? visibleText.length : template.prompt.length;

  const visibleLines = useMemo(() => {
    let lineStart = 0;
    return promptLines.map((line) => {
      const typedPast = Math.max(0, visibleCharacters - lineStart);
      lineStart += line.length + 1;
      return line.slice(0, typedPast);
    });
  }, [promptLines, visibleCharacters]);

  function togglePreview() {
    if (showPrompt && isDone) {
      setShowPrompt(false);
      requestAnimationFrame(() => setShowPrompt(true));
      return;
    }
    setShowPrompt((value) => !value);
  }

  return (
    <DetailSection
      eyebrow="Nội dung"
      title="Prompt"
      subtitle="Mẫu prompt hoàn chỉnh — copy rồi tinh chỉnh theo use case của bạn."
    >
      <div
        className="relative overflow-hidden rounded-sm border border-border dark:border-white/10 bg-slate-950/80"
        style={{
          transform: 'translateZ(10px)',
          boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 0 40px -8px rgba(139,92,246,0.4)',
        }}
      >
        <div
          className="absolute inset-x-0 top-0 h-px"
          style={{
            background:
              'linear-gradient(90deg, transparent, #ec4899 20%, #f59e0b 40%, #10b981 60%, #06b6d4 80%, transparent)',
          }}
        />
        <div className="flex items-center gap-1.5 border-b border-border dark:border-white/10 px-4 py-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          <span className="ml-2 font-mono text-[9px] uppercase tracking-widest text-white/30">
            prompt.txt
          </span>
        </div>
        <pre className="overflow-x-auto whitespace-pre-wrap p-6 font-mono text-[13px] leading-relaxed text-white/90">
          {visibleLines.map((visibleLine, index) => (
            <span
              key={`${index}-${promptLines[index]?.length ?? 0}`}
              className={cn('flex', index % 2 === 0 && 'bg-white/[0.015]')}
            >
              <span
                className="select-none pr-4 text-right text-white/30 tabular-nums"
                style={{ minWidth: '2.5rem' }}
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="flex-1 whitespace-pre-wrap">{visibleLine || ' '}</span>
            </span>
          ))}
        </pre>
        {showPrompt && !isDone ? (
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
      <div className="mt-3 flex items-center gap-3 font-mono text-[10px] uppercase tracking-widest text-muted-foreground dark:text-white/40">
        <span>{template.prompt.length} chars</span>
        <span>·</span>
        <span>~{Math.max(8, Math.round(tokens / 60))}s gen</span>
        <span>·</span>
        <button
          type="button"
          onClick={togglePreview}
          className="hover:text-foreground/80 dark:text-white/70"
        >
          {showPrompt && !isDone ? 'Tạm dừng' : 'Xem thử'}
        </button>
        <span>·</span>
        <CopyButton text={template.prompt} className="hover:text-foreground/80 dark:text-white/70" />
      </div>
    </DetailSection>
  );
}
