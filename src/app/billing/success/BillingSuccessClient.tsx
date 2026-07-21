'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  CheckCircle2,
  Loader2,
  Clock,
  XCircle,
  Copy,
  Mail,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

type Status = 'polling' | 'success' | 'pending' | 'timeout' | 'unauthenticated';

interface MeResponse {
  user: null | {
    plan: 'free' | 'pro' | 'team';
    tokens: { quota: number; used: number; remaining: number; unlimited: boolean };
  };
}

const SUPPORT_EMAIL = 'support@promp-tesseract.app';

export function BillingSuccessClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const sessionId = searchParams.get('session_id');
  /** `?vietqr=1` is set by /billing/vietqr-pay when user clicks
   *  "Tôi đã thanh toán". Tells us the success page to expect a delayed
   *  admin-confirmed activation, not an instant webhook. */
  const isVietQr = searchParams.get('vietqr') === '1';

  const [status, setStatus] = useState<Status>('polling');
  const [plan, setPlan] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const [copied, setCopied] = useState(false);

  // Poll /api/auth/me until plan != 'free'.
  //  - PayOS (default): webhook fires within seconds → 30s budget.
  //  - VietQR (?vietqr=1): admin manually confirms after seeing the bank
  //    transfer → can take minutes to hours. We poll for 5 min before
  //    giving up and showing the "pending confirmation" panel.
  useEffect(() => {
    if (!sessionId) {
      setStatus('timeout');
      return;
    }
    let cancelled = false;
    const MAX_ATTEMPTS = isVietQr ? 100 : 20; // 100 * 3s = 5 min for VietQR
    const POLL_MS = isVietQr ? 3_000 : 1_500;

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
          setTimeout(() => {
            if (!cancelled) router.push('/settings');
          }, 3000);
          return;
        }
        if (attempts + 1 >= MAX_ATTEMPTS) {
          // For VietQR we set status='pending' instead of 'timeout' — admin
          // can still confirm after the user has left this page.
          setStatus(isVietQr ? 'pending' : 'timeout');
          return;
        }
        setTimeout(poll, POLL_MS);
      } catch {
        if (!cancelled) setStatus('timeout');
      }
    }

    const initial = setTimeout(poll, 500);
    return () => {
      cancelled = true;
      clearTimeout(initial);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, isVietQr]);

  async function copySession() {
    if (!sessionId) return;
    try {
      await navigator.clipboard.writeText(sessionId);
      setCopied(true);
      toast.success('Đã copy mã', 'Gửi mã này cho support nếu cần');
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Không thể copy — vui lòng copy thủ công');
    }
  }

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      {status === 'polling' && (
        <>
          {isVietQr ? (
            <Clock className="h-16 w-16 animate-pulse text-amber-500" />
          ) : (
            <Loader2 className="h-16 w-16 animate-spin text-primary" />
          )}
          <h1 className="mt-6 text-2xl font-bold">
            {isVietQr
              ? 'Đang chờ admin xác nhận thanh toán…'
              : 'Đang xác nhận thanh toán…'}
          </h1>
          <p className="mt-2 max-w-md text-sm text-muted-foreground">
            {isVietQr ? (
              <>
                Đã nhận yêu cầu chuyển khoản. Admin sẽ xác nhận trong vài phút
                khi tiền vào tài khoản. Trang sẽ tự cập nhật khi gói được kích hoạt.
              </>
            ) : (
              <>
                Vui lòng đợi trong giây lát, hệ thống đang đồng bộ với cổng thanh toán.
                <br />
                (Lần thử {attempts + 1}/{isVietQr ? 100 : 20})
              </>
            )}
          </p>
          {sessionId ? (
            <button
              type="button"
              onClick={copySession}
              className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2 py-1 text-xs text-muted-foreground hover:bg-secondary"
            >
              {copied ? <CheckCircle2 className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              Mã phiên: <code className="font-mono">{sessionId}</code>
            </button>
          ) : null}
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

      {status === 'pending' && (
        <>
          <Clock className="h-16 w-16 text-amber-500" />
          <h1 className="mt-6 text-2xl font-bold">Đang chờ admin xác nhận</h1>
          <p className="mt-3 max-w-md text-sm text-muted-foreground">
            Sau 5 phút vẫn chưa có phản hồi, admin có thể đang kiểm tra sao kê
            ngân hàng. Vui lòng giữ trang này hoặc tự refresh sau 5–10 phút.
            Liên hệ support kèm{' '}
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=VietQR%20session%20${sessionId ?? ''}`}
              className="font-medium text-primary hover:underline"
            >
              {SUPPORT_EMAIL}
            </a>{' '}
            nếu quá 24h chưa kích hoạt.
          </p>
          {sessionId ? (
            <button
              type="button"
              onClick={copySession}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground hover:bg-secondary"
            >
              {copied ? (
                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>Mã phiên:</span>{' '}
              <code className="font-mono">{sessionId}</code>
            </button>
          ) : null}
          <div className="mt-6 flex gap-3">
            <button
              onClick={() => router.refresh()}
              className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Loader2 className="mr-2 h-4 w-4" />
              Kiểm tra lại
            </button>
            <Link
              href="/settings"
              className="inline-flex h-10 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-secondary"
            >
              <Mail className="mr-2 h-4 w-4" />
              Liên hệ support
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
  );
}
