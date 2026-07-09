'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Send } from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

const CATEGORIES = [
  'marketing',
  'content',
  'engineering',
  'sales',
  'research',
  'design',
  'productivity',
  'general',
];

export function NewListingForm() {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState({
    title: '',
    description: '',
    promptBody: '',
    category: 'general',
    tags: '',
    priceUsd: 5,
    previewLines: 5,
  });
  const [loading, setLoading] = useState(false);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch('/api/marketplace/listings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description.trim(),
          promptBody: form.promptBody.trim(),
          category: form.category,
          tags: form.tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          priceCents: Math.round(form.priceUsd * 100),
          currency: 'usd',
          previewLines: form.previewLines,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      toast.success('Đã tạo listing (draft)');
      router.push(`/marketplace/${body.listing.id}`);
      router.refresh();
    } catch (err) {
      toast.error('Tạo listing thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Tiêu đề" required>
          <input
            value={form.title}
            onChange={(e) => update('title', e.target.value)}
            maxLength={120}
            minLength={5}
            required
            placeholder="VD: Email chào hàng SaaS cho CEO logistics Việt Nam"
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>

        <Field label="Mô tả" required>
          <textarea
            value={form.description}
            onChange={(e) => update('description', e.target.value)}
            minLength={10}
            maxLength={2000}
            required
            rows={3}
            placeholder="Mô tả ngắn về prompt này: use case, audience, lợi ích chính."
            className="w-full rounded-lg border border-border bg-background p-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>

        <Field
          label="Prompt body (full)"
          required
          hint={`Preview ${form.previewLines} dòng đầu sẽ hiển thị công khai. Không chứa email/SĐT.`}
        >
          <textarea
            value={form.promptBody}
            onChange={(e) => update('promptBody', e.target.value)}
            minLength={20}
            maxLength={20_000}
            required
            rows={10}
            placeholder="Paste full prompt body ở đây..."
            className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs leading-relaxed shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category" required>
            <select
              value={form.category}
              onChange={(e) => update('category', e.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Giá (USD)" required>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">$</span>
              <input
                type="number"
                value={form.priceUsd}
                onChange={(e) => update('priceUsd', Number(e.target.value))}
                min={1}
                max={1000}
                step={1}
                required
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span className="text-xs text-muted-foreground">/ lần mua</span>
            </div>
          </Field>
        </div>

        <Field label="Tags (phẩy cách)" hint="Tối đa 10 tags">
          <input
            value={form.tags}
            onChange={(e) => update('tags', e.target.value)}
            placeholder="email, B2B, vietnam"
            className="h-10 w-full rounded-lg border border-border bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>

        <Field label="Preview lines" hint="Số dòng đầu hiển thị công khai (1–20)">
          <input
            type="number"
            value={form.previewLines}
            onChange={(e) => update('previewLines', Number(e.target.value))}
            min={1}
            max={20}
            className="h-10 w-24 rounded-lg border border-border bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Tạo listing (draft)
          </button>
        </div>
        <p className="text-xs text-muted-foreground">
          Listing mới tạo ở trạng thái <strong>draft</strong>. Sau khi review, bạn có thể publish từ dashboard.
        </p>
      </form>
    </Card>
  );
}

function Field({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">
        {label}
        {required ? <span className="ml-0.5 text-red-500">*</span> : null}
      </span>
      <div className="mt-1">{children}</div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </label>
  );
}