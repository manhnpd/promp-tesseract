'use client';

import { useState } from 'react';
import { Sparkles, Loader2, AlertCircle } from 'lucide-react';
import { Button } from './Select';

interface Props {
  enhancedPrompt: string;
  output: string;
  onApplied: (newPrompt: string) => void;
}

export function MagicRefine({ enhancedPrompt, output, onApplied }: Props) {
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnosis, setDiagnosis] = useState<string | null>(null);
  const [improved, setImproved] = useState<string | null>(null);

  async function refine() {
    setError(null);
    setDiagnosis(null);
    setImproved(null);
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
          previousEnhanced: enhancedPrompt,
          previousOutput: output,
          feedback,
          language: 'vi',
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.message || body.error || 'Refine failed');
      setDiagnosis(body.diagnosis);
      setImproved(body.improved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setLoading(false);
    }
  }

  if (improved) {
    return (
      <div className="space-y-3 rounded-lg border border-border bg-secondary/30 p-4">
        <div className="flex items-start gap-2 text-sm">
          <AlertCircle className="mt-0.5 h-4 w-4 text-amber-500" />
          <div>
            <div className="font-semibold">Chẩn đoán</div>
            <p className="text-muted-foreground">{diagnosis}</p>
          </div>
        </div>
        <div>
          <div className="mb-1 text-sm font-semibold">Prompt cải tiến:</div>
          <pre className="whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-xs leading-relaxed">
            {improved}
          </pre>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => {
              onApplied(improved);
              setImproved(null);
              setDiagnosis(null);
              setFeedback('');
            }}
          >
            Áp dụng prompt mới
          </Button>
          <Button size="sm" variant="outline" onClick={() => { setImproved(null); setDiagnosis(null); }}>
            Huỷ
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <textarea
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
        placeholder="Tại sao output chưa tốt? Bạn muốn thay đổi gì? Ví dụ: 'cần ngắn gọn hơn', 'thêm ví dụ cụ thể'..."
        rows={3}
        disabled={loading}
        className="w-full resize-y rounded-lg border border-input bg-background p-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
        maxLength={2000}
      />
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
      <Button size="sm" variant="outline" onClick={refine} disabled={loading}>
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Đang phân tích...
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" /> Magic Refine
          </>
        )}
      </Button>
    </div>
  );
}
