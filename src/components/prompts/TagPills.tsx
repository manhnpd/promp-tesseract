import Link from 'next/link';
import type { Tag } from '@/lib/repos/taxonomy';

interface Props {
  tags: Tag[];
  size?: 'sm' | 'md';
  clickable?: boolean;
}

const COLOR_MAP: Record<string, string> = {
  gray: 'bg-secondary text-secondary-foreground',
  red: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
  orange: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  yellow: 'bg-yellow-500/15 text-yellow-700 dark:text-yellow-300',
  lime: 'bg-lime-500/15 text-lime-700 dark:text-lime-300',
  green: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  teal: 'bg-teal-500/15 text-teal-700 dark:text-teal-300',
  cyan: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
  sky: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  blue: 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
  indigo: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  purple: 'bg-purple-500/15 text-purple-700 dark:text-purple-300',
  fuchsia: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
  pink: 'bg-pink-500/15 text-pink-700 dark:text-pink-300',
  rose: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
};

function colorClass(color: string | undefined): string {
  if (!color) return COLOR_MAP.gray;
  return COLOR_MAP[color] ?? COLOR_MAP.gray;
}

export function TagPills({ tags, size = 'sm', clickable = true }: Props) {
  if (!tags || tags.length === 0) return null;

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-xs'
      : 'px-2 py-0.5 text-[11px]';

  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => {
        const classes = `inline-flex items-center rounded-full font-medium ${colorClass(tag.color)} ${sizeClass}`;
        if (clickable) {
          return (
            <Link
              key={tag.id}
              href={`/tag/${encodeURIComponent(tag.slug)}`}
              className={`${classes} hover:opacity-80`}
            >
              #{tag.name}
            </Link>
          );
        }
        return (
          <span key={tag.id} className={classes}>
            #{tag.name}
          </span>
        );
      })}
    </div>
  );
}

interface BadgeProps {
  label: string;
  variant?: 'default' | 'framework' | 'domain';
}

export function MetadataBadge({ label, variant = 'default' }: BadgeProps) {
  const variantClass =
    variant === 'framework'
      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
      : variant === 'domain'
        ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
        : 'bg-secondary text-secondary-foreground';

  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${variantClass}`}
    >
      {label}
    </span>
  );
}