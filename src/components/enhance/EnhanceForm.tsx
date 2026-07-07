'use client';

import { Sparkles, Loader2, AlertTriangle, Save, Check } from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import { Button, Card } from './Select';
import { EnhanceControls } from './EnhanceControls';
import type { EnhanceRequest, EnhanceResponse } from '@/lib/types';

interface Props {
  onResult: (r: EnhanceResponse | null) => void;
  defaultPrompt?: string;
}

const EXAMPLES = [
  'viết bài về AI cho doanh nghiệp',
  'explain quantum computing to a 10 year old',
  'fix this Python code that crashes sometimes',
  'thiết kế logo cho quán cà phê',
];

export function EnhanceForm({ onResult, defaultPrompt }: Props) {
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

  // Load draft on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const draft = localStorage.getItem('enhance_draft');
    if (draft && draft.length > 10 && !defaultPrompt) {
      setPrompt(draft);
      setDraftSaved(true);
    }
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
    try {
      const res = await fetch('/api/enhance', {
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
        const isQuota =
          (typeof errMsg === 'string' &&
            (errMsg.toLowerCase().includes('quota') ||
              errMsg.toLowerCase().includes('429') ||
              errMsg.toLowerCase().includes('rate limit'))) ||
          body.error === 'quota_exceeded';
        if (isQuota) {
          throw new Error(
            'Đã hết quota Gemini free-tier (20 yêu cầu/ngày). Đợi vài giây rồi thử lại, hoặc thêm API key của bạn ở /settings → API Keys để dùng model riêng (Claude/OpenAI/Gemini Pro).',
          );
        }
        throw new Error(errMsg);
      }
      const data = (await res.json()) as EnhanceResponse;
      onResult(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="glass glass-tint-soft overflow-hidden">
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
          className="glass glass-sm w-full resize-y rounded-lg border-border/40 p-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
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
              <Sparkles className="h-4 w-4" /> Tối ưu prompt
            </>
          )}
        </Button>
      </div>
    </Card>
  );
}
