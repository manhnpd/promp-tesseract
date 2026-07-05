'use client';

import { useState } from 'react';
import { Crown, Sparkles, Building, CreditCard, Loader2, ExternalLink } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import Link from 'next/link';

interface Props {
  plan: 'free' | 'pro' | 'team';
  email: string;
  /** Stripe configured? If false, show helpful instructions */
  hasStripe: boolean;
}

const PLAN_META = {
  free: { name: 'Free', icon: Sparkles, price: '$0', limit: '15 lượt/ngày' },
  pro: { name: 'Pro', icon: Crown, price: '$9', limit: '300 lượt/ngày' },
  team: { name: 'Team', icon: Building, price: '$29', limit: '2.000 lượt/ngày' },
};

export function PlanCard({ plan, hasStripe }: Props) {
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const meta = PLAN_META[plan];
  const Icon = meta.icon;

  async function manage() {
    setLoading(true);
    try {
      const r = await fetch('/api/billing/portal', { method: 'POST' });
      const body = await r.json();
      if (!r.ok) {
        if (r.status === 401) {
          toast.warning('Vui lòng đăng nhập');
          return;
        }
        throw new Error(body.message ?? `Lỗi ${r.status}`);
      }
      window.location.href = body.url;
    } catch (err) {
      toast.error(
        'Không mở được cổng thanh toán',
        err instanceof Error ? err.message : 'Liên hệ support',
      );
      setLoading(false);
    }
  }

  return (
    <Card className="p-6">
      <div className="flex items-center gap-3">
        <div
          className={`grid h-10 w-10 place-items-center rounded-lg ${
            plan === 'free'
              ? 'bg-secondary text-muted-foreground'
              : 'bg-primary/10 text-primary'
          }`}
        >
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="text-lg font-bold">{meta.name}</div>
          <div className="text-xs text-muted-foreground">
            {meta.price}/{plan === 'free' ? 'mãi mãi' : 'tháng'} · {meta.limit}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-secondary/30 p-3 text-sm">
        {plan === 'free' ? (
          <p>
            Bạn đang dùng gói <strong>Free</strong>. Nâng cấp{' '}
            <strong>Pro</strong> để tăng giới hạn lên 300 lượt/ngày + dùng mọi LLM.
          </p>
        ) : (
          <p>
            Cảm ơn bạn đang dùng gói <strong>{meta.name}</strong>! Quản lý
            subscription, thay đổi thẻ thanh toán, hoặc huỷ trên Stripe portal.
          </p>
        )}
      </div>

      {!hasStripe ? (
        <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          <strong>⚙ Dev mode:</strong> Stripe chưa được cấu hình. Set{' '}
          <code>STRIPE_SECRET_KEY</code>, <code>STRIPE_PRICE_PRO</code>,{' '}
          <code>STRIPE_PRICE_TEAM</code> trong <code>.env.local</code> để enable thanh toán thật.
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap gap-2">
        {plan === 'free' ? (
          <Link
            href="/pricing"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Crown className="mr-2 h-4 w-4" />
            Nâng cấp Pro
          </Link>
        ) : (
          <Button onClick={manage} disabled={loading || !hasStripe}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CreditCard className="h-4 w-4" />
            )}
            Quản lý subscription
            <ExternalLink className="ml-1 h-3 w-3" />
          </Button>
        )}
        <Link
          href="/pricing"
          className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 text-sm hover:bg-secondary"
        >
          Xem các gói
        </Link>
      </div>
    </Card>
  );
}
