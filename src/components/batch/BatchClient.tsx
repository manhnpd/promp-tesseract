'use client';

import { useState, useRef, useCallback, type DragEvent } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  FileText,
  Download,
  Trash2,
  AlertTriangle,
  Loader2,
  Sparkles,
  Check,
  X,
  FileUp,
} from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

interface BatchItem {
  original: string;
  enhanced?: string;
  changes?: { what: string; why: string }[];
  quality?: {
    clarity: number;
    specificity: number;
    completeness: number;
    structure: number;
    effectiveness: number;
  };
  error?: string;
  model?: string;
  tokensUsed?: number;
  slug?: string;
  id?: number | string;
}

interface Props {
  initialRemaining?: number;
  initialLimit?: number;
  initialPlan?: 'free' | 'pro' | 'team';
}

const MAX_ITEMS = 50;
const SAMPLE_CSV = `# Mỗi dòng = 1 prompt
# Hỗ trợ file .txt (mỗi dòng) hoặc .csv (header tuỳ chọn)
viết bài về AI cho doanh nghiệp nhỏ
explain quantum computing to a 10 year old
fix this Python code that crashes sometimes
thiết kế landing page cho sản phẩm SaaS
plan chiến dịch marketing quán cà phê`;

export function BatchClient({
  initialRemaining = 20,
  initialLimit = 20,
  initialPlan = 'free',
}: Props) {
  const { t } = useT();
  const [text, setText] = useState('');
  const [items, setItems] = useState<string[]>([]);
  const [results, setResults] = useState<BatchItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [publishAll, setPublishAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const router = useRouter();

  const remaining = initialRemaining;
  const limit = initialLimit;
  const plan = initialPlan;
  const overLimit = items.length > limit;

  const fromLines = (s: string) =>
    s
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));

  const setList = (s: string) => {
    setText(s);
    const list = fromLines(s);
    setItems(list.slice(0, MAX_ITEMS));
    if (list.length > MAX_ITEMS) {
      toast.warning(`Chỉ xử lý ${MAX_ITEMS} prompt đầu`, `Có ${list.length} dòng — bỏ qua phần còn lại`);
    }
  };

  const onFile = useCallback(
    async (file: File) => {
      if (!file) return;
      setError(null);
      setUploadedFile(file.name);
      try {
        const t = await file.text();
        setList(t);
        toast.success(`Đã đọc file`, `${file.name} — ${fromLines(t).length} dòng`);
      } catch {
        toast.error('Không đọc được file');
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  }

  async function run() {
    setError(null);
    setResults(null);
    if (!items.length) {
      setError('Chưa có prompt nào để xử lý.');
      return;
    }
    if (overLimit) {
      setError(`Vượt giới hạn gói ${plan.toUpperCase()}: ${items.length} > ${limit}.`);
      return;
    }
    setLoading(true);
    setProgress({ done: 0, total: items.length });
    try {
      const res = await fetch('/api/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: items.map((p) => ({ original: p })),
          publishAll,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          router.push('/login?next=/batch');
          return;
        }
        throw new Error(body.message || body.error || `Lỗi ${res.status}`);
      }
      // Smooth progress animation (chunk-by-chunk feel)
      for (let i = 1; i <= items.length; i++) {
        await new Promise((r) => setTimeout(r, 30));
        setProgress({ done: i, total: items.length });
      }
      setResults(body.results);
      const successCount = body.results.filter((r: BatchItem) => r.enhanced).length;
      const failed = body.results.length - successCount;
      if (failed > 0) {
        toast.warning(`Hoàn thành ${successCount}/${items.length}`, `${failed} prompt lỗi`);
      } else {
        toast.success(`Tối ưu thành công ${successCount} prompt`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
      toast.error('Batch thất bại', err instanceof Error ? err.message : '');
    } finally {
      setLoading(false);
      setProgress(null);
    }
  }

  function clearAll() {
    setText('');
    setItems([]);
    setResults(null);
    setUploadedFile(null);
    setError(null);
  }

  function downloadSample() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'batch-sample.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCsv() {
    if (!results) return;
    const rows = [
      ['#', 'Status', 'Original', 'Enhanced', 'Quality'].join(','),
      ...results.map((r, i) => {
        const q = r.quality
          ? `${r.quality.clarity}/${r.quality.specificity}/${r.quality.completeness}/${r.quality.structure}/${r.quality.effectiveness}`
          : '';
        return [
          i + 1,
          r.error ? 'ERROR' : 'OK',
          JSON.stringify(r.original ?? ''),
          JSON.stringify(r.enhanced ?? ''),
          q,
        ].join(',');
      }),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch-results-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Đã tải CSV');
  }

  return (
    <div className="space-y-6">
      {/* Plan usage banner */}
      <Card className="flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-primary p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-primary" />
          <div>
            <div className="text-sm font-semibold">
              Gói {plan.toUpperCase()} · {limit} lượt / ngày
            </div>
            <div className="text-xs text-muted-foreground">
              Còn lại hôm nay: <strong>{remaining}</strong> lượt
            </div>
          </div>
        </div>
        <Link
          href="/pricing"
          className="text-xs text-primary hover:underline"
        >
          Nâng cấp gói →
        </Link>
      </Card>

      {/* Upload + Editor */}
      <Card className="p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Nhập prompt của bạn</h2>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={downloadSample}>
              <Download className="h-4 w-4" />
              Tải file mẫu
            </Button>
            {text || items.length > 0 ? (
              <Button size="sm" variant="ghost" onClick={clearAll} disabled={loading}>
                <Trash2 className="h-4 w-4" />
                Xoá hết
              </Button>
            ) : null}
          </div>
        </div>

        {/* File drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-4 text-center transition sm:flex-row sm:gap-3 sm:p-6 sm:text-left ${
            dragging
              ? 'border-primary bg-primary/10'
              : 'border-border bg-secondary/40 hover:border-primary/40'
          }`}
          role="button"
          tabIndex={0}
        >
          <FileUp className="h-5 w-5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 break-words text-sm">
            {uploadedFile ? (
              <span>
                Đã tải: <strong>{uploadedFile}</strong> · Click hoặc kéo file khác vào đây
              </span>
            ) : (
              <>
                <span className="font-medium">Kéo thả</span> file .txt / .csv vào đây, hoặc{' '}
                <span className="text-primary underline">click để chọn</span>
              </>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept=".txt,.csv,.tsv,text/plain"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            disabled={loading}
            className="hidden"
          />
        </div>

        {/* Textarea */}
        <div className="mt-4">
          <label className="text-xs font-medium text-muted-foreground">
            Hoặc dán từng dòng (mỗi dòng = 1 prompt, bắt đầu bằng <code className="rounded bg-secondary px-1">#</code> để comment)
          </label>
          <textarea
            value={text}
            onChange={(e) => setList(e.target.value)}
            rows={6}
            disabled={loading}
            className="mt-1 w-full resize-y rounded-lg border border-input bg-background p-3 font-mono text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50"
            placeholder="viết bài về AI cho doanh nghiệp nhỏ&#10;explain quantum computing to a 10 year old&#10;fix this Python code..."
          />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-muted-foreground">
              <strong className={items.length > limit ? 'text-destructive' : 'text-foreground'}>
                {items.length}
              </strong>{' '}
              / {MAX_ITEMS} prompt tối đa · {limit}/ngày cho gói {plan.toUpperCase()}
              {overLimit ? (
                <span className="ml-2 text-destructive">
                  · Vượt giới hạn — chỉ xử lý {limit} đầu
                </span>
              ) : null}
            </span>
          </div>
        </div>

        {error ? (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{error}</span>
          </div>
        ) : null}

        {/* Options + run */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <label className="flex items-start gap-2 text-sm text-muted-foreground sm:items-center">
            <input
              type="checkbox"
              checked={publishAll}
              onChange={(e) => setPublishAll(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 rounded border-border"
            />
            Đăng công khai ngay (sau khi xử lý xong)
          </label>
          <div className="flex w-full flex-col gap-2 sm:ml-auto sm:w-auto sm:flex-row">
            {results ? (
              <Button className="w-full sm:w-auto" variant="outline" onClick={exportCsv} disabled={loading}>
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            ) : null}
            <Button
              className="w-full sm:w-auto"
              onClick={run}
              disabled={loading || items.length === 0 || overLimit}
              size="lg"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Đang xử lý...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Tối ưu {items.length} prompt
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Progress */}
        {loading && progress ? (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Đang xử lý...</span>
              <span>
                {progress.done}/{progress.total}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-primary transition-all duration-200"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
          </div>
        ) : null}
      </Card>

      {/* Results */}
      {results ? (
        <Card>
          <div className="border-b border-border/60 px-4 py-3 sm:px-6">
            <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-semibold">
                Kết quả ({results.filter((r) => r.enhanced).length}/{results.length} thành công)
              </h3>
              <div className="text-xs text-muted-foreground">
                Tổng tokens: {results.reduce((a, r) => a + (r.tokensUsed ?? 0), 0)}
              </div>
            </div>
          </div>
          <div className="space-y-3 p-4 sm:p-6">
            {results.map((r, i) => (
              <div
                key={i}
                className={`rounded-lg border p-3 text-sm ${
                  r.error
                    ? 'border-destructive/40 bg-destructive/5'
                    : 'border-border bg-card/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono">#{i + 1}</span>
                      {r.error ? (
                        <span className="inline-flex items-center gap-1 text-destructive">
                          <X className="h-3 w-3" /> Error
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                          <Check className="h-3 w-3" /> OK · {r.model} · {r.tokensUsed} tokens
                          {r.slug ? (
                            <a
                              href={`/gallery/${r.id ?? ''}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-1 underline hover:text-primary"
                            >
                              #{r.id}
                            </a>
                          ) : null}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 line-clamp-2 break-words text-xs font-medium">
                      Gốc: {r.original}
                    </div>
                    {r.error ? (
                      <div className="mt-1 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
                        {r.error}
                      </div>
                    ) : (
                      <div className="mt-2 whitespace-pre-wrap break-words rounded-md border border-border bg-secondary/40 p-3 text-xs leading-relaxed">
                        {r.enhanced}
                      </div>
                    )}
                    {!r.error && r.changes && r.changes.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
                        {r.changes.map((c, j) => (
                          <li key={j}>
                            <strong>{c.what}</strong> — {c.why}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      {!results && !loading ? (
        <Card className="border-dashed bg-transparent p-8 text-center">
          <FileText className="mx-auto h-8 w-8 text-muted-foreground/50" />
          <p className="mt-2 text-sm text-muted-foreground">
            Paste hoặc upload danh sách prompt, bấm{' '}
            <strong className="text-foreground">"Tối ưu"</strong> để xử lý hàng loạt.
          </p>
        </Card>
      ) : null}
    </div>
  );
}
