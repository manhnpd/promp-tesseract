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
    icon === 'sparkles' ? Sparkles : icon === 'crown' ? Crown : Building;

  // Free = just go home
  if (plan === 'free') {
    return (
      <Link
        href={href ?? '/'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium ${
          feature
            ? 'border border-border bg-card hover:bg-secondary'
            : 'border border-border bg-card hover:bg-secondary'
        } ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
      </Link>
    );
  }

  // Team = sales contact
  if (plan === 'team') {
    return (
      <Link
        href={href ?? 'mailto:sales@promptoptimizer.app?subject=Team%20plan%20inquiry'}
        className={`inline-flex h-11 w-full items-center justify-center rounded-lg font-medium ${
          feature
            ? 'border border-border bg-card hover:bg-secondary'
            : 'border border-border bg-card hover:bg-secondary'
        } ${className ?? ''}`}
      >
        <Icon className="mr-2 h-4 w-4" />
        {label}
      </Link>
    );
  }

  // Pro/Team (paid self-serve) — try Stripe first, fall back to mock upgrade
  // when STRIPE_SECRET_KEY is not configured (dev mode).
  async function handleClick() {
    setLoading(true);
    try {
      const stripeRes = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const stripeBody = (await stripeRes.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        mock?: boolean;
        message?: string;
      };

      if (stripeRes.ok && stripeBody.url) {
        window.location.href = stripeBody.url;
        return;
      }

      // Stripe unavailable (not configured / 401 / 500 / 501) → use mock
      const stripeUnavailable =
        stripeRes.status === 401 ||
        stripeRes.status === 500 ||
        stripeRes.status === 501 ||
        stripeBody.error === 'stripe_not_configured' ||
        stripeBody.error === 'unauthorized' ||
        stripeBody.mock === true;
      if (stripeUnavailable) {
        if (stripeRes.status === 401 || stripeBody.error === 'unauthorized') {
          toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi nâng cấp');
          router.push(`/login?next=/pricing`);
          return;
        }
        const upRes = await fetch('/api/billing/upgrade', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan }),
        });
        const upBody = (await upRes.json().catch(() => ({}))) as {
          success?: boolean;
          plan?: string;
          message?: string;
        };
        if (!upRes.ok) {
          throw new Error(upBody.message ?? `Lỗi ${upRes.status}`);
        }
        toast.success(
          `Đã chuyển sang gói ${(upBody.plan ?? plan).toUpperCase()}`,
          upBody.message ?? 'Quota đã được cập nhật.',
        );
        router.refresh();
        return;
      }

      throw new Error(stripeBody.message ?? `Lỗi ${stripeRes.status}`);
    } catch (err) {
      toast.error(
        'Không thể nâng cấp',
        err instanceof Error ? err.message : 'Liên hệ support@promptoptimizer.app',
      );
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
