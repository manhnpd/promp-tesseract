'use client';

import { useEffect } from 'react';
import { useT } from '@/lib/i18n';

/** Registers /sw.js once on mount (in production only). */
export function ServiceWorkerRegistrar() {
  const { t } = useT();
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* silent — best-effort */
    });
  }, []);
  return null;
}
