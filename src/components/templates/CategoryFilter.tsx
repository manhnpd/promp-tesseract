'use client';

import { TEMPLATE_CATEGORIES, type TemplateCategory } from '@/data/templates';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

interface Props {
  active: TemplateCategory | 'all';
  onChange: (_cat: TemplateCategory | 'all') => void;
  /** Show counts next to each category */
  counts?: Partial<Record<TemplateCategory | 'all', number>>;
}

export function CategoryFilter({ active, onChange, counts }: Props) {
  const { t } = useT();
  const items: Array<{ id: TemplateCategory | 'all'; name: string; icon: string }> = [
    { id: 'all', name: 'Tất cả', icon: '✨' },
    ...TEMPLATE_CATEGORIES,
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {items.map((it) => {
        const isActive = active === it.id;
        const count = counts?.[it.id];
        return (
          <button
            key={it.id}
            type="button"
            onClick={() => onChange(it.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isActive
                ? 'border-primary/50 bg-primary/15 text-primary'
                : 'border-border bg-secondary/40 text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <span>{it.icon}</span>
            <span className="font-medium">{it.name}</span>
            {typeof count === 'number' ? (
              <span className="rounded-full bg-foreground/10 px-1.5 py-0.5 text-[10px] tabular-nums">
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}