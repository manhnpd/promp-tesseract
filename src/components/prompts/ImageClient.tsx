'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { Sparkles, Loader2, AlertTriangle, Copy, Check } from 'lucide-react';
import { Button, Card, Badge } from '@/components/enhance/Select';

interface ImageResult {
  original: string;
  enhanced: string;
  negative: string;
  parameters: Record<string, string | number>;
  changes: { what: string; why: string }[];
  model: string;
  tokensUsed: number;
}

const EXAMPLES = [
  'a cat in space',
  'mountain landscape at sunset',
  'cyberpunk city street at night',
  'cô gái Việt Nam mặc áo dài',
];

export function ImageClient() {
  const { t } = useT();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageResult | null>(null);
  const [copied, setCopied] = useState(false);

  async function run() {
    setError(null);
    if (!prompt.trim()) {
      setError('Vui lòng nhập prompt.');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/image-enhance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, language: 'vi' }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.error);
      setResult(body);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  async function copyEnhanced() {
    if (!result) return;
    await navigator.clipboard.writeText(result.enhanced);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          disabled={loading}
          maxLength={2000}
          className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm"
          placeholder="Mô tả ý tưởng ảnh..."
        />
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setPrompt(ex)}
              disabled={loading}
              className="rounded-full bg-secondary px-3 py-1 hover:bg-secondary/70"
            >
              {ex}
            </button>
          ))}
        </div>
        {error ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4" /> {error}
          </div>
        ) : null}
        <Button onClick={run} disabled={loading} className="mt-4 w-full">
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tạo…
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" /> Tạo image prompt
            </>
          )}
        </Button>
      </Card>

      {result ? (
        <>
          <Card>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3 sm:px-6">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold">Image Prompt</h2>
                <Badge>{result.model}</Badge>
              </div>
              <Button size="sm" onClick={copyEnhanced}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Đã copy' : 'Copy'}
              </Button>
            </div>
            <div className="p-4 sm:p-6">
              <pre className="whitespace-pre-wrap break-words rounded-lg bg-secondary/40 p-4 text-sm leading-relaxed">
                {result.enhanced}
              </pre>
              {result.negative ? (
                <div className="mt-3">
                  <span className="text-xs font-semibold text-muted-foreground">Negative:</span>
                  <pre className="mt-1 whitespace-pre-wrap rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">
                    {result.negative}
                  </pre>
                </div>
              ) : null}
              {Object.keys(result.parameters).length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {Object.entries(result.parameters).map(([k, v]) => (
                    <Badge key={k} className="font-mono">
                      {k}: {String(v)}
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>
          </Card>

          {result.changes.length > 0 ? (
            <Card className="p-6">
              <h3 className="mb-3 font-semibold">Vì sao có thay đổi</h3>
              <ol className="space-y-2 text-sm">
                {result.changes.map((c, i) => (
                  <li key={i}>
                    <strong>✅ {c.what}</strong> — {c.why}
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
