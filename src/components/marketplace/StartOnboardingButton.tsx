'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { Loader2, ExternalLink } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface Props {
  className?: string;
  label?: string;
}

export function StartOnboardingButton({ className, label = 'Bắt đầu onboarding Stripe' }: Props) {
  const { t } = useT();
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  async function start() {
    setLoading(true);
    try {
      const res = await fetch('/api/marketplace/onboard', { method: 'POST' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          toast.warning('Vui lòng đăng nhập');
          return;
        }
        if (res.status === 503) {
          toast.error('Stripe chưa cấu hình', 'Liên hệ admin để bật marketplace.');
          return;
        }
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      window.location.href = body.url;
    } catch (err) {
      toast.error('Không thể bắt đầu onboarding', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={start}
      disabled={loading}
      className={`inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 ${className ?? ''}`}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
      {label}
    </button>
  );
}