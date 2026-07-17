'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { Link2, Loader2, AlertTriangle, ArrowRight, Copy, Check } from 'lucide-react';
import { Button, Card, Badge } from '@/components/enhance/Select';

interface Step {
  index: number;
  name: string;
  description: string;
  prompt: string;
}

interface ChainResult {
  reasoning: string;
  steps: Step[];
  model: string;
  tokensUsed: number;
}

const EXAMPLES = [
  'Phân tích chiến lược marketing cho quán cà phê mới mở tại TP.HCM',
  'Xây dựng hệ thống recommendation cho e-commerce',
  'Thiết kế chương trình onboarding cho nhân viên mới',
];

export function ChainClient() {
  const { t } = useT();
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ChainResult | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  async function run() {
    setError(null);
    if (!prompt.trim()) {
      setError('Vui lòng nhập prompt.');
      return;
    }
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch('/api/chain', {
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

  async function copyStep(s: Step) {
    await navigator.clipboard.writeText(s.prompt);
    setCopiedIdx(s.index);
    setTimeout(() => setCopiedIdx(null), 1500);
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={4}
          disabled={loading}
          maxLength={3000}
          className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm"
          placeholder="Mô tả task phức tạp của bạn..."
        />
        <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              onClick={() => setPrompt(ex)}
              disabled={loading}
              className="rounded-full bg-secondary px-3 py-1 hover:bg-secondary/70"
            >
              {ex.length > 40 ? ex.slice(0, 40) + '…' : ex}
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
              <Loader2 className="h-4 w-4 animate-spin" /> Đang tách…
            </>
          ) : (
            <>
              <Link2 className="h-4 w-4" /> Tách thành chain
            </>
          )}
        </Button>
      </Card>

      {result ? (
        <Card className="p-6">
          <div className="mb-4 flex items-start gap-3">
            <Badge className="bg-primary/15">{result.steps.length} bước</Badge>
            <p className="text-sm text-muted-foreground">{result.reasoning}</p>
          </div>

          <ol className="space-y-3">
            {result.steps.map((s, i) => (
              <li key={s.index} className="rounded-lg border border-border bg-card/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-primary-foreground text-sm font-bold">
                      {s.index}
                    </span>
                    <h3 className="font-semibold">{s.name}</h3>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => copyStep(s)}>
                    {copiedIdx === s.index ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                    {copiedIdx === s.index ? 'Copied' : 'Copy'}
                  </Button>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{s.description}</p>
                <pre className="mt-2 whitespace-pre-wrap rounded-md bg-secondary/40 p-3 text-xs leading-relaxed">
                  {s.prompt}
                </pre>
                {i < result.steps.length - 1 ? (
                  <div className="mt-2 flex items-center justify-center text-muted-foreground">
                    <ArrowRight className="h-4 w-4" />
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </Card>
      ) : null}
    </div>
  );
}
