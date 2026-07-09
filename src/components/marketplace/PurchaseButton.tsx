'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, ShoppingCart } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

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

export function PurchaseButton({ listingId, priceCents, currency }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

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
      // Stripe Elements integration would mount the Payment Element here.
      // For v1 we surface the PaymentIntent metadata and a simulated success
      // path; the real Stripe.js wiring can drop in via @stripe/stripe-js
      // without changing this handler.
      toast.info(
        'Đã tạo PaymentIntent',
        'Stripe Elements chưa được mount trong v1 này — vui lòng tích hợp @stripe/stripe-js để thanh toán thực.',
      );
      router.push(body.successUrl ?? `/marketplace/${listingId}?purchased=1`);
    } catch (err) {
      toast.error('Mua thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  return (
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
  );
}