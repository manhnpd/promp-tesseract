'use client';

/**
 * PayOSCheckout — thin client wrapper for /billing/checkout?provider=payos.
 *
 * Mirrors the previous /billing/payos-checkout/page.tsx behavior:
 *   - status=succeeded → show success card + countdown to /dashboard
 *   - status=cancel    → show cancel message
 *   - otherwise        → POST /api/billing/payos-checkout, redirect to checkoutUrl
 *
 * The status branch handles PayOS's return/cancel URL so deep links from
 * PayOS continue to work after the redirect wrapper takes over.
 */

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Loader2,
  XCircle,
  Copy,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { Card } from '@/components/enhance/Select';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useToast } from '@/components/ui/Toast';

type Step = 'loading' | 'redirecting' | 'error' | 'succeeded';

interface CheckoutResponse {
  sessionId?: string;
  orderCode?: string;
  plan?: string;
  amountVnd?: number;
  checkoutUrl?: string;
  expiresAt?: string;
  error?: string;
  message?: string;
}

const PLAN_DETAILS: Record<string, { name: string; quota: string }> = {
  pro: { name: 'Pro', quota: '1.000.000 token / tháng' },
  team: { name: 'Team', quota: 'Không giới hạn token' },
};

// Hard cap on how many times the checkout POST can fire per mount. If a
// re-render ever re-triggers the effect (e.g. an unstable `toast` reference),
// this stops the runaway loop after a few attempts.
const MAX_CHECKOUT_ATTEMPTS = 3;

function PayOSCheckoutInner() {
  const toast = useToast();
  const router = useRouter();
  const search = useSearchParams();

  const plan = (search.get('plan') ?? 'pro') as 'pro' | 'team';
  const status = search.get('status');

  const [step, setStep] = useState<Step>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [data, setData] = useState<CheckoutResponse | null>(null);
  const [copied, setCopied] = useState(false);
  const attemptCountRef = useRef(0);

  // Returned from PayOS (status=...) — show the result.
  useEffect(() => {
    if (status === 'succeeded') {
      setStep('succeeded');
      const t = setTimeout(() => router.replace('/dashboard'), 1500);
      return () => clearTimeout(t);
    }
    if (status === 'cancel') {
      setStep('error');
      setErrorMsg('Bạn đã hủy thanh toán. Có thể thử lại bất cứ lúc nào.');
    }
  }, [status, router]);

  // Initial fetch: create checkout link and redirect to PayOS.
  useEffect(() => {
    if (status) return; // we're on a return-URL branch
    if (!plan || !PLAN_DETAILS[plan]) {
      setStep('error');
      setErrorMsg('Thiếu hoặc sai plan. Vui lòng bắt đầu từ /pricing.');
      return;
    }
    // Defense in depth: bail out if the effect re-fires after we already
    // succeeded, errored, or hit the attempt cap. Combined with the
    // useToast() memoization fix in Toast.tsx, this guarantees the fetch
    // never runs more than MAX_CHECKOUT_ATTEMPTS times per mount.
    if (step === 'error' || step === 'redirecting' || step === 'succeeded') return;
    if (attemptCountRef.current >= MAX_CHECKOUT_ATTEMPTS) return;
    attemptCountRef.current += 1;

    let cancelled = false;
    setStep('loading');
    void (async () => {
      try {
        const csrf = await getCsrfHeaders('POST');
        const res = await fetch('/api/billing/payos-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...csrf },
          body: JSON.stringify({ plan }),
        });
        const body = (await res.json()) as CheckoutResponse;
        if (cancelled) return;
        if (!res.ok) {
          setStep('error');
          // Surface the actual error (e.g. "PayOS chưa cấu hình") instead
          // of a generic 5xx message — config errors are 503s with a
          // clear body.message the API already provides.
          const message =
            body.message ?? (res.status === 401
              ? 'Vui lòng đăng nhập để tiếp tục.'
              : res.status === 503
                ? 'Cổng thanh toán PayOS chưa được cấu hình. Liên hệ support.'
                : `Lỗi ${res.status}`);
          setErrorMsg(message);
          toast.error('Không thể tạo thanh toán', message);
          return;
        }
        setData(body);
        setStep('redirecting');
        window.location.href = body.checkoutUrl ?? '';
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Lỗi không xác định';
        setStep('error');
        setErrorMsg(message);
        toast.error('Lỗi kết nối', message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [plan, status, toast, step]);

  async function copyCheckoutUrl() {
    if (!data?.checkoutUrl) return;
    try {
      await navigator.clipboard.writeText(data.checkoutUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Không copy được — hãy copy thủ công từ thanh địa chỉ.');
    }
  }

  const details = PLAN_DETAILS[plan] ?? PLAN_DETAILS.pro!;

  if (step === 'succeeded') {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16 text-center">
        <CheckCircle2 className="h-12 w-12 text-emerald-500" />
        <h1 className="mt-4 text-2xl font-bold">Thanh toán thành công!</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Đang kích hoạt gói <strong>{details.name}</strong>...
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
        >
          Vào dashboard →
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-16">
      {step === 'loading' || step === 'redirecting' ? (
        <Card className="glass w-full p-8 text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-primary" />
          <h1 className="mt-4 text-lg font-semibold">Đang chuyển đến PayOS…</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Mở cổng thanh toán PayOS để hoàn tất giao dịch.
          </p>
          {data?.checkoutUrl ? (
            <div className="mt-4">
              <button
                onClick={copyCheckoutUrl}
                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <Copy className="h-3 w-3" />
                {copied ? 'Đã copy' : 'Copy link thanh toán'}
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      {step === 'error' ? (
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
      ) : null}
    </main>
  );
}

export function PayOSCheckout() {
  return (
    <Suspense fallback={null}>
      <PayOSCheckoutInner />
    </Suspense>
  );
}
