'use client';

/**
 * Client-side i18n hook. Re-exports the shared dict types and
 * the `translate()` function so existing imports keep working.
 *
 * For server components, use `import { getServerLocale, serverT } from '@/lib/i18n-server'`
 * instead.
 */

import { useEffect, useState, useCallback } from 'react';
import { translate, getPrimaryLocale, type Locale } from './i18n-dict';

export { translate, isLocale, getPrimaryLocale } from './i18n-dict';
export type { Locale } from './i18n-dict';

const STORAGE_KEY = 'lang';

/** React hook for translations. Reads locale from localStorage and
 *  listens for the `langchange` CustomEvent so all components that
 *  call useT() update together when the LanguageSwitcher fires.
 *
 *  Phase E (E1): the SSR fallback is `getPrimaryLocale()` (env-driven)
 *  so the first paint matches the server's locale selection — no flash
 *  of Vietnamese text on an English-primary deploy. */
export function useT() {
  const [locale, setLocaleState] = useState<Locale>(getPrimaryLocale());

  useEffect(() => {
    const read = () => {
      const v = localStorage.getItem(STORAGE_KEY);
      setLocaleState(v === 'en' ? 'en' : 'vi');
    };
    read();
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<Locale>).detail;
      setLocaleState(next === 'en' ? 'en' : 'vi');
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) read();
    };
    window.addEventListener('langchange', onChange as (e: Event) => void);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('langchange', onChange as (e: Event) => void);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const t = useCallback(
    (key: string) => translate(key, locale),
    [locale],
  );

  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, l);
      window.dispatchEvent(new CustomEvent('langchange', { detail: l }));
    }
  }, []);

  return { t, locale, setLocale };
}
