'use client';

import { useMemo, useRef, useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import {
  Sparkles,
  Loader2,
  AlertCircle,
  Download,
  FileJson,
  FileText,
  History,
  Pin,
  RotateCcw,
  Check,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { Button } from './Select';
import { DiffView } from './DiffView';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface Props {
  /** The "current" prompt (the one TestButton sent to the model). */
  enhancedPrompt: string;
  /** Last model output for the current prompt. */
  output: string;
  /** Called when user accepts an improved prompt — parent updates state.
   *  Parameter is the new prompt text that should replace the previous one. */
  onApplied: (_newPrompt: string) => void;
}

interface Iteration {
  id: number;
  feedback: string;
  diagnosis: string;
  improved: string;
  ts: number;
}

interface PendingResult {
  feedback: string;
  diagnosis: string;
  improved: string;
}

let nextIterId = 1;
const newIterId = () => nextIterId++;

/**
 * Magic Refine — multi-turn refinement with history, variant pinning,
 * and conversation export.
 *
 * Each refine() call returns a `PendingResult` that the user can either
 * Apply (which accepts and updates the base) or Discard. Accepted
 * iterations are stored in `iterations` so the user can browse past
 * versions, pin one of them as the new "previousEnhanced" base, or
 * export the whole conversation as Markdown / JSON.
 */
export function MagicRefine({ enhancedPrompt, output, onApplied }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [iterations, setIterations] = useState<Iteration[]>([]);
  /** `feedback` for the next refine() — local form state. */
  const [feedback, setFeedback] = useState('');
  /** Result of the latest refine() — not yet applied. */
  const [pending, setPending] = useState<PendingResult | null>(null);
  /** Base for the next refine(); defaults to the first enhancedPrompt
   *  but can be replaced by pinning a specific iteration. */
  const [basePrompt, setBasePrompt] = useState(enhancedPrompt);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  /** Suppress the parent-`enhancedPrompt`-changes-into-our-base effect
   *  on first render — handled via ref below. */
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const stats = useMemo(() => {
    return {
      iterations: iterations.length,
      accepted: iterations.length, // every iteration was accepted
      lastTs: iterations.length > 0 ? iterations[iterations.length - 1].ts : null,
    };
  }, [iterations]);

  async function refine() {
    setError(null);
    if (!feedback.trim()) {
      setError('Vui lòng mô tả tại sao bạn chưa hài lòng.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousEnhanced: basePrompt,
          previousOutput: output,
          feedback,
          language: 'vi',
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        diagnosis?: string;
        improved?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      setPending({
        feedback,
        diagnosis: body.diagnosis ?? '',
        improved: body.improved ?? '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  function acceptPending() {
    if (!pending?.improved) return;
    const iter: Iteration = {
      id: newIterId(),
      feedback: pending.feedback,
      diagnosis: pending.diagnosis,
      improved: pending.improved,
      ts: Date.now(),
    };
    setIterations((prev) => [...prev, iter]);
    setBasePrompt(pending.improved);
    onApplied(pending.improved);
    setPending(null);
    setFeedback('');
    toast.success('Đã áp dụng iteration ' + iter.id);
  }

  function discardPending() {
    setPending(null);
  }

  function pinIteration(iter: Iteration) {
    setBasePrompt(iter.improved);
    toast.info('Đã pin iteration ' + iter.id + ' làm base');
    setPending(null);
    setFeedback('');
  }

  function reset() {
    if (
      iterations.length > 0 &&
      !window.confirm('Xoá toàn bộ iteration history? Không thể undo.')
    ) {
      return;
    }
    setIterations([]);
    setPending(null);
    setBasePrompt(enhancedPrompt);
    setFeedback('');
  }

  function exportAs(format: 'md' | 'json') {
    const blob = buildExport(iterations, basePrompt, format);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magic-refine-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportOpen(false);
  }

  return (
    <div className="space-y-3 rounded-lg border border-border bg-secondary/20 p-4">
      {/* Header — title + counters + action menu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-semibold">Magic Refine</span>
          {stats.iterations > 0 ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] tabular-nums text-primary">
              {stats.iterations} iteration
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {/* Export dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              disabled={iterations.length === 0}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
              title="Export"
            >
              <Download className="h-3 w-3" />
              <span>Export</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            {exportOpen && iterations.length > 0 ? (
              <div className="absolute right-0 z-10 mt-1 w-44 rounded-lg border border-border bg-background py-1 shadow-lg">
                <button
                  type="button"
                  onClick={() => exportAs('md')}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-secondary"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() => exportAs('json')}
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm hover:bg-secondary"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  JSON (.json)
                </button>
              </div>
            ) : null}
          </div>
          {iterations.length > 0 ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-secondary"
              title="Reset history"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          ) : null}
        </div>
      </div>

      {/* Feedback form */}
      <div className="space-y-2">
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={`Tại sao output chưa tốt? VD: 'cần ngắn hơn', 'thêm ví dụ cụ thể'…${
            basePrompt !== enhancedPrompt ? ' (đang refine từ iteration đã pin)' : ''
          }`}
          rows={3}
          disabled={loading}
          maxLength={2000}
          className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
        />
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-muted-foreground">
            Refine từ base hiện tại. Pin iteration cũ để thử hướng khác.
          </p>
          <Button size="sm" variant="outline" onClick={refine} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang phân tích…
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" />
                {iterations.length === 0 ? 'Magic Refine' : 'Refine tiếp'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Pending result — current iteration awaiting accept/cancel */}
      {pending ? (
        <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
          <div className="flex items-start gap-2 text-sm">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <div className="font-semibold">Chẩn đoán mới</div>
              <p className="text-muted-foreground">{pending.diagnosis}</p>
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold">So sánh với base hiện tại:</div>
            <DiffView original={basePrompt} enhanced={pending.improved} />
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={acceptPending}>
              <Check className="h-3.5 w-3.5" />
              Áp dụng
            </Button>
            <Button size="sm" variant="outline" onClick={discardPending}>
              Huỷ
            </Button>
          </div>
        </div>
      ) : null}

      {/* History (collapsible) — list all accepted iterations */}
      {iterations.length > 0 ? (
        <div className="rounded-lg border border-border bg-background/40">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-secondary"
          >
            <span className="flex items-center gap-1.5">
              {historyOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
              <History className="h-3 w-3" />
              Iteration history ({iterations.length})
            </span>
            <span className="text-[10px]">bấm để mở</span>
          </button>
          {historyOpen ? (
            <ol className="space-y-2 border-t border-border p-2">
              {iterations.map((iter, i) => {
                const isCurrentBase = iter.improved === basePrompt;
                return (
                  <li
                    key={iter.id}
                    className={cn(
                      'rounded-lg border p-2 text-xs',
                      isCurrentBase
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-border bg-secondary/20',
                    )}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px]">
                          #{i + 1}
                        </span>
                        <span className="text-muted-foreground">
                          {new Date(iter.ts).toLocaleTimeString('vi-VN')}
                        </span>
                        {isCurrentBase ? (
                          <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-primary">
                            đang dùng
                          </span>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
                        {!isCurrentBase ? (
                          <button
                            type="button"
                            onClick={() => pinIteration(iter)}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 hover:bg-secondary"
                            title="Pin làm base cho refine tiếp theo"
                          >
                            <Pin className="h-3 w-3" />
                            Pin
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <details>
                      <summary className="cursor-pointer text-muted-foreground">
                        Feedback: <span className="italic">"{iter.feedback}"</span>
                      </summary>
                      <div className="mt-2 space-y-1 pl-2">
                        <p className="text-muted-foreground">
                          <span className="font-semibold">Chẩn đoán:</span> {iter.diagnosis}
                        </p>
                        <details>
                          <summary className="cursor-pointer text-muted-foreground">
                            Improved prompt (bấm để xem)
                          </summary>
                          <pre className="mt-1 max-h-48 overflow-auto rounded bg-background p-2 text-[11px] leading-relaxed">
                            {iter.improved}
                          </pre>
                        </details>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function buildExport(
  iterations: Iteration[],
  basePrompt: string,
  format: 'md' | 'json',
): Blob {
  if (format === 'json') {
    const payload = {
      exportedAt: new Date().toISOString(),
      finalBase: basePrompt,
      iterations: iterations.map((it, i) => ({
        index: i + 1,
        timestamp: new Date(it.ts).toISOString(),
        feedback: it.feedback,
        diagnosis: it.diagnosis,
        improved: it.improved,
      })),
    };
    return new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
  }
  // Markdown
  const lines: string[] = [
    '# Magic Refine conversation',
    '',
    `*Exported ${new Date().toISOString()}*`,
    '',
    '## Base prompt (final)',
    '',
    '```',
    basePrompt,
    '```',
    '',
    `## Iterations (${iterations.length})`,
    '',
  ];
  iterations.forEach((it, i) => {
    lines.push(`### #${i + 1} — ${new Date(it.ts).toISOString()}`);
    lines.push('');
    lines.push('**Feedback:**');
    lines.push('');
    lines.push(`> ${it.feedback}`);
    lines.push('');
    lines.push('**Diagnosis:**');
    lines.push('');
    lines.push(it.diagnosis);
    lines.push('');
    lines.push('**Improved:**');
    lines.push('');
    lines.push('```');
    lines.push(it.improved);
    lines.push('```');
    lines.push('');
  });
  return new Blob([lines.join('\n')], { type: 'text/markdown' });
}
