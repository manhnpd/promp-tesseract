'use client';

import { useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Mail, Loader2, Copy, Check } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

interface Props {
  teamId: number;
}

export function InviteDialog({ teamId }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'member' | 'viewer'>('member');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState<{
    email: string;
    role: string;
    acceptUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  function reset() {
    setOpen(false);
    setSent(null);
    setCopied(false);
    setEmail('');
    router.refresh();
  }

  async function submit() {
    if (!email.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/teams/${teamId}/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const body = (await res.json().catch(() => ({})) as {
        id?: string;
        email?: string;
        role?: string;
        token?: string;
        error?: string;
        message?: string;
      });
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }
      const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? '';
      const acceptUrl = body.token ? `${appUrl}/invite/${body.token}` : '';
      setSent({
        email: body.email ?? email.trim(),
        role: body.role ?? role,
        acceptUrl,
      });
      setEmail('');
      setLoading(false);
    } catch (err) {
      toast.error('Mời thất bại', err instanceof Error ? err.message : 'Lỗi');
      setLoading(false);
    }
  }

  async function copyAcceptUrl() {
    if (!sent?.acceptUrl) return;
    try {
      await navigator.clipboard.writeText(sent.acceptUrl);
      setCopied(true);
      toast.success('Đã copy link', 'Gửi link này cho người được mời');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Không thể copy', 'Hãy copy thủ công từ ô bên dưới.');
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
        onClose={reset}
        title={sent ? 'Đã tạo lời mời' : 'Mời thành viên vào team'}
        description={
          sent
            ? 'Gửi link bên dưới cho người được mời qua email, Zalo, hoặc bất kỳ kênh nào.'
            : 'Gửi link mời qua email. Link có hiệu lực 7 ngày.'
        }
        size="md"
        footer={
          sent ? (
            <button
              type="button"
              onClick={reset}
              className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              Xong
            </button>
          ) : (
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
                Tạo lời mời
              </button>
            </>
          )
        }
      >
        {sent ? (
          <div className="space-y-4">
            {/* Success state: show shareable link */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
              <div className="font-medium text-emerald-700 dark:text-emerald-300">
                Đã tạo lời mời cho {sent.email}
              </div>
              <div className="mt-0.5 text-xs text-emerald-700/80 dark:text-emerald-300/80">
                Vai trò: <strong className="capitalize">{sent.role}</strong>
                {sent.acceptUrl ? ' · Link có hiệu lực 7 ngày' : ''}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Link mời (copy để gửi)</label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={sent.acceptUrl}
                  className="h-9 flex-1 rounded-md border border-border bg-muted/30 px-2 font-mono text-xs text-muted-foreground focus:outline-none"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <button
                  type="button"
                  onClick={copyAcceptUrl}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Đã copy' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Hoặc{' '}
                <a
                  href={`mailto:?subject=${encodeURIComponent('Lời mời vào team')}&body=${encodeURIComponent(`Mời bạn vào team: ${sent.acceptUrl}`)}`}
                  className="font-medium text-primary hover:underline"
                >
                  mở app email mặc định
                </a>
                {' '}với link được điền sẵn.
              </p>
            </div>
          </div>
        ) : (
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
        )}
      </Modal>
    </>
  );
}