'use client';

import { useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { Save, LogOut, Trash2, Loader2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { Button } from '@/components/enhance/Select';
import { cn } from '@/lib/utils';

interface MemberSummary {
  userId: number;
  email: string;
  name: string | null;
  role: string;
}

interface Props {
  teamId: number;
  currentName: string;
  currentSlug: string;
  ownerId: number;
  members: MemberSummary[];
  canEdit: boolean; // admin or owner
  isOwner: boolean; // current viewer is the owner
  isCurrentUserOwner: boolean; // matches owner_id
}

export function TeamSettingsForm({
  teamId,
  currentName,
  currentSlug,
  ownerId,
  members,
  canEdit,
  isOwner,
  isCurrentUserOwner,
}: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(currentName);
  const [slug, setSlug] = useState(currentSlug);
  const [newOwnerId, setNewOwnerId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (!canEdit) return;
    setSaving(true);
    try {
      const patch: Record<string, unknown> = {};
      if (name.trim() && name.trim() !== currentName) patch.name = name.trim();
      if (slug.trim() && slug.trim() !== currentSlug) patch.slug = slug.trim();
      if (newOwnerId && newOwnerId !== ownerId) patch.newOwnerId = newOwnerId;
      if (Object.keys(patch).length === 0) {
        toast.info('Không có thay đổi');
        setSaving(false);
        return;
      }
      const res = await fetch(`/api/teams/${teamId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success('Đã lưu cài đặt');
      setNewOwnerId(null);
      router.refresh();
    } catch (err) {
      toast.error('Lưu thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setSaving(false);
    }
  }

  async function deleteTeam() {
    if (!isOwner) return;
    const confirmText = `Xoá team "${currentName}"? Hành động này không thể hoàn tác.`;
    if (!window.confirm(confirmText)) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/teams/${teamId}`, { method: 'DELETE' });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success('Đã xoá team');
      router.push('/teams');
      router.refresh();
    } catch (err) {
      toast.error('Xoá thất bại', err instanceof Error ? err.message : 'Lỗi');
      setSaving(false);
    }
  }

  const canLeave = canEdit && !isCurrentUserOwner; // owner can't leave without transfer

  return (
    <div className="space-y-6">
      {/* General settings */}
      <Card title="Thông tin chung" description="Tên và slug hiển thị trên URL và trong team.">
        <Field label="Tên team" disabled={!canEdit}>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!canEdit}
            maxLength={80}
            className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
        </Field>
        <Field label="Slug (URL)" hint="chỉ chữ thường, số, dấu -" disabled={!isOwner}>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
            disabled={!isOwner}
            maxLength={40}
            className="h-10 w-full rounded-md border border-border bg-background px-3 font-mono text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
        </Field>
        {canEdit ? (
          <div className="flex justify-end pt-2">
            <Button onClick={save} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              <span className="ml-1.5">Lưu thay đổi</span>
            </Button>
          </div>
        ) : null}
      </Card>

      {/* Transfer ownership — owner only */}
      {isOwner ? (
        <Card
          title="Chuyển quyền sở hữu"
          description="Chỉ owner mới có thể chuyển. Sau khi chuyển, bạn sẽ thành admin của team."
        >
          <Field label="Chuyển cho">
            <select
              value={newOwnerId ?? ''}
              onChange={(e) => setNewOwnerId(e.target.value ? Number(e.target.value) : null)}
              className="h-10 w-full rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">— Chọn thành viên —</option>
              {members
                .filter((m) => m.userId !== ownerId)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name ?? m.email}
                  </option>
                ))}
            </select>
          </Field>
        </Card>
      ) : null}

      {/* Leave team — any non-owner member */}
      {canLeave ? (
        <Card title="Rời team">
          <p className="text-sm text-muted-foreground">
            Sau khi rời, bạn sẽ mất quyền truy cập vào các prompt đã chia sẻ với team này.
          </p>
          <div className="mt-3">
            <Button
              variant="outline"
              onClick={async () => {
                if (!confirm('Rời khỏi team này?')) return;
                setSaving(true);
                try {
                  const res = await fetch(`/api/teams/${teamId}/members/${members.find((m) => m.email)?.userId ?? 0}`, {
                    method: 'DELETE',
                  });
                  const body = await res.json().catch(() => ({}));
                  if (!res.ok) {
                    throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
                  }
                  toast.success('Đã rời team');
                  router.push('/teams');
                  router.refresh();
                } catch (err) {
                  toast.error('Rời team thất bại', err instanceof Error ? err.message : 'Lỗi');
                  setSaving(false);
                }
              }}
              disabled={saving}
            >
              <LogOut className="h-4 w-4" />
              <span className="ml-1.5">Rời team</span>
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Danger zone — owner only */}
      {isOwner ? (
        <Card title="Vùng nguy hiểm" danger>
          <p className="text-sm text-muted-foreground">
            Xoá team sẽ xoá tất cả thành viên, lời mời và chia sẻ. Không thể hoàn tác.
          </p>
          <div className="mt-3">
            <Button
              onClick={deleteTeam}
              disabled={saving}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              <Trash2 className="h-4 w-4" />
              <span className="ml-1.5">Xoá team vĩnh viễn</span>
            </Button>
          </div>
        </Card>
      ) : null}
    </div>
  );
}

function Card({
  title,
  description,
  danger,
  children,
}: {
  title: string;
  description?: string;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border p-5 backdrop-blur-md sm:p-6',
        danger
          ? 'border-destructive/30 bg-destructive/5'
          : 'border-border bg-card/60',
      )}
    >
      <h2 className={cn('text-base font-semibold', danger && 'text-destructive')}>{title}</h2>
      {description ? (
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      ) : null}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  disabled: _disabled,
  children,
}: {
  label: string;
  hint?: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="mt-1">{children}</div>
      {hint ? <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p> : null}
    </label>
  );
}