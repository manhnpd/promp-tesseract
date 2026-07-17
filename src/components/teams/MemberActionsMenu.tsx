'use client';

import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { ChevronDown, Trash2, UserCog } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import type { TeamRole } from '@/lib/teams/acl';

type Role = TeamRole; // 'owner' | 'admin' | 'member' | 'viewer'

interface Props {
  teamId: number;
  userId: number;
  userName: string | null;
  currentRole: Role;
  /** Whether current viewer can manage roles (owner/admin). */
  canManage: boolean;
  /** Whether the target is the current viewer (for "Leave team" instead of "Remove"). */
  isSelf: boolean;
  /** Whether current viewer is the team owner (controls leave/delete actions). */
  isOwner: boolean;
}

const ROLE_LABELS: Record<Role, string> = {
  owner: 'Owner',
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
};

/**
 * MemberActionsMenu — owner/admin can change role or remove member.
 * Any member (including self) can leave the team.
 */
export function MemberActionsMenu({
  teamId,
  userId,
  userName,
  currentRole,
  canManage,
  isSelf,
  isOwner,
}: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function changeRole(newRole: Role) {
    setBusy(true);
    try {
      const res = await fetch(`/api/teams/${teamId}/members/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success(`Đã đổi ${userName ?? 'thành viên'} thành ${ROLE_LABELS[newRole]}`);
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error('Đổi role thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const confirmText = isSelf
      ? 'Rời khỏi team?'
      : `Xoá ${userName ?? 'thành viên này'} khỏi team?`;
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/teams/${teamId}/members/${userId}`, {
        method: 'DELETE',
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success(isSelf ? 'Đã rời team' : 'Đã xoá thành viên');
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(isSelf ? 'Rời team thất bại' : 'Xoá thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setBusy(false);
    }
  }

  // Members can only leave (themselves). Owner cannot leave without
  // transferring first. Non-owners/non-admins just see role badge.
  const canLeave = isSelf && (currentRole !== 'owner' || !isOwner);
  if (!canManage && !canLeave) {
    return (
      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
        {ROLE_LABELS[currentRole]}
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={busy}
        className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide hover:bg-secondary/70 disabled:opacity-60"
      >
        {ROLE_LABELS[currentRole]}
        <ChevronDown className="h-3 w-3" />
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div
            role="menu"
            className="absolute right-0 z-40 mt-2 w-44 rounded-lg border border-border bg-card p-1 shadow-lg animate-scale-in"
          >
            {canManage && currentRole !== 'owner' ? (
              <>
                <MenuItem
                  icon={UserCog}
                  label="Đổi thành Admin"
                  disabled={busy || currentRole === 'admin'}
                  onClick={() => changeRole('admin')}
                />
                <MenuItem
                  icon={UserCog}
                  label="Đổi thành Member"
                  disabled={busy || currentRole === 'member'}
                  onClick={() => changeRole('member')}
                />
                <MenuItem
                  icon={UserCog}
                  label="Đổi thành Viewer"
                  disabled={busy || currentRole === 'viewer'}
                  onClick={() => changeRole('viewer')}
                />
                <div className="my-1 h-px bg-border" />
              </>
            ) : null}
            {canLeave ? (
              <MenuItem
                icon={Trash2}
                label={isSelf ? 'Rời team' : 'Xoá khỏi team'}
                danger
                disabled={busy}
                onClick={remove}
              />
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  danger,
  disabled,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors',
        'hover:bg-secondary focus-visible:outline-none focus-visible:bg-secondary disabled:opacity-50',
        danger && 'text-destructive hover:bg-destructive/10',
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="flex-1">{label}</span>
    </button>
  );
}