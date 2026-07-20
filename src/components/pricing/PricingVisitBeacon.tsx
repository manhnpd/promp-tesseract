'use client';

import { useEffect } from 'react';
import { capture } from '@/lib/observability';

/** Capture one pricing-page visit after the page hydrates in the browser. */
export function PricingVisitBeacon() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    capture('pricing_visit', { source: 'pricing_page' });
  }, []);

  return null;
}
