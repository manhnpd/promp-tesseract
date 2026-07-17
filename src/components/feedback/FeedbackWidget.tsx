'use client';

import { useState, useEffect } from 'react';
import { useT } from '@/lib/i18n';
import { MessageSquare, X, CheckCircle2, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { getCsrfHeaders } from '@/lib/client/csrf';

const CATEGORIES = [
  { value: 'bug', label: '🐛 Báo lỗi' },
  { value: 'idea', label: '💡 Đề xuất' },
  { value: 'praise', label: '❤️ Khen' },
  { value: 'general', label: '💬 Khác' },
];

const STORAGE_KEY = 'pt_feedback_dismissed_v1';

export function FeedbackWidget() {
  const { t } = useT();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [category, setCategory] = useState('idea');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === '1') setDismissed(true);
    } catch {
      /* noop */
    }
  }, []);

  function dismiss() {
    setOpen(false);
    setDismissed(true);
    try {
      sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      /* noop */
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (message.trim().length < 3) return;
    setLoading(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await getCsrfHeaders('POST')) },
        body: JSON.stringify({
          category,
          message: message.trim(),
          page: typeof window !== 'undefined' ? window.location.pathname : null,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error('Gửi phản hồi thất bại', data.message);
        return;
      }
      setDone(true);
      setTimeout(dismiss, 1500);
    } catch {
      toast.error('Lỗi kết nối', 'Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }

  if (dismissed) return null;

  return (
    <>
      {/* Floating trigger button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Mở form phản hồi"
        className="fixed bottom-4 right-4 z-40 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 sm:bottom-6 sm:right-6"
      >
        <MessageSquare className="h-5 w-5" />
      </button>

      {/* Modal panel */}
      {open ? (
        <div
          role="dialog"
          aria-label="Phản hồi"
          className="fixed bottom-20 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-xl border border-border bg-card p-4 shadow-2xl sm:bottom-24 sm:right-6"
        >
          {done ? (
            <div className="flex flex-col items-center py-6 text-center">
              <CheckCircle2 className="h-10 w-10 text-green-500" />
              <p className="mt-3 text-sm font-medium">Cảm ơn bạn đã phản hồi!</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-3">
              <div className="flex items-start justify-between">
                <h3 className="text-sm font-semibold">Phản hồi nhanh</h3>
                <button
                  type="button"
                  onClick={dismiss}
                  className="-mr-1 -mt-1 inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-secondary"
                  aria-label="Đóng"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Bạn muốn nói gì với team?"
                rows={4}
                className="w-full resize-none rounded-md border border-input bg-background px-2 py-1.5 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  Phản hồi ẩn danh nếu chưa đăng nhập.
                </p>
                <button
                  type="submit"
                  disabled={loading || message.trim().length < 3}
                  className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"
                >
                  {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                  Gửi
                </button>
              </div>
            </form>
          )}
        </div>
      ) : null}
    </>
  );
}
