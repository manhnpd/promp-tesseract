'use client';

import dynamic from 'next/dynamic';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ShoppingCart } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

// StripePaymentForm pulls in @stripe/stripe-js + @stripe/react-stripe-js
// (~40 KB gz). Lazy-load so the marketplace listing page doesn't pay the
// cost until the buyer actually clicks "Mua ngay".
const StripePaymentFormLazy = dynamic(
  () => import('./StripePaymentForm').then((m) => m.StripePaymentForm),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ),
  },
);

interface Props {
  listingId: number;
  priceCents: number;
  currency: string;
}

function formatPrice(cents: number, currency: string): string {
  const amount = cents / 100;
  if (currency === 'vnd') return `${amount.toLocaleString('vi-VN')}₫`;
  return `$${amount.toFixed(2)}`;
}

interface IntentData {
  clientSecret: string;
  paymentIntentId: string;
  amountCents: number;
  currency: string;
  successUrl: string;
  cancelUrl: string;
}

export function PurchaseButton({ listingId, priceCents, currency }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [intent, setIntent] = useState<IntentData | null>(null);

  async function buy() {
    setLoading(true);
    try {
      const res = await fetch(`/api/marketplace/listings/${listingId}/purchase`, { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi mua');
          router.push(`/login?next=/marketplace/${listingId}`);
          return;
        }
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      // Open Stripe Elements modal with the PaymentIntent's clientSecret
      setIntent(body as IntentData);
    } catch (err) {
      toast.error('Mua thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  function closeModal() {
    setIntent(null);
  }

  return (
    <>
      <button
        type="button"
        onClick={buy}
        disabled={loading}
        className="inline-flex h-12 items-center gap-2 rounded-xl bg-primary px-8 text-base font-semibold text-primary-foreground shadow-lg transition hover:bg-primary/90 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ShoppingCart className="h-4 w-4" />
        )}
        Mua ngay · {formatPrice(priceCents, currency)}
      </button>

      <Modal
        open={!!intent}
        onClose={closeModal}
        title="Thanh toán"
        description={`Mua prompt — tổng ${formatPrice(intent?.amountCents ?? priceCents, intent?.currency ?? currency)}`}
        size="md"
      >
        {intent ? (
          <StripePaymentFormLazy
            clientSecret={intent.clientSecret}
            successUrl={intent.successUrl}
            cancelUrl={intent.cancelUrl}
            amountLabel={formatPrice(intent.amountCents, intent.currency)}
            onClose={closeModal}
          />
        ) : null}
      </Modal>
    </>
  );
}