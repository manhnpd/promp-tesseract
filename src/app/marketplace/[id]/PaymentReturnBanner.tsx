'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, XCircle, Clock, X, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

type Provider = 'vnpay' | 'momo' | 'sepay';
type Status = 'success' | 'cancelled' | 'failed' | 'pending';

interface PaymentResult {
  provider: Provider;
  status: Status;
  /** VNPay return URL can carry signature=fail even when status is "pending". */
  signatureFailed?: boolean;
}

function parseResult(searchParams: Record<string, string | string[] | undefined>): PaymentResult | null {
  const providers: Provider[] = ['vnpay', 'momo', 'sepay'];
  for (const provider of providers) {
    const raw = searchParams[provider];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value === 'success' || value === 'cancelled' || value === 'failed' || value === 'pending') {
      const sigRaw = searchParams.signature;
      const signatureFailed = Array.isArray(sigRaw) ? sigRaw[0] === 'fail' : sigRaw === 'fail';
      return { provider, status: value, signatureFailed };
    }
  }
  return null;
}

const COPY: Record<Provider, Record<Status, string>> = {
  vnpay: {
    success: 'Thanh toán VNPay thành công. Prompt đang được mở khóa…',
    cancelled: 'Bạn đã hủy thanh toán VNPay.',
    failed: 'Thanh toán VNPay thất bại. Vui lòng thử lại.',
    pending: 'VNPay đang xử lý thanh toán của bạn. Trang sẽ tự cập nhật khi hoàn tất.',
  },
  momo: {
    success: 'Thanh toán MoMo thành công. Prompt đang được mở khóa…',
    cancelled: 'Bạn đã hủy thanh toán MoMo.',
    failed: 'Thanh toán MoMo thất bại. Vui lòng thử lại.',
    pending: 'MoMo đang xử lý thanh toán của bạn. Trang sẽ tự cập nhật khi hoàn tất.',
  },
  sepay: {
    success: 'Thanh toán SePay thành công. Prompt đang được mở khóa…',
    cancelled: 'Bạn đã hủy thanh toán SePay.',
    failed: 'Thanh toán SePay thất bại. Vui lòng thử lại.',
    pending: 'SePay đang chờ xác nhận từ ngân hàng. Trang sẽ tự cập nhật.',
  },
};

const PROVIDER_LABEL: Record<Provider, string> = {
  vnpay: 'VNPay',
  momo: 'MoMo',
  sepay: 'SePay',
};

const TONE: Record<Status, { ring: string; bg: string; text: string; icon: typeof CheckCircle2 }> = {
  success: {
    ring: 'border-emerald-500/50',
    bg: 'bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
    icon: CheckCircle2,
  },
  cancelled: {
    ring: 'border-border',
    bg: 'bg-secondary/40',
    text: 'text-muted-foreground',
    icon: X,
  },
  failed: {
    ring: 'border-red-500/50',
    bg: 'bg-red-500/10',
    text: 'text-red-700 dark:text-red-300',
    icon: XCircle,
  },
  pending: {
    ring: 'border-amber-500/50',
    bg: 'bg-amber-500/10',
    text: 'text-amber-800 dark:text-amber-300',
    icon: Clock,
  },
};

interface Props {
  searchParams: Record<string, string | string[] | undefined>;
}

/**
 * Client island rendered above the listing purchase CTA. Reads
 * `?vnpay|momo|sepay=success|cancelled|failed|pending` from URL and renders
 * a colored banner so the buyer sees the result of their just-completed
 * gateway redirect. Success banners auto-dismiss after 6 seconds and
 * refresh the server-rendered listing so license unlocks take effect.
 */
export function PaymentReturnBanner({ searchParams }: Props) {
  const router = useRouter();
  const result = parseResult(searchParams);
  const [dismissed, setDismissed] = useState(false);

  // For "success" the page needs to re-fetch to show license-gated content.
  // For "pending" we poll once to catch the eventual IPN webhook.
  useEffect(() => {
    if (!result) return;
    if (result.status === 'success') {
      router.refresh();
      const t = setTimeout(() => setDismissed(true), 6_000);
      return () => clearTimeout(t);
    }
    if (result.status === 'pending') {
      // MoMo/VNPay IPN occasionally fires AFTER the return redirect.
      // Poll the listing a couple of times to pick the license up.
      const interval = setInterval(() => router.refresh(), 2_500);
      const stop = setTimeout(() => clearInterval(interval), 30_000);
      return () => {
        clearInterval(interval);
        clearTimeout(stop);
      };
    }
    return;
  }, [result, router]);

  if (!result || dismissed) return null;

  const tone = TONE[result.status];
  const Icon = tone.icon;
  const message = COPY[result.provider][result.status];

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'relative mb-4 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-sm',
        tone.ring,
        tone.bg,
        tone.text,
      )}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="flex-1 leading-relaxed">
        <p>{message}</p>
        {result.signatureFailed && result.status === 'pending' ? (
          <p className="mt-1 flex items-center gap-1 text-xs">
            <ShieldAlert className="h-3 w-3" />
            <span>Chữ ký xác thực không khớp — vui lòng liên hệ support nếu trạng thái không cập nhật.</span>
          </p>
        ) : null}
      </div>
      <span className="rounded-full bg-background/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
        {PROVIDER_LABEL[result.provider]}
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="-mr-1 -mt-1 rounded-md p-1 text-current opacity-60 transition hover:bg-background/40 hover:opacity-100"
        aria-label="Đóng thông báo"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
