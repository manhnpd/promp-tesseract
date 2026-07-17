'use client';

import { MessageSquare, UserPlus, Share2, Share } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { RelativeTime } from '@/components/ui/RelativeTime';
import type { TeamEvent } from '@/lib/teams/activity';

interface Props {
  events: TeamEvent[];
}

const ACTION_LABEL = (e: TeamEvent): string => {
  switch (e.kind) {
    case 'comment_added':
      return `đã bình luận: "${truncate(e.data.comment_body ?? '', 60)}"`;
    case 'member_joined':
      return `đã tham gia team với vai trò ${e.data.new_role ?? 'member'}`;
    case 'prompt_shared':
      return `đã chia sẻ prompt "${truncate(e.data.prompt_title ?? `#${e.data.prompt_id}`, 50)}" với quyền ${(e.data as { permission?: string }).permission ?? 'read'}`;
    case 'prompt_unshared':
      return `đã gỡ chia sẻ prompt "${truncate(e.data.prompt_title ?? `#${e.data.prompt_id}`, 50)}"`;
    default:
      return 'đã thực hiện hành động';
  }
};

const ICON_FOR_KIND = (e: TeamEvent) => {
  switch (e.kind) {
    case 'comment_added':
      return MessageSquare;
    case 'member_joined':
      return UserPlus;
    case 'prompt_shared':
      return Share2;
    case 'prompt_unshared':
      return Share;
    default:
      return MessageSquare;
  }
};

const COLOR_FOR_KIND = (e: TeamEvent) => {
  switch (e.kind) {
    case 'comment_added':
      return 'text-sky-500 bg-sky-500/10';
    case 'member_joined':
      return 'text-emerald-500 bg-emerald-500/10';
    case 'prompt_shared':
      return 'text-primary bg-primary/10';
    case 'prompt_unshared':
      return 'text-amber-500 bg-amber-500/10';
    default:
      return 'text-muted-foreground bg-secondary';
  }
};

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n).trimEnd() + '…' : s;
}

export function ActivityFeed({ events }: Props) {
  const { t } = useT();
  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/30 p-8 text-center text-sm text-muted-foreground">
        Chưa có hoạt động nào trong team này.
      </div>
    );
  }

  return (
    <ol className="space-y-3">
      {events.map((e) => {
        const Icon = ICON_FOR_KIND(e);
        return (
          <li key={e.id} className="flex items-start gap-3 rounded-lg border border-border/60 bg-card/40 p-3">
            <span
              className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${COLOR_FOR_KIND(e)}`}
            >
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-foreground">
                  {e.actor_name ?? e.actor_email}
                </span>
                <span className="text-muted-foreground">{ACTION_LABEL(e)}</span>
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                <RelativeTime from={new Date(e.at_ms).toISOString()} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}