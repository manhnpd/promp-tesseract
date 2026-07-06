'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles, Crown, Building } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';

interface Props {
  plan: 'free' | 'pro' | 'team';
  label: string;
  icon: 'sparkles' | 'crown' | 'building';
  href?: string;
  className?: string;
  feature?: boolean;
}

export function UpgradeButton({ plan, label, icon, href, className, feature }: Props) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const Icon =
    icon === 'sparkles'
      ? Sparkles
      : icon === 'crown'
        ? Crown
        : Building;

  // Free = just go home
  if (plan === 'free') {
    return (
      <Link
        href={href ?? '/'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium border border-border bg-card hover:bg-secondary ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
      </Link>
    );
  }

  // Team = sales contact (no self-serve)
  if (plan === 'team') {
    return (
      <Link
        href={href ?? 'mailto:sales@promptoptimizer.app?subject=Team%20plan%20inquiry'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium border border-border bg-card hover:bg-secondary ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
      </Link>
    );
  }

  // Pro: payment-required flow. Tries Stripe first, falls back to the
  // mock gateway if Stripe isn't configured and ENABLE_MOCK_PAYMENT=true.
  async function handleClick() {
    setLoading(true);
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        message?: string;
      };

      if (res.ok && body.url) {
        window.location.href = body.url;
        return;
      }

      if (res.status === 401) {
        toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi nâng cấp');
        router.push(`/login?next=/pricing`);
        return;
      }

      // Stripe unavailable — try mock gateway (gated by ENABLE_MOCK_PAYMENT)
      if (
        body.error === 'stripe_not_configured' ||
        body.error === 'price_not_configured' ||
        res.status === 503
      ) {
        const mockRes = await fetch('/api/billing/mock-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan }),
        });
        const mockBody = (await mockRes.json().catch(() => ({}))) as {
          sessionId?: string;
          plan?: string;
          error?: string;
          message?: string;
        };
        if (mockRes.ok && mockBody.sessionId) {
          toast.info('Demo mode', 'Stripe chưa cấu hình — chuyển sang mock gateway.');
          router.push(`/billing/mock-pay?session_id=${mockBody.sessionId}&plan=${plan}`);
          return;
        }

        // Mock also unavailable — try VietQR (last resort for Vietnamese users)
        if (mockBody.error === 'mock_payment_disabled' || mockRes.status === 403) {
          const vqrRes = await fetch('/api/billing/vietqr-checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plan }),
          });
          const vqrBody = (await vqrRes.json().catch(() => ({}))) as {
            sessionId?: string;
            error?: string;
            message?: string;
          };
          if (vqrRes.ok && vqrBody.sessionId) {
            toast.info(
              'VietQR',
              'Stripe + Mock chưa sẵn — chuyển sang thanh toán QR ngân hàng VN.',
            );
            router.push(
              `/billing/vietqr-pay?session_id=${vqrBody.sessionId}&plan=${plan}`,
            );
            return;
          }
          if (
            vqrBody.error === 'vietqr_disabled' ||
            vqrBody.error === 'vietqr_misconfigured'
          ) {
            toast.error(
              'Thanh toán chưa sẵn sàng',
              'Stripe, Mock, và VietQR đều chưa cấu hình. Liên hệ support@promptoptimizer.app.',
            );
            return;
          }
          throw new Error(vqrBody.message ?? `Lỗi ${vqrRes.status}`);
        }

        throw new Error(mockBody.message ?? `Lỗi ${mockRes.status}`);
      }

      throw new Error(body.message ?? `Lỗi ${res.status}`);
    } catch (err) {
      toast.error(
        'Không thể kết nối thanh toán',
        err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium transition disabled:opacity-60 ${
        feature
          ? 'bg-primary text-primary-foreground hover:bg-primary/90'
          : 'border border-border bg-card hover:bg-secondary'
      } ${className ?? ''}`}
    >
      {loading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <Icon className="mr-2 h-4 w-4" />
      )}
      {label}
    </button>
  );
}