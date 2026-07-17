'use client';

import { useEffect } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter, useSearchParams } from 'next/navigation';
import { Sparkles } from 'lucide-react';

const EXAMPLES = [
  { label: 'Viết bài blog', prompt: 'viết bài blog 1500 từ về AI cho doanh nghiệp SME Việt Nam' },
  { label: 'Email chào hàng', prompt: 'viết email chào hàng SaaS tiếng Việt cho CEO doanh nghiệp logistics' },
  { label: 'Explain code', prompt: 'explain this Python code that crashes sometimes — line by line, with examples' },
];

/**
 * Hero "Try it" CTA — scrolls to the enhance workspace and prefills the
 * textarea with a sample prompt. Optionally auto-runs (when `?autorun=1`
 * is already in the URL, e.g. coming from a signup redirect).
 *
 * Renders a cluster of pill-style buttons. Pure client component.
 */
export function HeroTryItCTA() {
  const { t } = useT();
  const router = useRouter();
  const search = useSearchParams();
  const autorun = search.get('autorun') === '1';

  // If we landed with ?autorun=1, fire the example once EnhanceForm mounts.
  // We do this by dispatching a custom event that EnhanceForm listens for.
  useEffect(() => {
    if (!autorun) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById('enhance-workspace');
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.dispatchEvent(new CustomEvent('po:tryit', { detail: { autorun: true } }));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [autorun]);

  function handleClick(prompt: string, shouldAutoRun: boolean) {
    const target = document.getElementById('enhance-workspace');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    // Tell EnhanceForm what to prefill (and whether to run immediately).
    window.dispatchEvent(
      new CustomEvent('po:tryit', { detail: { prompt, autorun: shouldAutoRun } }),
    );
    // Update URL so a refresh restores the state.
    const params = new URLSearchParams(search.toString());
    params.set('example', prompt);
    if (shouldAutoRun) params.set('autorun', '1');
    router.replace(`/?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      <div className="text-sm font-medium text-muted-foreground">
        <Sparkles className="mr-1.5 inline h-3.5 w-3.5 text-primary" />
        Thử ngay — không cần đăng nhập
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => handleClick(ex.prompt, true)}
            className="rounded-full border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-medium text-primary transition hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ex.label}
          </button>
        ))}
      </div>
    </div>
  );
}