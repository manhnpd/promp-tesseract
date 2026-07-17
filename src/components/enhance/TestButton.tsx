'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { FlaskConical, Loader2 } from 'lucide-react';
import { Button } from './Select';
import { MagicRefine } from './MagicRefine';
import type { AIModel } from '@/lib/types';

interface Props {
  prompt: string;
  model?: AIModel;
  onPromptChange?: (_newPrompt: string) => void;
}

export function TestButton({ prompt, model = 'claude-haiku', onPromptChange }: Props) {
  const { t } = useT();
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ model: string; tokens: number; ms: number } | null>(null);
  const [showRefine, setShowRefine] = useState(false);
  const [currentPrompt, setCurrentPrompt] = useState(prompt);

  async function run() {
    setError(null);
    setOutput(null);
    setShowRefine(false);
    setLoading(true);
    try {
      const res = await fetch('/api/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: currentPrompt, model }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || body.error || 'Test failed');
      }
      const data = (await res.json()) as {
        output: string;
        model: string;
        tokensUsed: number;
        durationMs: number;
      };
      setOutput(data.output);
      setMeta({ model: data.model, tokens: data.tokensUsed, ms: data.durationMs });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={run} disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Đang test…
            </>
          ) : (
            <>
              <FlaskConical className="h-4 w-4" /> Test prompt này
            </>
          )}
        </Button>
        {output ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowRefine((s) => !s)}
          >
            {showRefine ? 'Đóng Magic Refine' : '✨ Không hài lòng? Magic Refine'}
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {output !== null ? (
        <>
          <div className="rounded-lg border border-border bg-secondary/40 p-4">
            {meta ? (
              <div className="mb-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>Model: <strong>{meta.model}</strong></span>
                <span>{meta.tokens} tokens</span>
                <span>{meta.ms}ms</span>
              </div>
            ) : null}
            <div className="whitespace-pre-wrap text-sm leading-relaxed">{output}</div>
          </div>

          {showRefine ? (
            <MagicRefine
              enhancedPrompt={currentPrompt}
              output={output}
              onApplied={(p) => {
                setCurrentPrompt(p);
                setOutput(null);
                if (onPromptChange) onPromptChange(p);
              }}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
