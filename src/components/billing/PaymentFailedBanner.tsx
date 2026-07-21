'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { AlertCircle, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Shows when the logged-in user's subscription has `payment_failed_count > 0`.
 * Phase 5 dunning UX. (Originally surfaced Stripe Smart Retries — now that
 * Stripe is gone, the count is updated by the manual-confirm / PayOS / Casso
 * pipelines instead.)
 *
 * Polls /api/auth/me on a 60s interval. Renders nothing if no failure.
 */
const POLL_INTERVAL_MS = 60_000;

export function PaymentFailedBanner() {
  const { t } = useT();
  const [failedCount, setFailedCount] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const r = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!r.ok) return;
        const d = (await r.json()) as {
          user?: { subscription?: { status?: string; paymentFailedCount?: number } } | null;
        };
        if (cancelled) return;
        const sub = d.user?.subscription;
        setFailedCount(sub?.paymentFailedCount ?? 0);
      } catch {
        /* network blip — keep current value */
      }
    }

    load();
    const id = window.setInterval(load, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  if (dismissed || failedCount === 0) return null;

  const isCritical = failedCount >= 3;

  return (
    <div
      role="alert"
      className={cn(
        'border-b px-4 py-2.5 text-sm backdrop-blur-md transition-all',
        isCritical
          ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
          : 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300',
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {isCritical
              ? `Thanh toán Pro/Team thất bại ${failedCount} lần. Subscription sẽ bị cancel nếu tiếp tục thất bại.`
              : `Thanh toán Pro/Team thất bại (lần ${failedCount}). Vui lòng liên hệ support.`}
          </span>
          <Link
            href="/settings?upgrade=1"
            className="hidden shrink-0 rounded-md border border-current/30 px-2 py-0.5 text-xs font-semibold underline-offset-2 hover:underline sm:inline"
          >
            Cập nhật gói →
          </Link>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Đóng"
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}