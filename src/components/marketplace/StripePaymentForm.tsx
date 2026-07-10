'use client';

import { useState } from 'react';
import { Elements, PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { loadStripe, type Stripe } from '@stripe/stripe-js';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

// loadStripe is async — memoize at module scope so we share a single Stripe
// instance across renders (per @stripe/stripe-js docs).
let stripePromise: Promise<Stripe | null> | null = null;
function getStripe(): Promise<Stripe | null> {
  if (!stripePromise) {
    const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
    if (!key) {
      // Dev convenience: log but don't crash — the Elements provider below
      // will fail loudly if Stripe.js can't init.
      console.warn('[Stripe] NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY is not set');
    }
    stripePromise = loadStripe(key ?? 'pk_test_placeholder');
  }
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
  return (
    <Elements
      stripe={getStripe()}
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
          onClick={() => {
            // Stripe.js handles redirect cleanup; just close our modal.
            window.location.href = cancelUrl;
          }}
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