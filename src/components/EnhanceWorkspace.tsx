'use client';

import { useEffect, useState } from 'react';
import nextDynamic from 'next/dynamic';
import { useT } from '@/lib/i18n';
import { EnhanceForm } from '@/components/enhance/EnhanceForm';
import { RelativeTime } from '@/components/ui/RelativeTime';
import type { EnhanceResponse } from '@/lib/types';

const STORAGE_KEY = 'prompt_optimizer_history';
const ONBOARD_KEY = 'pt_onboarded_v1';

// Result details are only needed after an enhancement completes. Keep the
// initial editor chunk focused on the form and defer the result UI (including
// its charts and actions) until it is actually rendered.
const EnhanceResult = nextDynamic(
  () => import('@/components/enhance/EnhanceResult').then((m) => ({ default: m.EnhanceResult })),
  { ssr: false, loading: () => null },
);

// OnboardingTour is only ever shown when ?onboard=1 is in the URL
// (a tiny shareable link). Lazy-load it so most visitors never pull
// in the Modal + 4-step component code.
const OnboardingTour = nextDynamic(
  () => import('@/components/onboarding/OnboardingTour').then((m) => ({ default: m.OnboardingTour })),
  { ssr: false, loading: () => null },
);

interface Props {
  defaultExample?: string;
  /** When true, triggers the "Magic" first-3-enhancements onboarding experience. */
  onboard?: boolean;
  /** When true, auto-runs the example on mount (used by ?autorun=1). */
  autorun?: boolean;
}

export function EnhanceWorkspace({ defaultExample, onboard, autorun }: Props = {}) {
  const { t } = useT();
  const [result, setResult] = useState<EnhanceResponse | null>(null);
  const [history, setHistory] = useState<EnhanceResponse[]>([]);
  const [seed] = useState(defaultExample ?? '');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setHistory(JSON.parse(raw) as EnhanceResponse[]);
    } catch {
      /* ignore corrupt cache */
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const shared = params.get('share');
    if (shared) {
      const restored: EnhanceResponse = {
        original: '',
        enhanced: shared,
        changes: [
          { what: 'Khôi phục từ link chia sẻ', why: 'Prompt được chia sẻ bởi người khác.' },
        ],
        quality: { clarity: 0, specificity: 0, completeness: 0, structure: 0, effectiveness: 0 },
        model: 'claude-haiku',
        tokensUsed: 0,
        framework: 'auto',
        createdAt: new Date().toISOString(),
      };
      setResult(restored);
    }
  }, []);

  // Onboarding: when ?onboard=1 is present, fire the Hero CTA right away.
  useEffect(() => {
    if (!onboard || !autorun || !seed) return;
    if (typeof window === 'undefined') return;
    // Mark as onboarded so we don't re-show on subsequent visits
    try {
      localStorage.setItem(ONBOARD_KEY, JSON.stringify({ ts: Date.now() }));
    } catch { /* noop */ }
    // The HeroTryItCTA component already auto-fires `po:tryit` for ?autorun=1.
    // No additional action needed here — this is just a hook for future analytics.
  }, [onboard, autorun, seed]);

  function persist(r: EnhanceResponse) {
    const next = [r, ...history.filter((h) => h.enhanced !== r.enhanced)].slice(0, 10);
    setHistory(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* quota exceeded */
      }
    }
  }

  function handleResult(r: EnhanceResponse | null) {
    setResult(r);
    if (r) persist(r);
  }

  return (
    <div id="enhance-workspace" className="grid grid-cols-1 gap-6">
      {onboard && autorun ? <OnboardingTour /> : null}
      <EnhanceForm onResult={handleResult} defaultPrompt={seed} />
      {result ? <EnhanceResult result={result} /> : null}

      {!result && history.length > 0 ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Lịch sử gần đây ({history.length})
          </h3>
          <div className="grid gap-2">
            {history.map((h, i) => (
              <button
                key={i}
                onClick={() => setResult(h)}
                className="group rounded-lg border border-border bg-card/40 p-3 text-left text-sm hover:border-primary/40 hover:bg-card/70"
              >
                <div className="line-clamp-2 text-foreground/90 group-hover:text-foreground">
                  {h.enhanced}
                </div>
                <div className="mt-1.5 flex items-center gap-3 text-xs text-muted-foreground">
                  <RelativeTime from={h.createdAt} />
                  <span>{h.tokensUsed} tokens</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
