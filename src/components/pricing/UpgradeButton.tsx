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

  // Pro: payment-required flow. Redirect to Stripe Checkout.
  // No mock fallback — payment is mandatory for plan upgrade.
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
        // Redirect to Stripe Checkout hosted page. User pays → webhook
        // updates DB plan → user lands on /billing/success.
        window.location.href = body.url;
        return;
      }

      if (res.status === 401) {
        toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi nâng cấp');
        router.push(`/login?next=/pricing`);
        return;
      }

      // Stripe unavailable (no STRIPE_SECRET_KEY, no STRIPE_PRICE_PRO,
      // stripe API error, etc.). Surface a clear error so user knows
      // payment isn't bypassed.
      toast.error(
        'Thanh toán chưa sẵn sàng',
        body.message ?? 'Hệ thống thanh toán chưa được cấu hình. Liên hệ support@promptoptimizer.app.',
      );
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