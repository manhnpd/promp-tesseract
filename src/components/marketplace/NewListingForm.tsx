'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import {
  Loader2,
  Send,
  X,
  Sparkles,
  Eye,
  AlertTriangle,
  RotateCcw,
  ChevronDown,
  Save,
} from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  'marketing',
  'content',
  'engineering',
  'sales',
  'research',
  'design',
  'productivity',
  'general',
] as const;

type Category = (typeof CATEGORIES)[number];

type Currency = 'usd' | 'vnd';

interface FormState {
  title: string;
  description: string;
  promptBody: string;
  category: Category;
  tags: string[];
  /** Whole units (USD or VND), then multiplied by 100 before posting. */
  priceWhole: number;
  currency: Currency;
  previewLines: number;
  /** Listing publication state. Only meaningful in edit mode — create always starts as draft. */
  status: 'draft' | 'published' | 'unlisted';
}

/** Optional pre-populated state for edit mode. */
export interface ListingInitialState {
  id: number;
  title: string;
  description: string;
  promptBody: string;
  category: Category;
  tags: string[];
  priceCents: number;
  currency: Currency;
  previewLines: number;
  status: 'draft' | 'published' | 'unlisted';
}

interface FormProps {
  /** 'create' (default) shows the new-listing flow; 'edit' shows the edit flow. */
  mode?: 'create' | 'edit';
  /** Existing listing values when editing. */
  initial?: ListingInitialState;
}

const PII_EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PII_PHONE = /\+?\d{9,}/;
const MAX_TAGS = 10;
const TITLE_MAX = 120;
const DESC_MAX = 2000;
const BODY_MAX = 20_000;
const AUTOSAVE_KEY = 'pt_new_listing_draft_v1';
const AUTOSAVE_DELAY_MS = 600;

function emptyForm(): FormState {
  return {
    title: '',
    description: '',
    promptBody: '',
    category: 'general',
    tags: [],
    priceWhole: 5,
    currency: 'usd',
    previewLines: 5,
    status: 'draft',
  };
}

function initialToForm(initial: ListingInitialState): FormState {
  return {
    title: initial.title,
    description: initial.description,
    promptBody: initial.promptBody,
    category: (initial.category as Category) ?? 'general',
    tags: initial.tags,
    priceWhole: initial.priceCents / 100,
    currency: (initial.currency as Currency) ?? 'usd',
    previewLines: initial.previewLines,
    status: initial.status,
  };
}

function formatPricePreview(whole: number, currency: Currency): string {
  if (!Number.isFinite(whole) || whole < 0) return '—';
  if (currency === 'vnd') {
    return `${whole.toLocaleString('vi-VN')}₫`;
  }
  return `$${whole.toFixed(2)}`;
}

export function NewListingForm({ mode = 'create', initial }: FormProps = {}) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  // localStorage autosave only in create mode — in edit mode we don't want
  // a stale snapshot from a previous session leaking into the live listing.
  const isEdit = mode === 'edit' && Boolean(initial);
  const [form, setForm] = useState<FormState>(() =>
    isEdit && initial ? initialToForm(initial) : emptyForm(),
  );
  const [loading, setLoading] = useState(false);
  const [tagDraft, setTagDraft] = useState('');
  const [hasDraft, setHasDraft] = useState(false);

  // — localStorage autosave (writes on any field change, debounced).
  // Skipped entirely in edit mode — a stale snapshot would clobber the
  // user's current work when they reopen the page.
  useEffect(() => {
    if (isEdit) return;
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_KEY);
      if (raw) setHasDraft(true);
    } catch {
      /* localStorage unavailable */
    }
  }, [isEdit]);

  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (isEdit) return;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    // Skip persistence while the form is in its pristine/empty state so we
    // don't ship a useless draft snapshot for users who haven't typed.
    const isEmpty =
      !form.title && !form.description && !form.promptBody && form.tags.length === 0;
    if (isEmpty) {
      try {
        window.localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        /* noop */
      }
      return;
    }
    autosaveTimer.current = setTimeout(() => {
      try {
        window.localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({ ...form, ts: Date.now() }));
        setHasDraft(true);
      } catch {
        /* noop */
      }
    }, AUTOSAVE_DELAY_MS);
  }, [form, isEdit]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function addTag() {
    const t = tagDraft.trim().slice(0, 40);
    if (!t) return;
    if (form.tags.includes(t)) {
      setTagDraft('');
      return;
    }
    if (form.tags.length >= MAX_TAGS) {
      toast.warning(`Tối đa ${MAX_TAGS} tags. Xoá bớt trước khi thêm.`);
      return;
    }
    update('tags', [...form.tags, t]);
    setTagDraft('');
  }

  function removeTag(t: string) {
    update(
      'tags',
      form.tags.filter((x) => x !== t),
    );
  }

  function restoreDraft() {
    try {
      const raw = window.localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as FormState;
      // Defensive: bail out if keys look weird (corrupt storage).
      if (
        typeof parsed?.title !== 'string' ||
        typeof parsed?.promptBody !== 'string'
      ) {
        return;
      }
      setForm(parsed);
      toast.success('Đã khôi phục bản nháp');
    } catch {
      /* corrupt draft */
    }
  }

  function clearDraft() {
    try {
      window.localStorage.removeItem(AUTOSAVE_KEY);
      setHasDraft(false);
      toast.info('Đã xoá bản nháp');
    } catch {
      /* noop */
    }
  }

  /**
   * Run the submit. `targetStatus` lets the caller pick between "save as
   * draft" and "publish now" — used by the two-button submit bar in
   * edit mode. In create mode `targetStatus` defaults to 'draft'.
   */
  async function submit(e: React.FormEvent, targetStatus: 'draft' | 'published' = 'draft') {
    e.preventDefault();
    if (form.tags.length < 1) {
      toast.error('Thêm ít nhất 1 tag để buyer dễ tìm kiếm');
      return;
    }
    if (PII_EMAIL.test(form.promptBody) || PII_PHONE.test(form.promptBody)) {
      toast.error(
        'Prompt body có email/SĐT',
        'Vui lòng xoá trước khi đăng để tránh lộ thông tin cá nhân.',
      );
      return;
    }
    setLoading(true);
    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        promptBody: form.promptBody.trim(),
        category: form.category,
        tags: form.tags,
        priceCents: Math.round(form.priceWhole * 100),
        currency: form.currency,
        previewLines: form.previewLines,
        ...(isEdit ? { status: targetStatus } : { status: targetStatus }),
      };
      const url = isEdit && initial ? `/api/marketplace/listings/${initial.id}` : '/api/marketplace/listings';
      const method = isEdit ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        listing?: { id: number; status?: string };
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      // Drop autosave on success.
      try {
        window.localStorage.removeItem(AUTOSAVE_KEY);
      } catch {
        /* noop */
      }
      if (isEdit) {
        toast.success(
          targetStatus === 'published' ? 'Đã lưu + đăng công khai' : 'Đã lưu nháp',
          'Thay đổi đã có hiệu lực.',
        );
        router.push(`/marketplace/${initial?.id ?? body.listing?.id ?? ''}`);
        router.refresh();
      } else {
        toast.success(
          targetStatus === 'published' ? 'Đã đăng công khai' : 'Đã tạo listing (draft)',
          'Sau khi review bạn có thể chỉnh sửa từ dashboard.',
        );
        if (body.listing?.id) router.push(`/marketplace/${body.listing.id}`);
        else router.push('/seller/listings');
        router.refresh();
      }
    } catch (err) {
      toast.error(
        isEdit ? 'Lưu thất bại' : 'Tạo listing thất bại',
        err instanceof Error ? err.message : 'Lỗi',
      );
    } finally {
      setLoading(false);
    }
  }

  // — Derived state for UI hints
  const titleOver = form.title.length > TITLE_MAX;
  const descOver = form.description.length > DESC_MAX;
  const bodyOver = form.promptBody.length > BODY_MAX;
  const hasErrors = titleOver || descOver || bodyOver;

  // — Live preview: first N lines of promptBody
  const previewLinesArr = useMemo(
    () => form.promptBody.split('\n').slice(0, form.previewLines),
    [form.promptBody, form.previewLines],
  );

  const piiPreviewHit = useMemo(
    () => PII_EMAIL.test(form.promptBody) || PII_PHONE.test(form.promptBody),
    [form.promptBody],
  );

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* Restore-draft banner — only shows when a snapshot exists. */}
      {hasDraft ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3" />
            Tìm thấy bản nháp chưa hoàn tất trên trình duyệt này.
          </span>
          <span className="flex items-center gap-1">
            <button
              type="button"
              onClick={restoreDraft}
              className="rounded-md bg-background px-2 py-1 text-xs hover:bg-secondary"
            >
              Khôi phục
            </button>
            <button
              type="button"
              onClick={clearDraft}
              className="rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
            >
              Xoá
            </button>
          </span>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* LEFT — main fields */}
        <div className="space-y-4">
          <Field label="Tiêu đề" required counter={form.title} limit={TITLE_MAX} over={titleOver}>
            <input
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              maxLength={TITLE_MAX + 32 /* allow temporary overflow */}
              minLength={5}
              required
              placeholder="VD: Email chào hàng SaaS cho CEO logistics Việt Nam"
              className={inputClass(titleOver)}
            />
          </Field>

          <Field
            label="Mô tả"
            required
            counter={form.description}
            limit={DESC_MAX}
            over={descOver}
          >
            <textarea
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              rows={3}
              placeholder="Mô tả ngắn về prompt này: use case, audience, lợi ích chính."
              className={inputClass(descOver)}
            />
          </Field>

          <Field
            label="Prompt body (full)"
            required
            counter={form.promptBody}
            limit={BODY_MAX}
            over={bodyOver}
            hint={`Preview ${form.previewLines} dòng đầu sẽ hiển thị công khai. Email/SĐT bị chặn tự động.`}
          >
            <textarea
              value={form.promptBody}
              onChange={(e) => update('promptBody', e.target.value)}
              rows={12}
              placeholder="Paste full prompt body ở đây..."
              className={cn(inputClass(bodyOver), 'font-mono text-xs leading-relaxed')}
            />
            {piiPreviewHit ? (
              <p className="mt-1 flex items-center gap-1 text-[11px] text-destructive">
                <AlertTriangle className="h-3 w-3" />
                Phát hiện email hoặc SĐT trong body — sẽ bị chặn khi submit.
              </p>
            ) : null}
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Category" required>
              <SelectShell
                value={form.category}
                onChange={(v) => update('category', v as Category)}
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
              />
            </Field>

            <Field label="Preview lines" hint="1–20 dòng công khai">
              <input
                type="number"
                value={form.previewLines}
                onChange={(e) =>
                  update('previewLines', Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                }
                min={1}
                max={20}
                className={inputClass(false)}
              />
            </Field>
          </div>

          <Field label="Tags">
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-input bg-background p-2 focus-within:ring-2 focus-within:ring-ring">
              {form.tags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs"
                >
                  #{t}
                  <button
                    type="button"
                    onClick={() => removeTag(t)}
                    aria-label={`Xoá tag ${t}`}
                    className="rounded-sm text-muted-foreground hover:bg-background/50 hover:text-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  } else if (e.key === 'Backspace' && !tagDraft && form.tags.length > 0) {
                    removeTag(form.tags[form.tags.length - 1]);
                  }
                }}
                placeholder={
                  form.tags.length >= MAX_TAGS
                    ? 'Đã đủ tags'
                    : `${form.tags.length}/${MAX_TAGS} — gõ rồi Enter`
                }
                disabled={form.tags.length >= MAX_TAGS}
                className="min-w-[120px] flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70 disabled:cursor-not-allowed"
              />
            </div>
          </Field>

          {/* Pricing card */}
          <Card className="p-5">
            <h3 className="mb-3 text-sm font-semibold">Giá</h3>
            <div className="flex flex-wrap items-center gap-3">
              <div
                role="radiogroup"
                aria-label="Đơn vị tiền tệ"
                className="inline-flex rounded-lg border border-border p-0.5 text-sm"
              >
                {(['usd', 'vnd'] as Currency[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={form.currency === c}
                    onClick={() => update('currency', c)}
                    className={cn(
                      'rounded-md px-3 py-1.5 transition',
                      form.currency === c
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {c === 'usd' ? 'USD ($)' : 'VND (₫)'}
                  </button>
                ))}
              </div>
              <div className="flex flex-1 items-center gap-2">
                <span className="text-sm text-muted-foreground">
                  {form.currency === 'usd' ? '$' : '₫'}
                </span>
                <input
                  type="number"
                  value={form.priceWhole}
                  onChange={(e) => update('priceWhole', Number(e.target.value) || 0)}
                  min={form.currency === 'usd' ? 1 : 1000}
                  step={form.currency === 'usd' ? 1 : 1000}
                  max={form.currency === 'usd' ? 1000 : 100_000_000}
                  required
                  className={inputClass(false)}
                />
                <span className="text-xs text-muted-foreground">/ lần mua</span>
              </div>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Preview: <strong className="text-foreground">{formatPricePreview(form.priceWhole, form.currency)}</strong>{' '}
              {form.currency === 'vnd' ? (
                <span>· Tối thiểu 1.000₫ cho cổng VNPay/MoMo/SePay</span>
              ) : (
                <span>· Buyer thanh toán qua cổng VN, payout theo tuần</span>
              )}
            </p>
          </Card>
        </div>

        {/* RIGHT — live preview panel */}
        <div className="space-y-4 lg:sticky lg:top-4 lg:self-start">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Eye className="h-4 w-4" />
              Buyer sẽ thấy (preview {form.previewLines} dòng đầu)
            </div>

            <p className="line-clamp-2 text-sm font-medium text-foreground">
              {form.title || (
                <span className="text-muted-foreground italic">(tiêu đề chưa nhập)</span>
              )}
            </p>
            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
              {form.description || (
                <span className="italic">(mô tả chưa nhập)</span>
              )}
            </p>

            <pre className="mt-3 max-h-72 overflow-auto rounded-lg border border-border bg-secondary/30 p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {previewLinesArr.length > 0 && previewLinesArr.some((l) => l.length > 0)
                ? previewLinesArr.join('\n')
                : (
                  <span className="italic text-muted-foreground">(chưa có prompt body)</span>
                )}
              {form.promptBody.split('\n').length > form.previewLines ? '\n\n…' : ''}
            </pre>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-full bg-primary/10 px-2 py-0.5 capitalize">
                {form.category}
              </span>
              {form.tags.slice(0, 4).map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-border bg-background px-2 py-0.5"
                >
                  #{t}
                </span>
              ))}
              {form.tags.length > 4 ? (
                <span className="rounded-full border border-border bg-background px-2 py-0.5 text-muted-foreground">
                  +{form.tags.length - 4}
                </span>
              ) : null}
            </div>

            <div className="mt-3 flex items-baseline justify-between border-t border-border/60 pt-2">
              <span className="text-xs text-muted-foreground">Tổng mua</span>
              <span className="text-base font-bold text-primary">
                {formatPricePreview(form.priceWhole, form.currency)}
              </span>
            </div>
          </Card>

          <button
            type="button"
            onClick={() => {
              setForm(emptyForm());
              setTagDraft('');
              clearDraft();
            }}
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground hover:bg-secondary"
          >
            <RotateCcw className="h-3 w-3" />
            Reset form
          </button>
        </div>
      </div>

      {/* Submit bar — sticky on the bottom for long forms.
          In create mode: one button submits as draft.
          In edit mode: two buttons — "Lưu nháp" + "Đăng công khai". */}
      <div className="sticky bottom-0 -mx-4 mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <p className="text-xs text-muted-foreground">
          {isEdit ? (
            <>Đang sửa listing <code className="rounded bg-secondary px-1">#{initial?.id}</code>. Có thể lưu nháp hoặc đăng ngay.</>
          ) : (
            <>Listing mới tạo ở trạng thái <strong className="text-foreground">draft</strong>. Sau khi review, publish từ <code className="rounded bg-secondary px-1">/seller/listings</code>.</>
          )}
        </p>
        {isEdit ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={(e) => submit(e as unknown as React.FormEvent, 'draft')}
              disabled={loading || hasErrors}
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-background px-5 text-sm font-semibold hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Lưu nháp
            </button>
            <button
              type="button"
              onClick={(e) => submit(e as unknown as React.FormEvent, 'published')}
              disabled={loading || hasErrors}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Đăng công khai
            </button>
          </div>
        ) : (
          <button
            type="submit"
            disabled={loading || hasErrors}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {loading ? 'Đang tạo…' : 'Tạo listing'}
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------- Small helpers / atoms ---------- */

function inputClass(over: boolean): string {
  return cn(
    'mt-1 w-full rounded-lg border bg-background px-3 py-2 text-sm shadow-sm transition-colors',
    'placeholder:text-muted-foreground/70',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    over
      ? 'border-destructive focus-visible:ring-destructive/30'
      : 'border-border',
  );
}

function Field({
  label,
  required,
  hint,
  counter,
  limit,
  over,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  /** Current value length — counter shows `n / limit` if `limit` set. */
  counter?: string | number;
  limit?: number;
  over?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
          {required ? <span className="ml-0.5 text-destructive">*</span> : null}
        </span>
        {limit && typeof counter === 'number' ? (
          <span
            className={cn(
              'text-[10px] tabular-nums',
              over ? 'text-destructive' : 'text-muted-foreground',
            )}
          >
            {counter} / {limit}
          </span>
        ) : null}
      </div>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </label>
  );
}

function SelectShell({
  value,
  onChange,
  options,
}: {
  value: string;
  /** `_v` is the new value selected from the dropdown — the consumer
   *  receives it via the callback. */
  onChange: (_v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="relative mt-1">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full appearance-none rounded-lg border border-border bg-background px-3 pr-8 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
    </div>
  );
}
