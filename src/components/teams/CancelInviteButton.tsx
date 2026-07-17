'use client';

import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

interface Props {
  teamId: number;
  inviteId: string;
  email: string;
}

export function CancelInviteButton({ teamId, inviteId, email }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function cancel() {
    if (!window.confirm(`Huỷ lời mời đến ${email}?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/teams/${teamId}/invites/${inviteId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success('Đã huỷ lời mời');
      router.refresh();
    } catch (err) {
      toast.error('Huỷ lời mời thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={cancel}
      disabled={busy}
      aria-label={`Huỷ lời mời đến ${email}`}
      className="rounded p-1 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
    >
      <X className="h-3.5 w-3.5" />
    </button>
  );
}