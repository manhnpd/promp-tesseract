'use client';

import { useEffect, useRef } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { CheckCircle2, PartyPopper } from 'lucide-react';
import { Button } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';

/** Shown on /settings?upgraded=1 after returning from Stripe Checkout. */
export function StripeWelcome() {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  // Guard against the same `useToast()` instability loop that affected
  // StripeCheckout/PayOSCheckout — without a ref, the toast push re-renders
  // the provider and re-fires this effect.
  const hasShownRef = useRef(false);

  useEffect(() => {
    if (hasShownRef.current) return;
    hasShownRef.current = true;
    toast.success('🎉 Cảm ơn bạn đã nâng cấp!', 'Gói Pro của bạn đã được kích hoạt.');
    // Refresh server data so plan reflects new status
    router.refresh();
  }, [router, toast]);

  function dismiss() {
    router.push('/settings');
  }

  return (
    <div className="mt-6 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6 text-center">
      <PartyPopper className="mx-auto h-10 w-10 text-emerald-600 dark:text-emerald-400" />
      <h2 className="mt-3 text-2xl font-bold text-emerald-700 dark:text-emerald-300">
        Chào mừng bạn lên Pro!
      </h2>
      <p className="mt-2 text-sm text-emerald-700/80 dark:text-emerald-300/80">
        Thanh toán đã thành công. Bạn có 300 lượt enhance/ngày + truy cập mọi LLM.
        <br />
        Cám ơn bạn đã ủng hộ PrompTesseract! ❤️
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button onClick={dismiss}>
          <CheckCircle2 className="h-4 w-4" />
          Tiếp tục
        </Button>
        <a
          href="/dashboard"
          className="inline-flex h-10 items-center rounded-lg border border-border bg-card px-4 hover:bg-secondary"
        >
          Đi tới Dashboard
        </a>
      </div>
    </div>
  );
}
