'use client';

import Link from 'next/link';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import type { Template } from '@/data/templates';
import { addRecentlyUsed } from '@/app/templates/[id]/recently-used';

interface Props {
  template: Template;
}

export function TemplateCard({ template }: Props) {
  const { t } = useT();
  const router = useRouter();

  function use(e?: React.MouseEvent) {
    // Modifier-click opens the destination in a new tab without recording
    // a "recent use" — only the explicit click path does.
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
    addRecentlyUsed(template.id);
    router.push(`/?example=${encodeURIComponent(template.prompt)}&autorun=1`);
  }

  return (
    <Card className="glass glass-tint-soft flex h-full flex-col overflow-hidden p-0">
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold leading-snug">
            <Link href={`/templates/${template.id}`} className="hover:text-primary">
              {template.title}
            </Link>
          </h3>
          {template.framework ? (
            <span className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
              {template.framework}
            </span>
          ) : null}
        </div>
        <p className="text-sm text-muted-foreground">{template.blurb}</p>
        <p className="line-clamp-3 rounded-lg border border-border/60 bg-secondary/30 p-2.5 text-xs text-foreground/80">
          {template.prompt}
        </p>
        {template.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {template.tags.slice(0, 4).map((t) => (
              <Link
                key={t}
                href={`/templates?tag=${encodeURIComponent(t)}`}
                onClick={(e) => e.stopPropagation()}
                className="rounded-full bg-secondary px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-primary/10 hover:text-primary"
              >
                #{t}
              </Link>
            ))}
          </div>
        ) : null}
      </div>
      <div className="flex gap-2 border-t border-border/60 bg-secondary/30 p-3">
        <Button size="sm" onClick={use} className="flex-1">
          <Sparkles className="h-3.5 w-3.5" />
          Dùng template
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
        <Link
          href={`/templates/${template.id}`}
          className="inline-flex h-9 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium hover:bg-secondary"
        >
          Xem trước
        </Link>
      </div>
    </Card>
  );
}