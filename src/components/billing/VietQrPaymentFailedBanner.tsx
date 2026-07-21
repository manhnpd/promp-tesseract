'use client';

/**
 * VietQR payment incomplete banner — mirrors the structure of
 * `PaymentFailedBanner.tsx` but for the VietQR flow (where there's no
 * Stripe smart-retry queue). Polls /api/auth/me on a 60s interval and
 * surfaces a dismissible warning when the user has a recent
 * non-confirmed VietQR session. Deep-links to a retry page if we know
 * the session id, otherwise to /pricing.
 *
 * "Recent" = within the last 7 days (older sessions are assumed to be
 * abandoned or already reconciled; surfacing them would just be noise).
 */

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { QrCode, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const POLL_INTERVAL_MS = 60_000;
const RECENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface Props {
  vietqrLastFailedAt?: string | null;
  vietqrLastFailedOrderCode?: string | null;
  onDismiss?: () => void;
}

export function VietQrPaymentFailedBanner(props: Props) {
  const { t } = useT();
  const [lastFailedAt, setLastFailedAt] = useState<string | null>(props.vietqrLastFailedAt ?? null);
  const [orderCode, setOrderCode] = useState<string | null>(props.vietqrLastFailedOrderCode ?? null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const r = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!r.ok) return;
        const d = (await r.json()) as {
          user?: {
            subscription?: {
              vietqrLastFailedAt?: string | null;
              vietqrLastFailedOrderCode?: string | null;
            };
          } | null;
        };
        if (cancelled) return;
        const sub = d.user?.subscription;
        setLastFailedAt(sub?.vietqrLastFailedAt ?? null);
        setOrderCode(sub?.vietqrLastFailedOrderCode ?? null);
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

  // Backwards-compat: if parent passed only one of the props, we'll
  // surface the value but won't poll (the polling path uses /api/auth/me).
  if (!lastFailedAt) return null;

  const ageMs = Date.now() - new Date(lastFailedAt).getTime();
  const isRecent = Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= RECENT_WINDOW_MS;
  if (!isRecent) return null;

  if (dismissed) return null;

  const retryHref = orderCode
    ? `/billing/vietqr-pay?session_id=${encodeURIComponent(orderCode)}`
    : '/pricing';

  return (
    <div
      role="alert"
      className={cn(
        'border-b border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-700 backdrop-blur-md transition-all dark:text-amber-300',
      )}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <QrCode className="h-4 w-4 shrink-0" />
          <span className="truncate">
            <strong>{t('billing.failedVietqr.title')}</strong>
            {' — '}
            <span className="opacity-90">{t('billing.failedVietqr.desc')}</span>
          </span>
          <Link
            href={retryHref}
            className="hidden shrink-0 rounded-md border border-current/30 px-2 py-0.5 text-xs font-semibold underline-offset-2 hover:underline sm:inline"
          >
            {t('billing.failedVietqr.retry')} →
          </Link>
        </div>
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            props.onDismiss?.();
          }}
          aria-label="Đóng"
          className="rounded p-1 opacity-70 hover:opacity-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
