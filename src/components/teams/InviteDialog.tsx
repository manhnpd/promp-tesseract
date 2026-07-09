'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface Props {
  teamId: number;
}

export function InviteDialog({ teamId }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member' | 'viewer'>('member');
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/teams/${teamId}/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      toast.success('Đã gửi lời mời', email);
      setEmail('');
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error('Mời thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90"
      >
        <Mail className="h-3.5 w-3.5" />
        Mời thành viên
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Mời thành viên vào team"
        description="Gửi link mời qua email. Link có hiệu lực 7 ngày."
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
            >
              Huỷ
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={loading || !email.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
              Gửi lời mời
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Email người nhận</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@example.com"
              autoFocus
              className="mt-1 h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </label>
          <div>
            <span className="text-xs font-medium text-muted-foreground">Vai trò</span>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {(['viewer', 'member', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    role === r
                      ? 'border-primary/50 bg-primary/15 text-primary'
                      : 'border-border bg-secondary/40 text-muted-foreground hover:bg-secondary'
                  }`}
                >
                  {r === 'viewer' ? 'Viewer' : r === 'member' ? 'Member' : 'Admin'}
                  <span className="mt-0.5 block text-[10px] opacity-70">
                    {r === 'viewer' ? 'Xem prompt' : r === 'member' ? 'Chỉnh sửa' : 'Quản lý'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}