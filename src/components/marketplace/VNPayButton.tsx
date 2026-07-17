'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Loader2, Banknote } from 'lucide-react';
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

/**
 * VNPayButton — calls /api/payment/vnpay/create, then redirects to the
 * signed VNPay gateway URL. Buyer completes payment on bank app / ATM,
 * then VNPay redirects back to /api/payment/vnpay/return.
 *
 * Currency guard: VNPay only supports VND. For USD listings, the button
 * is hidden by the parent (or shows a "VND only" tooltip).
 */
export function VNPayButton({ listingId, priceCents, currency }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  // VNPay amount minimum is 1.000 VND; we surface that as a tooltip hint.
  const tooSmall = currency === 'vnd' && priceCents < 100_000;

  async function pay() {
    setLoading(true);
    try {
      const res = await fetch('/api/payment/vnpay/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi mua');
          router.push(`/login?next=/marketplace/${listingId}`);
          return;
        }
        if (res.status === 503) {
          toast.error('VNPay chưa cấu hình', 'Liên hệ admin để bật.');
          return;
        }
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      // Redirect to VNPay gateway. User completes payment there.
      window.location.href = body.paymentUrl;
    } catch (err) {
      toast.error('Không thể tạo thanh toán VNPay', err instanceof Error ? err.message : 'Lỗi');
      setLoading(false);
    }
  }

  if (currency !== 'vnd') return null;

  return (
    <button
      type="button"
      onClick={pay}
      disabled={loading || tooSmall}
      title={tooSmall ? 'VNPay yêu cầu tối thiểu 1.000 VND' : 'Thanh toán qua VNPay (ngân hàng VN, ATM, QR)'}
      className="inline-flex h-12 items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-6 text-base font-semibold text-primary shadow-sm transition hover:bg-primary/20 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
      VNPay · {formatPrice(priceCents, currency)}
    </button>
  );
}