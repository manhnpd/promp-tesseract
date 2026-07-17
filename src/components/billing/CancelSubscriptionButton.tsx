'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { XCircle, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

type Plan = 'free' | 'pro' | 'team';

interface Props {
  plan: Plan;
}

/**
 * Cancel the current subscription at period end. User keeps paid features
 * until the current period expires, then auto-reverts to free.
 *
 * Backend: POST /api/stripe/cancel-subscription
 */
export function CancelSubscriptionButton({ plan }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);

  async function cancel() {
    if (!confirming) {
      setConfirming(true);
      // Auto-dismiss the confirm after 5s
      setTimeout(() => setConfirming(false), 5000);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/stripe/cancel-subscription', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      toast.success('Đã đăng ký hủy', 'Gói sẽ về Free vào cuối chu kỳ.');
      setConfirming(false);
      setTimeout(() => window.location.reload(), 1500);
    } catch (err) {
      toast.error('Hủy thất bại', err instanceof Error ? err.message : 'Lỗi');
      setLoading(false);
      setConfirming(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={cancel}
        disabled={loading}
        className={
          confirming
            ? 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-destructive/50 bg-destructive py-3 text-sm font-medium text-destructive-foreground hover:bg-destructive/90 disabled:opacity-50'
            : 'inline-flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-card py-3 text-sm font-medium text-muted-foreground hover:bg-secondary disabled:opacity-50'
        }
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <XCircle className="h-4 w-4" />
        )}
        {confirming ? 'Nhấn lần nữa để xác nhận hủy' : 'Hủy subscription'}
      </button>
      {confirming ? (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          Gói vẫn dùng được đến cuối chu kỳ đã trả. Sau đó về Free.
        </p>
      ) : null}
    </div>
  );
}
