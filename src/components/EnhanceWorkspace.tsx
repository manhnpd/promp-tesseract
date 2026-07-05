'use client';

import { useEffect, useState } from 'react';
import { EnhanceForm } from '@/components/enhance/EnhanceForm';
import { EnhanceResult } from '@/components/enhance/EnhanceResult';
import { RelativeTime } from '@/components/ui/RelativeTime';
import type { EnhanceResponse } from '@/lib/types';

const STORAGE_KEY = 'prompt_optimizer_history';

interface Props {
  defaultExample?: string;
}

export function EnhanceWorkspace({ defaultExample }: Props = {}) {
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
    <div className="grid grid-cols-1 gap-6">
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
