'use client';

import { Crown, Sparkles, Building } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Card } from '@/components/enhance/Select';
import Link from 'next/link';

interface Props {
  plan: 'free' | 'pro' | 'team';
}

const PLAN_META = {
  free: { name: 'Free', icon: Sparkles, price: '$0', limit: '15 lượt/ngày' },
  pro: { name: 'Pro', icon: Crown, price: '$9', limit: '300 lượt/ngày' },
  team: { name: 'Team', icon: Building, price: '$29', limit: '2.000 lượt/ngày' },
};

export function PlanCard({ plan }: Props) {
  const { t } = useT();
  const meta = PLAN_META[plan];
  const Icon = meta.icon;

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
            Cảm ơn bạn đang dùng gói <strong>{meta.name}</strong>. Subscription
            hiện quản lý qua <strong>VietQR</strong> — liên hệ{' '}
            <a
              href="mailto:support@promp-tesseract.app"
              className="text-primary hover:underline"
            >
              support@promp-tesseract.app
            </a>{' '}
            để thay đổi hoặc huỷ.
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {plan === 'free' ? (
          <Link
            href="/pricing"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:w-auto"
          >
            <Crown className="mr-2 h-4 w-4" />
            Nâng cấp Pro
          </Link>
        ) : (
          <Link
            href="mailto:support@promp-tesseract.app"
            className="inline-flex h-10 w-full items-center justify-center rounded-lg border border-border bg-card px-4 text-sm hover:bg-secondary sm:w-auto"
          >
            Liên hệ hỗ trợ
          </Link>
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
