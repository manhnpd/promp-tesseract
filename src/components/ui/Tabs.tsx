'use client';

/**
 * Lightweight tabbed nav. Single source of truth (`value` + `onChange`)
 * lives in the parent so deep-linking via URL hash stays trivial. No
 * external deps — keeps the existing design system consistent.
 *
 * Usage:
 *   <Tabs value={tab} onChange={setTab} items={[
 *     { value: 'profile', label: 'Hồ sơ', icon: <User /> },
 *     { value: 'usage',   label: 'Sử dụng', icon: <Activity /> },
 *   ]} />
 *   {tab === 'profile' ? <ProfileTab /> : null}
 */

import { cn } from '@/lib/utils';
import type { ReactNode } from 'react';

export interface TabItem {
  value: string;
  label: string;
  icon?: ReactNode;
}

interface Props {
  value: string;
  onChange: (_v: string) => void;
  items: TabItem[];
  /** Optional class for the nav strip. */
  className?: string;
  /** ARIA label for the tablist. */
  ariaLabel?: string;
}

export function Tabs({ value, onChange, items, className, ariaLabel = 'Tabs' }: Props) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'flex flex-wrap gap-1 rounded-2xl border border-border bg-card/40 p-1 backdrop-blur-sm',
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`tabpanel-${item.value}`}
            id={`tab-${item.value}`}
            onClick={() => onChange(item.value)}
            className={cn(
              'inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition-all touch-manipulation sm:flex-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
            )}
          >
            {item.icon ? <span className="inline-flex shrink-0">{item.icon}</span> : null}
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

interface PanelProps {
  value: string;
  activeValue: string;
  children: ReactNode;
  className?: string;
}

export function TabPanel({ value, activeValue, children, className }: PanelProps) {
  if (value !== activeValue) return null;
  return (
    <div
      role="tabpanel"
      id={`tabpanel-${value}`}
      aria-labelledby={`tab-${value}`}
      className={cn('mt-6 animate-fade-in', className)}
    >
      {children}
    </div>
  );
}
