'use client';

/**
 * Language switcher — Vietnamese (default) / English.
 *
 * Reads/writes localStorage key 'lang' (same key used by useT in
 * @/lib/i18n). Clicking an option triggers a re-render across the
 * app via storage events + a custom 'langchange' event for in-tab
 * sync. The hook in i18n.ts also reads on mount.
 *
 * Pattern follows ThemeToggle: client component, localStorage-backed,
 * no SSR mismatch (renders placeholder until mounted).
 */

import { useEffect, useState, useRef } from 'react';
import { Languages, Check } from 'lucide-react';
import { cnLite } from '@/lib/utils-cn';
import type { Locale } from '@/lib/i18n';

const STORAGE_KEY = 'lang';

function readLocale(): Locale {
  if (typeof window === 'undefined') return 'vi';
  const v = window.localStorage.getItem(STORAGE_KEY);
  return v === 'en' ? 'en' : 'vi';
}

function writeLocale(l: Locale) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, l);
  // Mirror to a cookie so server components can render the chosen
  // language on the next request (avoids EN flash before hydration).
  // Max-age 1 year, path /, SameSite=Lax.
  document.cookie = `${STORAGE_KEY}=${l}; max-age=${60 * 60 * 24 * 365}; path=/; samesite=lax`;
  // Notify same-tab listeners (storage event only fires cross-tab).
  window.dispatchEvent(new CustomEvent('langchange', { detail: l }));
}

const OPTIONS: Array<{ value: Locale; label: string; short: string; flag: string }> = [
  { value: 'vi', label: 'Tiếng Việt', short: 'VI', flag: '🇻🇳' },
  { value: 'en', label: 'English', short: 'EN', flag: '🇬🇧' },
];

interface Props {
  /** 'dropdown' (default) or 'inline' (two buttons side-by-side). */
  variant?: 'dropdown' | 'inline';
  className?: string;
}

export function LanguageSwitcher({ variant = 'dropdown', className }: Props) {
  const [mounted, setMounted] = useState(false);
  const [locale, setLocale] = useState<Locale>('vi');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Mount: read current locale + listen for changes (cross-component sync).
  useEffect(() => {
    setMounted(true);
    setLocale(readLocale());
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<Locale>).detail;
      if (next === 'vi' || next === 'en') setLocale(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setLocale(readLocale());
    };
    window.addEventListener('langchange', onChange as (e: Event) => void);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('langchange', onChange as (e: Event) => void);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Close dropdown on outside click.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  // Close on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const select = (l: Locale) => {
    writeLocale(l);
    setLocale(l);
    setOpen(false);
  };

  const current = OPTIONS.find((o) => o.value === locale) ?? OPTIONS[0];

  // Avoid SSR hydration mismatch — render a placeholder until mounted.
  if (!mounted) {
    return (
      <div className={cnLite('h-9 w-9 rounded-md border border-border/60 bg-card/40', className)} />
    );
  }

  if (variant === 'inline') {
    return (
      <div ref={containerRef} className={cnLite('flex items-center gap-1', className)}>
        {OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => select(opt.value)}
            aria-pressed={locale === opt.value}
            className={cnLite(
              'rounded-md border px-2.5 py-1 text-xs font-medium transition',
              locale === opt.value
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-border/60 bg-card/40 text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="mr-1">{opt.flag}</span>
            {opt.short}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={cnLite('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Language: ${current.label}`}
        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border/60 bg-card/40 px-2.5 text-xs font-medium text-muted-foreground transition hover:text-foreground"
      >
        <Languages className="h-3.5 w-3.5" />
        <span aria-hidden="true">{current.flag}</span>
        <span>{current.short}</span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Select language"
          className="absolute right-0 z-50 mt-1 w-44 overflow-hidden rounded-md border border-border/60 bg-popover shadow-lg"
        >
          {OPTIONS.map((opt) => (
            <li key={opt.value} role="option" aria-selected={locale === opt.value}>
              <button
                type="button"
                onClick={() => select(opt.value)}
                className={cnLite(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-sm transition',
                  locale === opt.value
                    ? 'bg-primary/10 text-primary'
                    : 'text-foreground hover:bg-muted/60',
                )}
              >
                <span className="flex items-center gap-2">
                  <span aria-hidden="true">{opt.flag}</span>
                  <span>{opt.label}</span>
                </span>
                {locale === opt.value && <Check className="h-3.5 w-3.5" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
