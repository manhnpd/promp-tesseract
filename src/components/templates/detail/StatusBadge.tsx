import { cn } from '@/lib/utils';

interface StatusBadgeProps {
  label: string;
  isPro: boolean;
  user: boolean;
}

export function StatusBadge({ label, isPro, user }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        'rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest',
        !user && 'border-stone-400/25 bg-stone-400/10 text-stone-300',
        user && isPro && 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
        user && !isPro && 'border-amber-400/25 bg-amber-400/10 text-amber-300',
      )}
    >
      {label}
    </span>
  );
}
