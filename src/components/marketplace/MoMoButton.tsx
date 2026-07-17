'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Loader2, Smartphone } from 'lucide-react';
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
 * MoMoButton — calls /api/payment/momo/create, then redirects to the
 * signed payUrl MoMo returns. Buyer completes payment in MoMo app.
 *
 * Hidden for non-VND listings (MoMo only supports VND).
 */
export function MoMoButton({ listingId, priceCents, currency }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  const tooSmall = currency === 'vnd' && priceCents < 100_000;

  async function pay() {
    setLoading(true);
    try {
      const res = await fetch('/api/payment/momo/create', {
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
          toast.error('MoMo chưa cấu hình', 'Liên hệ admin để bật.');
          return;
        }
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      // Prefer deep link on mobile (opens MoMo app), fall back to web payUrl
      const target = body.deeplink || body.payUrl;
      if (!target) {
        throw new Error('MoMo không trả về payUrl hợp lệ');
      }
      window.location.href = target;
    } catch (err) {
      toast.error('Không thể tạo thanh toán MoMo', err instanceof Error ? err.message : 'Lỗi');
      setLoading(false);
    }
  }

  if (currency !== 'vnd') return null;

  return (
    <button
      type="button"
      onClick={pay}
      disabled={loading || tooSmall}
      title={tooSmall ? 'MoMo yêu cầu tối thiểu 1.000 VND' : 'Thanh toán qua MoMo (ví MoMo, QR)'}
      className="inline-flex h-12 items-center gap-2 rounded-xl border border-pink-500/40 bg-pink-500/10 px-6 text-base font-semibold text-pink-700 shadow-sm transition hover:bg-pink-500/20 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 dark:text-pink-300"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Smartphone className="h-4 w-4" />}
      MoMo · {formatPrice(priceCents, currency)}
    </button>
  );
}