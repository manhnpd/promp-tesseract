'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Loader2,
  CreditCard,
  Banknote,
  Wallet,
  QrCode,
  ShieldCheck,
  ChevronLeft,
} from 'lucide-react';
import type { MarketplaceListing } from '@/lib/marketplace/queries';
import { CheckoutProviderCard } from './CheckoutProviderCard';
import { useToast } from '@/components/ui/Toast';

type ProviderId = 'stripe' | 'vnpay' | 'momo' | 'sepay';

interface CheckoutClientProps {
  listing: MarketplaceListing;
  isLoggedIn: boolean;
}

const PROVIDERS: Array<{
  id: ProviderId;
  label: string;
  sublabel: string;
  bullets: string[];
  icon: typeof CreditCard;
  endpoint: string;
  /** Field on the JSON response that contains the redirect URL. */
  redirectField: 'url' | 'paymentUrl' | 'payUrl' | 'checkoutUrl';
  accent: { ring: string; bg: string; text: string; badgeBg: string };
  /** Whether this provider supports the listing's currency. */
  supportsCurrency: (_currency: string) => boolean;
}> = [
  {
    id: 'stripe',
    label: 'Stripe',
    sublabel: 'Thẻ quốc tế (Visa, Mastercard, Amex)',
    bullets: ['Visa', 'Mastercard', 'Apple Pay'],
    icon: CreditCard,
    endpoint: '/api/payment/stripe/create',
    redirectField: 'url',
    accent: {
      ring: 'border-primary',
      bg: 'bg-primary/10',
      text: 'text-primary',
      badgeBg: 'bg-primary',
    },
    supportsCurrency: (_currency) => true,
  },
  {
    id: 'vnpay',
    label: 'VNPay',
    sublabel: 'Chuyển khoản ngân hàng VN + QR',
    bullets: ['QR', 'ATM', 'Visa'],
    icon: Banknote,
    endpoint: '/api/payment/vnpay/create',
    redirectField: 'paymentUrl',
    accent: {
      ring: 'border-sky-500',
      bg: 'bg-sky-500/10',
      text: 'text-sky-700 dark:text-sky-300',
      badgeBg: 'bg-sky-500',
    },
    supportsCurrency: (c) => c === 'vnd',
  },
  {
    id: 'momo',
    label: 'MoMo',
    sublabel: 'Ví MoMo + liên kết ngân hàng',
    bullets: ['Ví MoMo', 'QR', 'ATM'],
    icon: Wallet,
    endpoint: '/api/payment/momo/create',
    redirectField: 'payUrl',
    accent: {
      ring: 'border-pink-500',
      bg: 'bg-pink-500/10',
      text: 'text-pink-700 dark:text-pink-300',
      badgeBg: 'bg-pink-500',
    },
    supportsCurrency: (c) => c === 'vnd',
  },
  {
    id: 'sepay',
    label: 'SePay',
    sublabel: 'Chuyển khoản ngân hàng VN (40+ banks)',
    bullets: ['VCB', 'TCB', 'MB', 'ACB'],
    icon: QrCode,
    endpoint: '/api/payment/sepay/create',
    redirectField: 'checkoutUrl',
    accent: {
      ring: 'border-sky-400',
      bg: 'bg-sky-400/10',
      text: 'text-sky-700 dark:text-sky-300',
      badgeBg: 'bg-sky-400',
    },
    supportsCurrency: (c) => c === 'vnd',
  },
];

/**
 * Client-side checkout flow:
 *  1. User picks a payment method (radio cards).
 *  2. User ticks "Tôi đồng ý với điều khoản" — required before Pay enables.
 *  3. On Pay: POST `/api/payment/<provider>/create` with `{ listingId }`.
 *     Response's redirect field → window.location.href.
 *  4. Errors: Toast.
 *
 * No new API routes; this component is a thin UX wrapper around the existing
 * POST /api/payment/{stripe,vnpay,momo,sepay}/create endpoints.
 */
export function CheckoutClient({ listing, isLoggedIn }: CheckoutClientProps) {
  const router = useRouter();
  const toast = useToast();
  const [provider, setProvider] = useState<ProviderId>('stripe');
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);

  async function pay() {
    if (!isLoggedIn) {
      router.push(`/login?next=/checkout/${listing.id}`);
      return;
    }
    if (!agreed) return;
    const prov = PROVIDERS.find((p) => p.id === provider);
    if (!prov) return;

    setLoading(true);
    try {
      const res = await fetch(prov.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId: listing.id }),
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown> & {
        error?: string;
        message?: string;
      };
      if (res.status === 401) {
        toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi thanh toán.');
        router.push(`/login?next=/checkout/${listing.id}`);
        return;
      }
      if (!res.ok) {
        const msg =
          body.message ??
          (body.error === 'stripe_not_configured'
            ? 'Stripe chưa được cấu hình trên production.'
            : body.error === 'momo_not_configured' ||
                body.error === 'vnpay_not_configured' ||
                body.error === 'sepay_not_configured'
              ? 'Cổng thanh toán chưa sẵn sàng. Liên hệ admin.'
              : `Lỗi ${res.status}`);
        toast.error('Không thể tạo thanh toán', msg);
        return;
      }
      const redirectUrl = body[prov.redirectField];
      if (typeof redirectUrl !== 'string' || !redirectUrl) {
        toast.error('Phản hồi không hợp lệ', 'Thiếu URL thanh toán từ cổng.');
        return;
      }
      window.location.href = redirectUrl;
    } catch (err) {
      toast.error(
        'Lỗi kết nối',
        err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-6">
      {/* Step 1: Choose payment method */}
      <div className="rounded-2xl border border-border bg-card/60 p-5 shadow-sm">
        <h2 className="text-base font-semibold">1. Chọn phương thức thanh toán</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Listing hiện ở <strong className="uppercase">{listing.currency}</strong>. Các cổng VN chỉ hỗ trợ VND.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {PROVIDERS.map((p) => {
            const supported = p.supportsCurrency(listing.currency);
            return (
              <CheckoutProviderCard
                key={p.id}
                value={p.id}
                label={p.label}
                sublabel={p.sublabel}
                bullets={p.bullets}
                icon={p.icon}
                accent={p.accent}
                selectedValue={provider}
                onSelect={(v) => setProvider(v as ProviderId)}
                disabled={!supported}
                disabledReason={!supported ? 'Chỉ hỗ trợ VND' : undefined}
              />
            );
          })}
        </div>
      </div>

      {/* Step 2: Terms */}
      <div className="rounded-2xl border border-border bg-card/60 p-5 shadow-sm">
        <h2 className="text-base font-semibold">2. Điều khoản</h2>
        <label className="mt-3 flex cursor-pointer items-start gap-3 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
            aria-describedby="terms-detail"
          />
          <span id="terms-detail">
            Tôi đồng ý với{' '}
            <Link href="/terms" className="font-medium text-primary hover:underline">
              điều khoản sử dụng
            </Link>{' '}
            và cấp quyền sử dụng prompt này cho mục đích cá nhân &amp; thương mại theo license
            vĩnh viễn. Không hoàn tiền sau khi prompt đã mở khóa.
          </span>
        </label>
      </div>

      {/* Step 3: Pay */}
      <div className="rounded-2xl border border-primary/40 bg-primary/5 p-5 shadow-sm">
        <h2 className="text-base font-semibold">3. Thanh toán</h2>
        <button
          type="button"
          disabled={!agreed || loading}
          onClick={pay}
          className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <ShieldCheck className="h-5 w-5" />
          )}
          {loading
            ? 'Đang chuyển đến cổng thanh toán…'
            : `Thanh toán qua ${PROVIDERS.find((p) => p.id === provider)?.label ?? ''}`}
        </button>
        {!isLoggedIn ? (
          <p className="mt-3 text-center text-xs text-amber-700 dark:text-amber-300">
            Bạn cần đăng nhập trước khi thanh toán — sẽ được chuyển sang trang đăng nhập.
          </p>
        ) : null}
      </div>

      <p className="text-center">
        <Link
          href={`/marketplace/${listing.id}`}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3 w-3" />
          Quay lại listing
        </Link>
      </p>
    </section>
  );
}
