'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { Loader2, ShieldCheck, X, AlertCircle } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

// loadStripe is async — memoize at module scope so we share a single Stripe
// instance across renders. Race with an 8s timeout so the UI doesn't hang
// forever if Stripe.js fails to load.
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(): Promise<Stripe | null> {
  if (stripePromise) return stripePromise;
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
  if (!key) {
    console.error('[Stripe] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set');
    return Promise.resolve(null);
  }
  stripePromise = Promise.race<Promise<Stripe | null>>([
    loadStripe(key),
    new Promise<null>((_, reject) =>
      setTimeout(() => reject(new Error('Stripe.js failed to load in 8s')), 8000),
    ),
  ]).catch((err) => {
    console.error('[Stripe] loadStripe error:', err);
    return null;
  });
  return stripePromise;
}

interface Props {
  /** PaymentIntent client_secret from /api/marketplace/listings/[id]/purchase */
  clientSecret: string;
  /** Pre-baked return URLs from the server — we don't need them client-side
   *  (Stripe.js redirect happens automatically), but pass for telemetry. */
  successUrl: string;
  cancelUrl: string;
  amountLabel: string;
  onClose: () => void;
}

/**
 * StripePaymentForm — the actual Payment Element UI.
 *
 * Mounts inside a Modal. On submit:
 *   1. stripe.confirmPayment({ elements, confirmParams: { return_url } })
 *   2. Stripe redirects to success or cancel URL automatically.
 *   3. On success, webhook (/api/marketplace/webhook) marks sale succeeded.
 */
export function StripePaymentForm({
  clientSecret,
  successUrl,
  cancelUrl,
  amountLabel,
  onClose,
}: Props) {
  const { t } = useT();
  const [stripe, setStripe] = useState<Stripe | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getStripe()
      .then((s) => {
        if (cancelled) return;
        setStripe(s);
        setLoaded(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load Stripe');
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // While Stripe.js loads, show a spinner
  if (!loaded) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // If Stripe failed to load (missing key, network error, etc.), show a clear
  // error and let the user cancel instead of being stuck in a broken form.
  if (loadError || !stripe) {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-medium">Không thể tải Stripe</div>
            <div className="mt-0.5 text-xs opacity-80">
              {loadError ?? 'NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY chưa được cấu hình.'}
            </div>
            <div className="mt-1 text-xs opacity-70">
              Admin: thêm env trên Vercel và redeploy. Hoặc dùng VNPay / MoMo / SePay thay thế.
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-card text-sm font-medium hover:bg-secondary"
        >
          Đóng
        </button>
      </div>
    );
  }

  return (
    <Elements
      stripe={stripe}
      options={{
        clientSecret,
        appearance: {
          theme: 'night',
          variables: {
            colorPrimary: '#7c3aed',
            colorBackground: 'transparent',
            colorText: 'currentColor',
            colorDanger: '#e11d48',
            fontFamily: 'Inter, system-ui, sans-serif',
            borderRadius: '8px',
          },
          labels: 'floating',
        },
        locale: 'vi',
      }}
    >
      <PaymentFormBody
        successUrl={successUrl}
        cancelUrl={cancelUrl}
        amountLabel={amountLabel}
        onClose={onClose}
      />
    </Elements>
  );
}

function PaymentFormBody({
  successUrl,
  cancelUrl,
  amountLabel,
  onClose,
}: Pick<Props, 'successUrl' | 'cancelUrl' | 'amountLabel' | 'onClose'>) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setSubmitting(true);
    setError(null);

    const { error: confirmError } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: successUrl,
      },
    });

    if (confirmError) {
      // confirmPayment only returns here for inline errors (e.g. card declined).
      // Successful confirmations trigger a redirect, so this branch is the
      // unhappy path.
      const msg = confirmError.message ?? 'Thanh toán thất bại.';
      setError(msg);
      toast.error('Thanh toán thất bại', msg);
      setSubmitting(false);
      return;
    }

    // If we get here without redirect (shouldn't happen on success), close.
    setSubmitting(false);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <PaymentElement
        options={{
          layout: 'tabs',
          paymentMethodOrder: ['card'],
          // Hide some less-relevant methods for a cleaner UX
          // (Stripe.js will only show methods supported by the PaymentIntent currency)
          fields: { billingDetails: 'auto' },
        }}
      />

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-3 pt-2">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="inline-flex h-10 items-center gap-1 rounded-lg border border-border bg-card px-4 text-sm font-medium hover:bg-secondary disabled:opacity-60"
        >
          <X className="h-4 w-4" />
          Huỷ
        </button>
        <button
          type="submit"
          disabled={submitting || !stripe || !elements}
          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-md transition hover:bg-primary/90 disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Đang xử lý…
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4" />
              Thanh toán {amountLabel}
            </>
          )}
        </button>
      </div>
    </form>
  );
}