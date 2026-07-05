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

  // Pro/Team (paid self-serve) — Pro and Team both create checkout sessions
  async function handleClick() {
    setLoading(true);
    try {
      const r = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const body = await r.json();
      if (!r.ok) {
        if (r.status === 401) {
          toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi nâng cấp');
          router.push(`/login?next=/pricing`);
          return;
        }
        throw new Error(body.message ?? `Lỗi ${r.status}`);
      }
      if (body.url) {
        window.location.href = body.url;
      } else {
        throw new Error('Stripe không trả về URL');
      }
    } catch (err) {
      toast.error(
        'Không thể tạo checkout',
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
