'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Loader2, ArrowRight } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface Props {
  token: string;
  teamId?: string;
  teamName?: string;
}

export function AcceptInviteForm({ token, teamName }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [loading, setLoading] = useState(false);

  async function accept() {
    setLoading(true);
    try {
      const res = await fetch(`/api/teams/invites/${token}/accept`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      toast.success('Đã tham gia team', teamName ?? '');
      router.push(`/teams/${body.teamId}`);
      router.refresh();
    } catch (err) {
      toast.error('Chấp nhận thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={accept}
      disabled={loading}
      className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <>
          Chấp nhận lời mời <ArrowRight className="h-4 w-4" />
        </>
      )}
    </button>
  );
}