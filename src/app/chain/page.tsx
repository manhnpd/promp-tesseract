/**
 * Prompt chaining UI — C2 of the GTM plan.
 *
 * /chain lets users build a multi-step prompt pipeline:
 *   step 1: research → step 2: draft → step 3: critique → step 4: rewrite
 * Each step runs against an AI model and the output is piped into
 * the next step. The server endpoint (POST /api/chain) accepts
 * the steps array and returns the final result.
 *
 * This is a minimal v1 UI: a list editor for steps, a "Run chain"
 * button, a results panel. Save/load to the dashboard is a
 * follow-up (would need a new "chains" table).
 */
'use client';

import { useState, useCallback } from 'react';
import { Plus, Trash2, Play, Loader2 } from 'lucide-react';

interface ChainStep {
  id: string;
  name: string;
  prompt: string;
  model: 'gemini-flash' | 'claude-haiku' | 'gpt-4o-mini';
}

interface ChainResult {
  step_id: string;
  step_name: string;
  output: string;
  tokens_in: number;
  tokens_out: number;
}

const MODELS: ChainStep['model'][] = ['gemini-flash', 'claude-haiku', 'gpt-4o-mini'];

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

const DEFAULT_STEPS: ChainStep[] = [
  { id: uid(), name: 'Research', prompt: 'Tìm 3 điểm chính về {topic}', model: 'gemini-flash' },
  { id: uid(), name: 'Draft', prompt: 'Dựa trên nghiên cứu, viết bản nháp', model: 'gemini-flash' },
  { id: uid(), name: 'Critique', prompt: 'Phê bình bản nháp: chỗ nào yếu?', model: 'gemini-flash' },
  { id: uid(), name: 'Rewrite', prompt: 'Viết lại bản nháp, khắc phục điểm yếu', model: 'gemini-flash' },
];

export default function ChainPage() {
  const [topic, setTopic] = useState('');
  const [steps, setSteps] = useState<ChainStep[]>(DEFAULT_STEPS);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ChainResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const addStep = useCallback(() => {
    setSteps((s) => [
      ...s,
      { id: uid(), name: `Step ${s.length + 1}`, prompt: '', model: 'gemini-flash' },
    ]);
  }, []);

  const removeStep = useCallback((id: string) => {
    setSteps((s) => s.filter((x) => x.id !== id));
  }, []);

  const updateStep = useCallback(
    (id: string, patch: Partial<ChainStep>) => {
      setSteps((s) => s.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    },
    [],
  );

  const run = useCallback(async () => {
    setBusy(true);
    setError(null);
    setResults([]);
    try {
      const res = await fetch('/api/chain', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          topic,
          steps: steps.map((s) => ({
            name: s.name,
            prompt: s.prompt,
            model: s.model,
          })),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json();
      setResults(data.results ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'unknown');
    } finally {
      setBusy(false);
    }
  }, [topic, steps]);

  return (
    <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <h1 className="text-3xl font-bold">Prompt chaining</h1>
      <p className="mt-1 text-muted-foreground">
        Nối nhiều prompt thành 1 pipeline. Output của step trước được đưa vào step sau.
      </p>

      <div className="mt-6">
        <label className="block text-sm font-medium mb-1">Chủ đề</label>
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="ví dụ: chiến lược marketing cho startup B2B SaaS"
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
        />
      </div>

      <div className="mt-6 space-y-3">
        {steps.map((s, i) => (
          <div key={s.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                  {i + 1}
                </span>
                <input
                  type="text"
                  value={s.name}
                  onChange={(e) => updateStep(s.id, { name: e.target.value })}
                  placeholder="Tên step"
                  className="rounded border border-border bg-card px-2 py-1 text-sm font-medium"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={s.model}
                  onChange={(e) => updateStep(s.id, { model: e.target.value as ChainStep['model'] })}
                  className="rounded border border-border bg-card px-2 py-1 text-xs"
                >
                  {MODELS.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => removeStep(s.id)}
                  className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  aria-label="Xoá step"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            <textarea
              value={s.prompt}
              onChange={(e) => updateStep(s.id, { prompt: e.target.value })}
              placeholder={'Prompt cho step này. Dùng {input} để tham chiếu output của step trước.'}
              rows={3}
              className="w-full rounded border border-border bg-card px-2 py-1.5 text-xs font-mono"
            />
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={addStep}
          className="inline-flex items-center gap-1 rounded-lg border border-dashed border-border bg-card px-3 py-2 text-sm hover:border-primary"
        >
          <Plus className="h-4 w-4" />
          Thêm step
        </button>
        <button
          type="button"
          onClick={run}
          disabled={busy || steps.length === 0 || !topic.trim()}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Chạy chain
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {results.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold">Kết quả</h2>
          <div className="space-y-4">
            {results.map((r) => (
              <article key={r.step_id} className="rounded-xl border border-border bg-card p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-semibold">{r.step_name}</h3>
                  <div className="text-xs text-muted-foreground">
                    {r.tokens_in}↑ {r.tokens_out}↓
                  </div>
                </div>
                <pre className="whitespace-pre-wrap rounded bg-muted/40 p-3 text-sm font-mono">
                  {r.output}
                </pre>
              </article>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
