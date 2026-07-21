'use client';

/**
 * StripeCheckout — thin client wrapper for /billing/checkout?provider=stripe.
 *
 * POSTs `{ plan }` to /api/stripe/checkout. On 2xx, redirects to `data.url`
 * (the Stripe-hosted Checkout Session). On non-2xx, shows an error card
 * (matching the PayOSCheckout error pattern) and surfaces transient
 * failures via useToast.
 *
 * Lives at /billing/checkout (unified entry) — the legacy
 * /billing/stripe/* routes are unaffected.
 */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Loader2, XCircle, ArrowLeft } from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';

type Step = 'loading' | 'error';

interface StripeCheckoutProps {
  plan: 'pro' | 'team';
}

interface StripeCheckoutResponse {
  url?: string;
  error?: string;
  message?: string;
}

// Hard cap on how many times the checkout POST can fire per mount. If a
// re-render ever re-triggers the effect (e.g. an unstable `toast` reference),
// this stops the runaway loop after a few attempts.
const MAX_CHECKOUT_ATTEMPTS = 3;

export function StripeCheckout({ plan }: StripeCheckoutProps) {
  const { t } = useT();
  const toast = useToast();
  const [step, setStep] = useState<Step>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const attemptCountRef = useRef(0);

  useEffect(() => {
    // Defense in depth: bail out if the effect re-fires after we already
    // succeeded, errored, or hit the attempt cap. Combined with the
    // useToast() memoization fix in Toast.tsx, this guarantees the fetch
    // never runs more than MAX_CHECKOUT_ATTEMPTS times per mount.
    if (step !== 'loading') return;
    if (attemptCountRef.current >= MAX_CHECKOUT_ATTEMPTS) return;
    attemptCountRef.current += 1;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/stripe/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan }),
        });
        const body = (await res.json().catch(() => ({}))) as StripeCheckoutResponse;
        if (cancelled) return;
        if (!res.ok || !body.url) {
          setStep('error');
          // Surface the actual error message from the API (e.g. "Chưa set
          // STRIPE_PRICE_PRO env var") instead of a generic "Server
          // error" — the underlying problem is usually a missing config,
          // not a 5xx server crash.
          const message =
            body.message ?? (res.status === 401
              ? 'Vui lòng đăng nhập để tiếp tục.'
              : res.status === 503
                ? 'Cổng thanh toán Stripe chưa được cấu hình. Liên hệ support.'
                : `Lỗi ${res.status}`);
          setErrorMsg(message);
          toast.error('Không thể tạo thanh toán', message);
          return;
        }
        // Success — bounce to Stripe.
        window.location.href = body.url;
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : t('error.generic');
        setStep('error');
        setErrorMsg(message);
        toast.error(t('error.network'), message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [plan, t, toast, step]);

  if (step === 'loading') {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16">
        <Card className="glass w-full p-8 text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
          <h1 className="mt-4 text-lg font-semibold">Đang chuyển đến Stripe…</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Mở cổng thanh toán Stripe để hoàn tất giao dịch.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16">
      <Card className="glass w-full p-8 text-center">
        <XCircle className="mx-auto h-10 w-10 text-red-500" />
        <h1 className="mt-4 text-lg font-semibold">Không thể tạo thanh toán</h1>
        <p className="mt-2 text-sm text-muted-foreground">{errorMsg}</p>
        <Link
          href="/pricing"
          className="mt-6 inline-flex items-center gap-1 text-sm text-primary hover:underline"
        >
          <ArrowLeft className="h-3 w-3" />
          Quay lại bảng giá
        </Link>
      </Card>
    </main>
  );
}
