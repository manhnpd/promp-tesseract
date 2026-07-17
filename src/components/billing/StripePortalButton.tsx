'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { CreditCard, ExternalLink, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface Props {
  customerId: string;
}

/**
 * Opens Stripe's hosted customer portal where the user can:
 * - Update payment method
 * - View invoice history
 * - Cancel subscription
 * - Download receipts
 *
 * Uses Stripe's billing portal session API. Returns a `url` we redirect to.
 */
export function StripePortalButton({ customerId }: Props) {
  const { t } = useT();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function open() {
    setLoading(true);
    try {
      const res = await fetch('/api/stripe/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customerId }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      window.location.href = data.url;
    } catch (err) {
      toast.error('Không mở được billing portal', err instanceof Error ? err.message : 'Lỗi');
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={open}
      disabled={loading}
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/5 py-3 text-sm font-medium text-primary hover:bg-primary/10 disabled:opacity-50"
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
      Quản lý thanh toán & lịch sử
      <ExternalLink className="h-3 w-3" />
    </button>
  );
}
