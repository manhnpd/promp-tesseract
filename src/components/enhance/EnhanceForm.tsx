'use client';

import { Sparkles, Loader2, AlertTriangle, Check } from 'lucide-react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useEffect, useState, useRef } from 'react';
import { Button, Card } from './Select';
import { EnhanceControls } from './EnhanceControls';
import { UpgradeModal } from '@/components/billing/UpgradeModal';
import type { EnhanceRequest, EnhanceResponse } from '@/lib/types';

interface Props {
  onResult: (_r: EnhanceResponse | null) => void;
  defaultPrompt?: string;
}

const EXAMPLES = [
  'viết bài về AI cho doanh nghiệp',
  'explain quantum computing to a 10 year old',
  'fix this Python code that crashes sometimes',
  'thiết kế logo cho quán cà phê',
];

export function EnhanceForm({ onResult, defaultPrompt }: Props) {
  const { t } = useT();
  const [prompt, setPrompt] = useState(defaultPrompt ?? '');
  const [opts, setOpts] = useState<Partial<EnhanceRequest>>({
    framework: 'auto',
    model: 'claude-haiku',
    granularity: 'moderate',
    language: 'vi',
    outputFormat: 'markdown',
    persona: 'general',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [draftSaved, setDraftSaved] = useState(false);
  const [upgradeModal, setUpgradeModal] = useState<{ open: boolean; reason: 'quota' | 'rate_limit'; resetAt?: string }>(
    { open: false, reason: 'quota' },
  );
  const draftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-save draft to localStorage
  useEffect(() => {
    if (!prompt) {
      setDraftSaved(false);
      if (typeof window !== 'undefined') localStorage.removeItem('enhance_draft');
      return;
    }
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem('enhance_draft', prompt);
        setDraftSaved(true);
      } catch {
        /* noop */
      }
    }, 600);
    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [prompt]);

  // Keyboard shortcut: Cmd/Ctrl+Enter to run
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!loading) run();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, prompt]);

  // Load draft on mount (only when no defaultPrompt was passed in)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (defaultPrompt) return; // explicit prompt wins
    const draft = localStorage.getItem('enhance_draft');
    if (draft && draft.length > 10) {
      setPrompt(draft);
      setDraftSaved(true);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for Hero "Try it" CTA — prefill + optional autorun
  useEffect(() => {
    function onTryIt(e: Event) {
      const detail = (e as CustomEvent<{ prompt?: string; autorun?: boolean }>).detail;
      if (detail?.prompt) {
        setPrompt(detail.prompt);
        // Clear stored draft so it doesn't reappear next visit
        try {
          localStorage.removeItem('enhance_draft');
        } catch { /* noop */ }
        setDraftSaved(false);
      }
      if (detail?.autorun) {
        // Wait one tick so prompt state settles before run()
        window.setTimeout(() => run(), 50);
      }
    }
    window.addEventListener('po:tryit', onTryIt);
    return () => window.removeEventListener('po:tryit', onTryIt);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function run() {
    setError(null);
    setWarning(null);

    if (!prompt.trim()) {
      setError('Vui lòng nhập prompt cần tối ưu.');
      return;
    }

    setLoading(true);
    onResult(null);
    // Streaming placeholder — UI shows partial output as it arrives.
    let streamingResult: EnhanceResponse | null = null;
    try {
      const res = await fetch('/api/enhance/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, ...opts } satisfies EnhanceRequest),
      });
      if (res.headers.get('X-Sensitive-Warning') === '1') {
        setWarning(
          'Phát hiện dữ liệu nhạy cảm trong prompt (API key, email...). Nên xóa trước khi gửi đến LLM công cộng.',
        );
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const errMsg = body.message || body.error || `Request failed (${res.status})`;

        // Quota exceeded (authenticated): open inline upgrade modal
        if (body.error === 'token_quota_exceeded') {
          setUpgradeModal({ open: true, reason: 'quota', resetAt: body.resetAt });
          return;
        }
        // Rate limited (anonymous): open upgrade modal with signup CTA
        if (body.error === 'rate_limited') {
          setUpgradeModal({ open: true, reason: 'rate_limit' });
          return;
        }

        // Legacy free-tier Gemini message fallback (matches old wording)
        const isQuota =
          (typeof errMsg === 'string' &&
            (errMsg.toLowerCase().includes('quota') ||
              errMsg.toLowerCase().includes('429') ||
              errMsg.toLowerCase().includes('rate limit'))) ||
          body.error === 'quota_exceeded';
        if (isQuota) {
          setUpgradeModal({ open: true, reason: 'quota' });
          return;
        }
        throw new Error(errMsg);
      }
      // Parse SSE — the server emits `event: <name>\ndata: <json>` blocks.
      const reader = res.body?.getReader();
      if (!reader) throw new Error('No response stream.');
      const decoder = new TextDecoder();
      let buffer = '';
      let finalResponse: EnhanceResponse | null = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf('\n\n')) !== -1) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const event = parseSseEvent(raw);
          if (!event) continue;
          if (event.event === 'chunk') {
            const data = event.data as { text?: string } | null;
            const text = data?.text ?? '';
            if (text) {
              if (!streamingResult) {
                streamingResult = {
                  original: prompt,
                  enhanced: text,
                  changes: [],
                  quality: {
                    clarity: 0, specificity: 0, completeness: 0, structure: 0, effectiveness: 0,
                  },
                  model: opts.model ?? 'gemini-flash',
                  tokensUsed: 0,
                  framework: opts.framework ?? 'auto',
                  createdAt: new Date().toISOString(),
                };
              } else {
                streamingResult.enhanced += text;
              }
              onResult({ ...streamingResult });
            }
          } else if (event.event === 'done') {
            const data = event.data as
              | { full?: EnhanceResponse; model?: string; tokens?: number }
              | null;
            if (data?.full) {
              finalResponse = data.full;
            } else if (streamingResult && data) {
              finalResponse = {
                ...streamingResult,
                model: (data.model ?? streamingResult.model) as EnhanceResponse['model'],
                tokensUsed: data.tokens ?? 0,
              };
            }
          } else if (event.event === 'error') {
            const data = event.data as { message?: string } | null;
            const message = data?.message ?? 'ai_failed';
            if (message.includes('daily_token_limit_exceeded')) {
              setUpgradeModal({ open: true, reason: 'quota' });
              return;
            }
            throw new Error(message);
          }
        }
      }
      if (finalResponse) {
        onResult(finalResponse);
      } else if (streamingResult) {
        onResult(streamingResult);
      } else {
        throw new Error('No response received from stream.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="glass glass-tint-soft overflow-hidden">
      <UpgradeModal
        open={upgradeModal.open}
        onClose={() => setUpgradeModal((m) => ({ ...m, open: false }))}
        reason={upgradeModal.reason}
        resetAt={upgradeModal.resetAt}
      />
      <div className="border-b border-border/60 bg-secondary/30 p-4 sm:p-6">
        <EnhanceControls
          value={opts}
          onChange={setOpts}
          disabled={loading}
        />
      </div>

      <div className="p-4 sm:p-6">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Paste prompt của bạn ở đây…&#10;Ví dụ: viết bài về AI cho doanh nghiệp nhỏ"
          rows={5}
          disabled={loading}
          aria-label="Prompt cần tối ưu"
          className="glass glass-sm w-full resize-y rounded-lg border-border/40 bg-background p-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
          maxLength={4000}
        />
        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-2">
            <span>{prompt.length} / 4000</span>
            {draftSaved ? (
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3" /> Đã lưu nháp
              </span>
            ) : null}
            <kbd className="hidden rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] sm:inline">
              ⌘ + Enter
            </kbd>
          </span>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                type="button"
                className="rounded-full bg-secondary px-2.5 py-1 hover:bg-secondary/70"
                onClick={() => setPrompt(ex)}
                disabled={loading}
              >
                {ex.length > 32 ? ex.slice(0, 32) + '…' : ex}
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {warning ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{warning}</span>
          </div>
        ) : null}

        <Button
          size="lg"
          className="mt-4 w-full text-base"
          onClick={run}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tối ưu…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> {t('enhance.cta.enhance')}
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}

/**
 * Parse one SSE event block (text between two blank lines).
 * Returns null for comment lines (starting with `:`) or malformed
 * blocks — keeps the parser tolerant of partial reads.
 */
interface ParsedSseEvent {
  event: string;
  data: unknown;
}

function parseSseEvent(block: string): ParsedSseEvent | null {
  let eventName = 'message';
  const dataLines: string[] = [];
  for (const line of block.split('\n')) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = line.slice(0, colon);
    const value = line.slice(colon + 1).trimStart();
    if (field === 'event') eventName = value;
    else if (field === 'data') dataLines.push(value);
  }
  if (dataLines.length === 0) return null;
  const dataStr = dataLines.join('\n');
  try {
    return { event: eventName, data: JSON.parse(dataStr) };
  } catch {
    return null;
  }
}
