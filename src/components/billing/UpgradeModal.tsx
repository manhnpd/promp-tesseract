'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Crown, Sparkles, Building, Loader2, Check } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

type Plan = 'free' | 'pro' | 'team';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Reason for opening (different copy) */
  reason?: 'quota' | 'rate_limit';
  /** Optional reset time (for quota case) */
  resetAt?: string;
}

const PLAN_CARDS: Array<{
  plan: Exclude<Plan, 'free'>;
  icon: typeof Sparkles;
  name: string;
  price: string;
  highlight?: boolean;
  benefits: string[];
}> = [
  {
    plan: 'pro',
    icon: Sparkles,
    name: 'Pro',
    price: '$9/tháng',
    highlight: true,
    benefits: [
      '1M token / tháng (~333× free)',
      'Claude Haiku 4.5 + GPT-4o mini + Gemini 2.5 Flash',
      'Magic Refine + Test prompt',
      'Lưu không giới hạn',
    ],
  },
  {
    plan: 'team',
    icon: Building,
    name: 'Team',
    price: '$29/user/tháng',
    benefits: [
      'Token không giới hạn',
      'Mọi tính năng Pro',
      'Shared library (sắp ra)',
      'SLA ưu tiên',
    ],
  },
];

/**
 * Modal triggered when user hits token_quota_exceeded or anonymous rate limit.
 * Shows plan options inline + 1-click checkout (Stripe → mock → VietQR fallback
 * chain handled in UpgradeButton — we re-use the same fetch sequence here).
 */
export function UpgradeModal({ open, onClose, reason = 'quota', resetAt }: Props) {
  const [loading, setLoading] = useState<Plan | null>(null);
  const router = useRouter();
  const toast = useToast();

  async function checkout(plan: Exclude<Plan, 'free'>) {
    setLoading(plan);
    try {
      // 1. Stripe
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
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

      // 2. Stripe unavailable → mock gateway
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
          error?: string;
        };
        if (mockRes.ok && mockBody.sessionId) {
          router.push(`/billing/mock-pay?session_id=${mockBody.sessionId}&plan=${plan}`);
          return;
        }
        // 3. Mock disabled → VietQR
        if (mockBody.error === 'mock_payment_disabled' || mockRes.status === 403) {
          const vqrRes = await fetch('/api/billing/vietqr-checkout', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plan }),
          });
          const vqrBody = (await vqrRes.json().catch(() => ({}))) as {
            sessionId?: string;
            error?: string;
          };
          if (vqrRes.ok && vqrBody.sessionId) {
            router.push(`/billing/vietqr-pay?session_id=${vqrBody.sessionId}&plan=${plan}`);
            return;
          }
        }
        toast.error(
          'Thanh toán chưa sẵn sàng',
          'Stripe, Mock, và VietQR đều chưa cấu hình. Liên hệ support@promptoptimizer.app.',
        );
        return;
      }
      toast.error('Không thể kết nối thanh toán', 'Vui lòng thử lại sau.');
    } catch (err) {
      toast.error(
        'Lỗi kết nối',
        err instanceof Error ? err.message : 'Vui lòng thử lại sau.',
      );
    } finally {
      setLoading(null);
    }
  }

  const title =
    reason === 'rate_limit'
      ? 'Bạn đã dùng hết lượt miễn phí hôm nay'
      : 'Đã hết quota tháng này';
  const description =
    reason === 'rate_limit'
      ? 'Đăng ký tài khoản để có quota theo tháng và truy cập nhiều model hơn.'
      : resetAt
        ? `Quota sẽ reset vào ${new Date(resetAt).toLocaleDateString('vi-VN')}. Nâng cấp Pro để tiếp tục ngay.`
        : 'Nâng cấp Pro để có nhiều token hơn và truy cập các model mạnh hơn.';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="lg"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onClose}>
            Để sau
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              router.push('/pricing');
              onClose();
            }}
          >
            Xem tất cả gói
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {PLAN_CARDS.map(({ plan, icon: Icon, name, price, highlight, benefits }) => (
          <button
            key={plan}
            type="button"
            onClick={() => checkout(plan)}
            disabled={loading !== null}
            className={cn(
              'group relative flex flex-col gap-3 rounded-xl border p-4 text-left transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              highlight
                ? 'border-primary/50 bg-primary/5 hover:border-primary hover:bg-primary/10'
                : 'border-border bg-secondary/30 hover:border-primary/30 hover:bg-secondary/60',
              loading !== null && loading !== plan && 'opacity-40',
            )}
          >
            {highlight ? (
              <span className="absolute -top-2 right-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary-foreground">
                Phổ biến
              </span>
            ) : null}
            <div className="flex items-center gap-2">
              <Icon
                className={cn(
                  'h-5 w-5',
                  highlight ? 'text-primary' : 'text-muted-foreground',
                )}
              />
              <span className="text-base font-semibold">{name}</span>
            </div>
            <div className="text-2xl font-bold tabular-nums">{price}</div>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {benefits.map((b) => (
                <li key={b} className="flex items-start gap-1.5">
                  <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            {loading === plan ? (
              <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/70 backdrop-blur-sm">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            ) : null}
          </button>
        ))}
      </div>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Thanh toán một lần — không auto-renew. Hủy bất cứ lúc nào.
      </p>
    </Modal>
  );
}