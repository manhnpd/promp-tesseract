'use client';

import dynamic from 'next/dynamic';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  Gauge,
  Lightbulb,
  Share2,
} from 'lucide-react';
import { Button, Card, Badge } from './Select';
import { DiffView } from './DiffView';
import { ExplainPanel } from './ExplainPanel';
// QualityScore pulls in recharts (~100 KB gz). Lazy-load so the home page
// doesn't pay the cost upfront — only the user who gets an enhance result
// does (and they already have full attention).
const QualityScoreLazy = dynamic(() => import('./QualityScore').then((m) => m.QualityScore), {
  ssr: false,
  loading: () => (
    <div className="h-48 animate-pulse rounded-lg bg-secondary/40" />
  ),
});
import { TestButton } from './TestButton';
import { SavePublishMenu } from './SavePublishMenu';
import { modelLabel } from '@/lib/prompts/enhance-system';
import { useToast } from '@/components/ui/Toast';
import type { EnhanceResponse } from '@/lib/types';

interface Props {
  result: EnhanceResponse;
}

export function EnhanceResult({ result }: Props) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  const [currentEnhanced, setCurrentEnhanced] = useState(result.enhanced);
  const toast = useToast();

  async function copy() {
    try {
      await navigator.clipboard.writeText(currentEnhanced);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* no-op */
    }
  }

  async function share() {
    const url = `${window.location.origin}/gallery`;
    try {
      await navigator.clipboard.writeText(url);
      toast.info('Đã copy link Gallery', 'Bạn có thể publish prompt ở đây!');
    } catch {
      toast.error('Không thể copy');
    }
  }

  return (
    <div className="space-y-4 animate-fade-in">
      <Card className="glass glass-tint-strong relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-500" />
            <h2 className="font-semibold">Prompt tối ưu</h2>
            <Badge>{modelLabel(result.model)}</Badge>
            <Badge>{result.tokensUsed} tokens</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SavePublishMenu result={{ ...result, enhanced: currentEnhanced }} />
            <Button size="sm" variant="outline" onClick={share}>
              <Share2 className="h-4 w-4" />
              <span className="hidden sm:inline">Chia sẻ</span>
            </Button>
            <Button size="sm" onClick={copy}>
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Đã copy' : 'Copy'}
            </Button>
          </div>
        </div>
        <div className="relative">
          {/* Frosted top bar above the long prompt — keeps it readable */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-6 bg-gradient-to-b from-white/60 to-transparent dark:from-black/40" aria-hidden="true" />
          <div className="p-4 sm:p-6">
            <pre className="whitespace-pre-wrap break-words rounded-lg border border-border/40 bg-secondary/40 p-4 text-sm leading-relaxed backdrop-blur-sm">
              {currentEnhanced}
            </pre>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="glass">
          <div className="flex items-center gap-2 border-b border-border/40 px-4 py-3 sm:px-6">
            <Gauge className="h-4 w-4 text-sky-500" />
            <h3 className="font-semibold">Chất lượng prompt</h3>
          </div>
          <div className="p-4 sm:p-6">
            <QualityScoreLazy quality={result.quality} />
          </div>
        </Card>

        <Card className="glass">
          <div className="flex items-center gap-2 border-b border-border/40 px-4 py-3 sm:px-6">
            <Flame className="h-4 w-4 text-rose-500" />
            <h3 className="font-semibold">So sánh thay đổi</h3>
          </div>
          <div className="p-4 sm:p-6">
            <DiffView original={result.original} enhanced={currentEnhanced} />
            <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded bg-rose-500/30" />
                Xóa
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded bg-emerald-500/30" />
                Thêm
              </span>
            </div>
          </div>
        </Card>
      </div>

      <Card className="glass">
        <div className="flex items-center gap-2 border-b border-border/40 px-4 py-3 sm:px-6">
          <Lightbulb className="h-4 w-4 text-amber-500" />
          <h3 className="font-semibold">Vì sao có thay đổi này?</h3>
        </div>
        <div className="p-4 sm:p-6">
          <ExplainPanel changes={result.changes} />
        </div>
      </Card>

      <Card className="glass">
        <div className="flex items-center gap-2 border-b border-border/40 px-4 py-3 sm:px-6">
          <Flame className="h-4 w-4 text-emerald-500" />
          <h3 className="font-semibold">Thử nghiệm</h3>
        </div>
        <div className="space-y-3 p-4 sm:p-6">
          <p className="text-sm text-muted-foreground">
            Gửi prompt vừa tối ưu tới model để xem kết quả thực tế. Nếu chưa hài lòng, dùng
            <strong> Magic Refine</strong> để AI tự sửa lại.
          </p>
          <TestButton
            prompt={currentEnhanced}
            model={result.model}
            onPromptChange={(p) => setCurrentEnhanced(p)}
          />
        </div>
      </Card>
    </div>
  );
}
