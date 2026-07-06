'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';

type Status = 'polling' | 'success' | 'timeout' | 'unauthenticated';

interface MeResponse {
  user: null | {
    plan: 'free' | 'pro' | 'team';
    tokens: { quota: number; used: number; remaining: number; unlimited: boolean };
  };
}

export default function BillingSuccessPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get('session_id');

  const [status, setStatus] = useState<Status>('polling');
  const [plan, setPlan] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);

  // Poll /api/auth/me until plan != 'free' (webhook took effect) or timeout.
  // Stripe webhook → setUserPlan → next /me returns new plan.
  useEffect(() => {
    if (!sessionId) {
      // User came here directly without checkout
      setStatus('timeout');
      return;
    }
    let cancelled = false;
    const MAX_ATTEMPTS = 20; // 20 * 1.5s = 30s

    async function poll() {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        if (cancelled) return;
        if (res.status === 401) {
          setStatus('unauthenticated');
          return;
        }
        const data = (await res.json()) as MeResponse;
        const next = data.user?.plan;
        setPlan(next ?? null);
        setAttempts((a) => a + 1);

        if (next && next !== 'free') {
          setStatus('success');
          // Auto-redirect to settings after 3s so user sees confirmation first
          setTimeout(() => {
            if (!cancelled) router.push('/settings');
          }, 3000);
          return;
        }
        if (attempts + 1 >= MAX_ATTEMPTS) {
          setStatus('timeout');
          return;
        }
        // Retry
        setTimeout(poll, 1500);
      } catch {
        if (!cancelled) setStatus('timeout');
      }
    }

    // Small delay so Stripe webhook has a head start
    const initial = setTimeout(poll, 500);
    return () => {
      cancelled = true;
      clearTimeout(initial);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  return (
    <>
      <Header />
      <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
        {status === 'polling' && (
          <>
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
            <h1 className="mt-6 text-2xl font-bold">Đang xác nhận thanh toán...</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Vui lòng đợi trong giây lát, hệ thống đang đồng bộ với Stripe.
              <br />
              (Lần thử {attempts + 1}/20)
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle2 className="h-16 w-16 text-emerald-500" />
            <h1 className="mt-6 text-3xl font-bold">Thanh toán thành công!</h1>
            <p className="mt-3 text-muted-foreground">
              Tài khoản của bạn đã được nâng cấp lên gói{' '}
              <span className="font-semibold uppercase text-foreground">{plan}</span>.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Đang chuyển đến trang Settings trong 3 giây...
            </p>
            <div className="mt-6 flex gap-3">
              <Link
                href="/settings"
                className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Đi đến Settings
              </Link>
              <Link
                href="/"
                className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
              >
                Về trang chủ
              </Link>
            </div>
          </>
        )}

        {status === 'timeout' && (
          <>
            <XCircle className="h-16 w-16 text-amber-500" />
            <h1 className="mt-6 text-2xl font-bold">Đang xử lý...</h1>
            <p className="mt-3 text-muted-foreground">
              Thanh toán đã được ghi nhận nhưng hệ thống đang mất thêm chút thời gian để đồng bộ.
              Bạn có thể đợi thêm vài phút hoặc liên hệ support nếu vẫn không thấy gói được cập nhật.
            </p>
            <div className="mt-6 flex gap-3">
              <button
                onClick={() => router.refresh()}
                className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
              >
                Thử lại
              </button>
              <Link
                href="/settings"
                className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
              >
                Đi đến Settings
              </Link>
            </div>
          </>
        )}

        {status === 'unauthenticated' && (
          <>
            <XCircle className="h-16 w-16 text-destructive" />
            <h1 className="mt-6 text-2xl font-bold">Phiên đăng nhập đã hết</h1>
            <p className="mt-3 text-muted-foreground">
              Vui lòng đăng nhập lại để xem gói đã được cập nhật.
            </p>
            <Link
              href="/login?next=/settings"
              className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Đăng nhập lại
            </Link>
          </>
        )}
      </main>
      <Footer />
    </>
  );
}