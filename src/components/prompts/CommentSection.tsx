'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import {
  MessageCircle,
  Pencil,
  Trash2,
  X,
  CornerDownRight,
  Send,
  Loader2,
} from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { RelativeTime } from '@/components/ui/RelativeTime';
import { cn } from '@/lib/utils';

interface CommentRow {
  id: number;
  user_id: number;
  body: string;
  parent_id: number | null;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  author_name: string | null;
  author_email: string;
}

interface CurrentUser {
  id: number;
  email: string;
  name: string | null;
}

interface Props {
  promptId: number;
}

export function CommentSection({ promptId }: Props) {
  const { t } = useT();
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [comments, setComments] = useState<CommentRow[] | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [replyTo, setReplyTo] = useState<number | null>(null);

  async function load() {
    try {
      const res = await fetch(`/api/prompts/${promptId}/comments`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { comments: CommentRow[] };
      setComments(data.comments);
    } catch {
      /* network blip */
    }
  }

  useEffect(() => {
    void load();
    // Fetch current user (best-effort, anonymous OK)
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user as CurrentUser);
      })
      .catch(() => {/* anonymous */});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promptId]);

  if (comments === null) {
    return (
      <div className="space-y-2">
        <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
        <div className="h-16 animate-pulse rounded-lg bg-secondary/40" />
      </div>
    );
  }

  const topLevel = comments.filter((c) => c.parent_id === null);
  const repliesByParent = new Map<number, CommentRow[]>();
  for (const c of comments) {
    if (c.parent_id) {
      const arr = repliesByParent.get(c.parent_id) ?? [];
      arr.push(c);
      repliesByParent.set(c.parent_id, arr);
    }
  }

  return (
    <section className="space-y-3">
      <header className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
          <MessageCircle className="h-4 w-4" />
          Bình luận ({comments.filter((c) => !c.deleted_at).length})
        </h3>
        {user ? (
          <button
            type="button"
            onClick={() => {
              setShowForm((v) => !v);
              setReplyTo(null);
            }}
            className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-secondary"
          >
            {showForm ? 'Đóng' : '+ Bình luận'}
          </button>
        ) : null}
      </header>

      {showForm && user ? (
        <CommentEditor
          promptId={promptId}
          onSaved={() => {
            setShowForm(false);
            void load();
          }}
        />
      ) : null}

      {topLevel.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-card/30 p-4 text-center text-sm text-muted-foreground">
          Chưa có bình luận nào.
        </p>
      ) : (
        <ul className="space-y-3">
          {topLevel.map((c) => (
            <li key={c.id}>
              <CommentItem
                comment={c}
                promptId={promptId}
                replies={repliesByParent.get(c.id) ?? []}
                onChanged={load}
                replyTo={replyTo}
                setReplyTo={setReplyTo}
                currentUserId={user?.id ?? null}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function CommentItem({
  comment,
  promptId,
  replies,
  onChanged,
  replyTo,
  setReplyTo,
  currentUserId,
}: {
  comment: CommentRow;
  promptId: number;
  replies: CommentRow[];
  onChanged: () => Promise<void>;
  replyTo: number | null;
  setReplyTo: (_n: number | null) => void;
  currentUserId: number | null;
}) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const isAuthor = currentUserId === comment.user_id;
  const isDeleted = !!comment.deleted_at;
  const wasEdited = comment.updated_at && comment.updated_at !== comment.created_at;

  async function del() {
    if (!confirm('Xoá bình luận này?')) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/prompts/${promptId}/comments/${comment.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message ?? body.error ?? `Lỗi ${res.status}`);
      }
      toast.success('Đã xoá bình luận');
      await onChanged();
    } catch (err) {
      toast.error('Xoá thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="rounded-lg border border-border/60 bg-card/40 p-3">
      {editing ? (
        <CommentEditor
          promptId={promptId}
          commentId={comment.id}
          initialBody={comment.body}
          onSaved={() => {
            setEditing(false);
            void onChanged();
          }}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-foreground">
              {comment.author_name ?? comment.author_email}
            </span>
            <span className="text-xs text-muted-foreground">
              <RelativeTime from={comment.created_at} />
              {wasEdited ? <span className="ml-1 italic">(đã sửa)</span> : null}
            </span>
          </div>
          <p
            className={cn(
              'text-sm whitespace-pre-wrap',
              isDeleted && 'italic text-muted-foreground',
            )}
          >
            {isDeleted ? '[deleted]' : comment.body}
          </p>
          <div className="flex items-center gap-2 pt-1">
            {currentUserId ? (
              <button
                type="button"
                onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <CornerDownRight className="h-3 w-3" />
                Trả lời
              </button>
            ) : null}
            {isAuthor && !isDeleted ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <Pencil className="h-3 w-3" />
                  Sửa
                </button>
                <button
                  type="button"
                  onClick={del}
                  disabled={deleting}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                >
                  {deleting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                  Xoá
                </button>
              </>
            ) : null}
          </div>
        </div>
      )}

      {replyTo === comment.id ? (
        <div className="mt-3">
          <CommentEditor
            promptId={promptId}
            parentId={comment.id}
            onSaved={() => {
              setReplyTo(null);
              void onChanged();
            }}
            onCancel={() => setReplyTo(null)}
          />
        </div>
      ) : null}

      {replies.length > 0 ? (
        <ul className="mt-3 space-y-2 border-l-2 border-border/40 pl-3">
          {replies.map((r) => (
            <li key={r.id}>
              <CommentItem
                comment={r}
                promptId={promptId}
                replies={[]}
                onChanged={onChanged}
                replyTo={null}
                setReplyTo={setReplyTo}
                currentUserId={currentUserId}
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function CommentEditor({
  promptId,
  commentId,
  parentId,
  initialBody,
  onSaved,
  onCancel,
}: {
  promptId: number;
  commentId?: number;
  parentId?: number;
  initialBody?: string;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const toast = useToast();
  const [body, setBody] = useState(initialBody ?? '');
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = body.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const url = commentId
        ? `/api/prompts/${promptId}/comments/${commentId}`
        : `/api/prompts/${promptId}/comments`;
      const method = commentId ? 'PATCH' : 'POST';
      const payload: Record<string, unknown> = { body: trimmed };
      if (parentId) payload.parentId = parentId;
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        throw new Error(data.message ?? data.error ?? `Lỗi ${res.status}`);
      }
      toast.success(commentId ? 'Đã cập nhật bình luận' : 'Đã đăng bình luận');
      setBody('');
      onSaved();
    } catch (err) {
      toast.error('Lưu thất bại', err instanceof Error ? err.message : 'Lỗi');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Viết bình luận…"
        rows={3}
        maxLength={2000}
        className="w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
          >
            <X className="h-3 w-3" />
            Huỷ
          </button>
        ) : null}
        <button
          type="button"
          onClick={save}
          disabled={saving || !body.trim()}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:opacity-50"
        >
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
          {commentId ? 'Lưu' : 'Gửi'}
        </button>
      </div>
    </div>
  );
}