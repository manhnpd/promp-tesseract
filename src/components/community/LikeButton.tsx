'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { Heart } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useToast } from '@/components/ui/Toast';

interface Props {
  promptId: number;
  initialCount: number;
  initialLiked?: boolean;
  size?: 'sm' | 'md';
}

export function LikeButton({ promptId, initialCount, initialLiked = false, size: _size = 'sm' }: Props) {
  const { t } = useT();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    setBusy(true);
    // Optimistic update
    setLiked(!liked);
    setCount(liked ? count - 1 : count + 1);
    try {
      const res = await fetch('/api/likes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ promptId }),
      });
      const body = await res.json();
      if (!res.ok) {
        // Revert
        setLiked(liked);
        setCount(count);
        toast.error('Lỗi', body.message ?? 'Không thể like');
        return;
      }
      setLiked(body.liked);
      setCount(body.count);
    } catch {
      setLiked(liked);
      setCount(count);
      toast.error('Lỗi mạng');
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-1 text-xs transition',
        liked && 'border-rose-500/40 bg-rose-500/10 text-rose-500',
        !liked && 'hover:bg-secondary',
      )}
      title={liked ? 'Bỏ thích' : 'Thích'}
    >
      <Heart className={cn('h-3 w-3', liked && 'fill-current')} />
      <span>{count}</span>
    </button>
  );
}
